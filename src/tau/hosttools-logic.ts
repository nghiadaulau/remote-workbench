import { plural } from "./copy";
/** Host tools logic: SFTP listings, conflict resolution, transfer queue, tunnels, vaults and session sharing. Pure and tested. */

export interface FsEntry { name: string; kind: "folder" | "file"; size: number; modified: string; perms: string }
export interface Loc { hostId: string; path: string }

const d = (name: string, modified: string, perms = "drwxr-xr-x"): FsEntry => ({ name, kind: "folder", size: 0, modified, perms });
const f = (name: string, size: number, modified: string, perms = "-rw-r--r--"): FsEntry => ({ name, kind: "file", size, modified, perms });

/** Mock file systems per host and folder. Paths use the separators the host's SFTP server reports. */
export const FS: Record<string, Record<string, FsEntry[]>> = {
  local: {
    "C:/Users/vinh/Downloads": [d("tauminus-0.9.2", "2026-11-14 09:12"), f("release.tar.gz", 19_084_288, "2026-11-17 10:58"), f("settings.json", 2_458, "2026-11-16 18:40"), f("nginx.conf", 1_843, "2026-11-12 08:03"), f("db-dump-2026-11-15.sql.gz", 412_090_368, "2026-11-15 23:10"), f("README.md", 4_198, "2026-11-10 14:27")],
    "C:/work/tauminus": [d("src", "2026-11-17 12:44"), d("src-tauri", "2026-11-17 11:02"), f("package.json", 3_112, "2026-11-17 12:40"), f("bun.lock", 228_904, "2026-11-17 12:40")],
  },
  "dev-box": {
    "/home/vinh/synapse": [d("build", "2026-11-17 11:20"), d("config", "2026-11-09 16:05"), d("src", "2026-11-17 13:02"), f("settings.json", 2_311, "2026-11-08 10:15"), f("release.tar.gz", 18_874_368, "2026-11-16 21:44"), f("README.md", 4_198, "2026-11-10 14:27")],
    "/home/vinh/synapse/config": [f("app.toml", 1_204, "2026-11-09 16:05"), f("nginx.conf", 1_790, "2026-11-01 09:40")],
    "/home/vinh": [d("synapse", "2026-11-17 13:02"), d("cloudops-copilot", "2026-11-16 17:30"), f(".bashrc", 3_771, "2026-10-02 08:00")],
    "/etc/nginx": [f("nginx.conf", 1_512, "2026-09-30 07:12", "-rw-r--r-- root")],
  },
  "gpu-lab": {
    "/home/vinh/models": [d("checkpoints", "2026-11-17 06:10"), f("train.py", 9_822, "2026-11-16 22:31"), f("eval-2026-11-16.jsonl", 6_291_456, "2026-11-16 23:59")],
  },
};
export const homeOf = (hostId: string) => (hostId === "local" ? "C:/Users/vinh/Downloads" : hostId === "gpu-lab" ? "/home/vinh/models" : hostId === "dev-box" ? "/home/vinh/synapse" : "/home/vinh");
export const listDir = (l: Loc): FsEntry[] | null => FS[l.hostId]?.[l.path] ?? null;
export const crumbs = (path: string) => { const parts = path.split("/").filter(Boolean); return parts.map((p, i) => ({ label: p, path: (path.startsWith("/") ? "/" : "") + parts.slice(0, i + 1).join("/") })); };
export const parentOf = (path: string) => { const c = crumbs(path); return c.length > 1 ? c[c.length - 2]!.path : path; };
export const join = (path: string, name: string) => `${path.replace(/\/$/, "")}/${name}`;

export function fmtSize(n: number) {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB"]; let v = n / 1024, i = 0;
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
  return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${u[i]}`;
}

export type ConflictChoice = "replace" | "skip" | "keep-both";
export interface Conflict { name: string; src: FsEntry; dest: FsEntry }
export const conflictsFor = (files: FsEntry[], dest: FsEntry[]): Conflict[] =>
  files.flatMap((s) => { const e = dest.find((x) => x.name === s.name); return e ? [{ name: s.name, src: s, dest: e }] : []; });

/** "release.tar.gz" → "release (1).tar.gz", skipping names already taken. */
export function keepBothName(name: string, taken: string[]): string {
  const m = /^(.+?)((?:\.tar)?\.[^./]+)?$/.exec(name)!; const base = m[1]!, ext = m[2] ?? "";
  for (let i = 1; ; i++) { const n = `${base} (${i})${ext}`; if (!taken.includes(n)) return n; }
}

export interface PlannedCopy { src: FsEntry; target: string; replace: boolean }
/** Files without a conflict copy as-is; conflicting files follow their choice. A conflict with no choice yet is returned as pending. */
export function planTransfer(files: FsEntry[], dest: FsEntry[], choices: Record<string, ConflictChoice>): { copies: PlannedCopy[]; skipped: string[]; pending: string[] } {
  const taken = dest.map((x) => x.name); const copies: PlannedCopy[] = []; const skipped: string[] = []; const pending: string[] = [];
  for (const s of files) {
    if (!taken.includes(s.name)) { copies.push({ src: s, target: s.name, replace: false }); continue; }
    const c = choices[s.name];
    if (!c) pending.push(s.name);
    else if (c === "skip") skipped.push(s.name);
    else if (c === "replace") copies.push({ src: s, target: s.name, replace: true });
    else { const n = keepBothName(s.name, taken); taken.push(n); copies.push({ src: s, target: n, replace: false }); }
  }
  return { copies, skipped, pending };
}

export type JobState = "queued" | "active" | "paused" | "done" | "failed" | "cancelled";
export interface Job { id: string; file: string; size: number; from: Loc; to: Loc; state: JobState; done: number; reason?: string; failAt?: string }
export interface Queue { jobs: Job[]; expanded: boolean }
export const hostLabel = (id: string) => (id === "local" ? "This computer" : id);
export const routeOf = (j: Pick<Job, "from" | "to">) => `${hostLabel(j.from.hostId)} → ${hostLabel(j.to.hostId)}:${j.to.path}`;
/** Adding jobs never changes whether the queue is expanded. */
export const enqueue = (q: Queue, jobs: Job[]): Queue => ({ ...q, jobs: [...q.jobs, ...jobs] });
export const isRunning = (j: Job) => j.state === "active" || j.state === "queued" || j.state === "paused";
const RATE = 6_800_000; // bytes/s, plausible for SSH over a LAN
/** Advance by dt seconds: up to two active jobs, queued ones start as slots free. A job with failAt fails with that reason when it would start. */
export function tick(jobs: Job[], dt: number): Job[] {
  let slots = 2 - jobs.filter((j) => j.state === "active").length;
  return jobs.map((j) => {
    if (j.state === "queued" && slots > 0) { slots--; return j.failAt ? { ...j, state: "failed", reason: j.failAt } : { ...j, state: "active" }; }
    if (j.state !== "active") return j;
    const done = Math.min(j.size, j.done + RATE * dt);
    return done >= j.size ? { ...j, done, state: "done" } : { ...j, done };
  });
}
export function jobAction(jobs: Job[], id: string, a: "pause" | "resume" | "retry" | "cancel"): Job[] {
  return jobs.map((j) => {
    if (j.id !== id) return j;
    if (a === "pause" && (j.state === "active" || j.state === "queued")) return { ...j, state: "paused" };
    if (a === "resume" && j.state === "paused") return { ...j, state: "queued" };
    if (a === "retry" && j.state === "failed") { const { reason: _r, failAt: _f, ...rest } = j; return { ...rest, state: "queued", done: 0 }; }
    if (a === "cancel" && isRunning(j)) return { ...j, state: "cancelled" };
    return j;
  });
}
export function queueSummary(jobs: Job[]) {
  const live = jobs.filter(isRunning); const failed = jobs.filter((j) => j.state === "failed").length;
  const total = live.reduce((s, j) => s + j.size, 0), done = live.reduce((s, j) => s + j.done, 0);
  const active = jobs.filter((j) => j.state === "active").length;
  const pct = total ? Math.round((done / total) * 100) : 100;
  const text = live.length ? `${plural(live.length, "transfer")}, ${pct}%${active ? `, ${fmtSize(RATE * active)}/s` : ", paused"}` : jobs.length ? "No running transfers" : "Queue empty";
  return { running: live.length, failed, pct, active, text };
}

export type TunnelKind = "Local" | "Remote" | "Dynamic";
export type TunnelState = "stopped" | "running" | "conflict";
export type ServiceState = "answering" | "not responding" | "unknown";
export interface Tunnel { id: string; name: string; hostId: string; kind: TunnelKind; listen: number; target: string; state: TunnelState; service: ServiceState; users: string[]; portId?: string; conflict?: string }
/** Ports in use on This computer by other processes. */
export const LOCAL_PORTS_IN_USE: Record<number, string> = { 4300: "node.exe (pid 18244)", 8080: "java.exe (pid 9120)" };
export const nextFreePort = (p: number, used: number[]) => { let n = p + 1; while (used.includes(n) || LOCAL_PORTS_IN_USE[n]) n++; return n; };
export const tunnelPorts = (ts: Tunnel[]) => ts.filter((t) => t.state === "running").map((t) => t.listen);
export function startTunnel(ts: Tunnel[], id: string, port?: number): Tunnel[] {
  return ts.map((t) => {
    if (t.id !== id) return t;
    const listen = port ?? t.listen;
    const by = LOCAL_PORTS_IN_USE[listen] ?? (ts.some((o) => o.id !== id && o.state === "running" && o.listen === listen) ? `tunnel “${ts.find((o) => o.id !== id && o.listen === listen)!.name}”` : undefined);
    if (by && t.kind !== "Remote") return { ...t, listen, state: "conflict", conflict: `${listen} is in use by ${by}` };
    const { conflict: _c, ...rest } = t;
    return { ...rest, listen, state: "running", service: t.service === "unknown" ? "answering" : t.service };
  });
}
export const stopTunnel = (ts: Tunnel[], id: string): Tunnel[] => ts.map((t) => (t.id === id ? { ...t, state: "stopped", users: [] } : t));
export const addTunnelUser = (ts: Tunnel[], id: string, tabId: string): Tunnel[] => ts.map((t) => (t.id === id && !t.users.includes(tabId) ? { ...t, users: [...t.users, tabId] } : t));
/** Closing a preview tab only drops that tab as a user; the tunnel keeps running for every other tab and for the host. */
export const releaseTab = (ts: Tunnel[], tabId: string): Tunnel[] => ts.map((t) => (t.users.includes(tabId) ? { ...t, users: t.users.filter((u) => u !== tabId) } : t));
export function tunnelLine(t: Tunnel) {
  if (t.state === "conflict") return t.conflict ?? "Port conflict";
  if (t.state === "stopped") return "Stopped. Configuration saved.";
  if (t.kind === "Dynamic") return `Tunnel running. SOCKS on 127.0.0.1:${t.listen}`;
  return t.service === "answering" ? `Tunnel running. Service answering on ${t.hostId}:${t.target.split(":").pop()}` : t.service === "not responding" ? `Tunnel running. Service not responding on ${t.hostId}:${t.target.split(":").pop()}` : "Tunnel running. Service not checked.";
}
export const tunnelUrl = (t: Tunnel) => `http://localhost:${t.listen}`;

export interface Vault { id: string; name: string; scope: string; locked: boolean; error?: string }
export interface Identity { id: string; name: string; type: string; vault: string; fingerprint: string; publicKey?: string }
export function unlockVault(vs: Vault[], id: string, pass: string): Vault[] {
  return vs.map((v) => { if (v.id !== id) return v; if (!pass) return { ...v, error: "Enter the vault passphrase" }; if (pass === "wrong") return { ...v, error: "Passphrase incorrect. 2 attempts left before a 5-minute lock." }; const { error: _e, ...r } = v; return { ...r, locked: false }; });
}
export const usedBy = (id: string, map: Record<string, string>) => Object.entries(map).filter(([, v]) => v === id).map(([k]) => k);

export type Role = "view" | "control";
export interface Participant { name: string; role: Role; conn: "connected" | "lost" }
export type LinkExpiry = "1h" | "24h" | "7d";
export const LINK_EXPIRY: Record<LinkExpiry, string> = { "1h": "1 hour", "24h": "24 hours", "7d": "7 days" };
/** What viewers see: output from the moment sharing starts, or the whole scrollback. Decided before the link exists. */
export type ShareScope = "now" | "start";
export const SHARE_SCOPE: Record<ShareScope, string> = { now: "From now on", start: "Whole session" };
export interface Share { active: boolean; link: string; linkExpiry: LinkExpiry; scope: ShareScope; participants: Participant[]; controller: string; requests: string[]; ended?: string }
export const newShare = (paneId: string, opts: { scope?: ShareScope; linkExpiry?: LinkExpiry } = {}): Share => ({ active: true, link: `https://share.tauminus.dev/s/${paneId.slice(-6)}-k7q2`, linkExpiry: opts.linkExpiry ?? "1h", scope: opts.scope ?? "now", participants: [], controller: "You", requests: [] });
/** Terminal rows in a pane's output: multi-line entries count each row, sharing dividers count none. */
export const scrollbackLines = (lines: readonly { k: string; t: string }[]) => lines.reduce((n, l) => n + l.t.split("\n").length, 0);
/** The scrollback a "From the start of the session" share hands over, counted in terminal lines. */
export const scrollbackText = (lines: number) => (lines ? `Viewers get the whole scrollback, ${plural(lines, "line")}.` : "Viewers get the whole scrollback. Nothing has been printed yet.");
/** Status bar item while at least one session is shared. */
export const sharingStatus = (sessions: number) => `Sharing ${plural(sessions, "session")}`;
/** Toast after a share ends, counting everyone who was still in it. */
export const endedText = (participants: number) => (participants ? `Sharing ended. ${plural(participants, "participant")} disconnected` : "Sharing ended. Nobody had joined");
const names = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0] ?? "");
/**
 * The tab and tree mark for a tab's panes: null when none is shared. `viewers` counts connected people across the
 * tab's shared panes, `pending` is true while a control request waits, `tip` is the full sentence for the tooltip.
 */
export function shareMark(list: readonly (Share | undefined)[]): { viewers: number; pending: boolean; tip: string } | null {
  const on = list.filter((s): s is Share => !!s?.active);
  if (!on.length) return null;
  const viewers = on.reduce((n, s) => n + s.participants.filter((p) => p.conn === "connected").length, 0);
  const asks = [...new Set(on.flatMap((s) => s.requests))];
  const parts = [...(on.length > 1 ? [`${plural(on.length, "pane")} shared`] : []), ...on.map((s) => shareLine(s)!.replace(/\.$/, "")), ...(asks.length ? [`${names(asks)} requested control`] : [])];
  return { viewers, pending: asks.length > 0, tip: `${parts.join(". ")}.` };
}

export interface Member { name: string; email: string }
const fold = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Team members whose name or email contains the query (accents ignored), minus names already taken. At most 6. */
export function inviteMatches(query: string, team: readonly Member[], taken: readonly string[]): Member[] {
  const k = fold(query);
  return team.filter((m) => !taken.includes(m.name) && (!k || fold(m.name).includes(k) || fold(m.email).includes(k))).slice(0, 6);
}
/** Typed text to one team member. Emails outside the team are refused: they join by link. Null for blank text. */
export function resolveInvitee(text: string, team: readonly Member[], taken: readonly string[]): { member: Member } | { error: string } | null {
  const k = fold(text);
  if (!k) return null;
  const exact = team.find((m) => fold(m.name) === k || fold(m.email) === k);
  if (exact) return taken.includes(exact.name) ? { error: `${exact.name} is already invited` } : { member: exact };
  if (EMAIL.test(text.trim())) return { error: "Not on this team. Send them the link instead." };
  const some = inviteMatches(text, team, taken);
  if (some.length === 1) return { member: some[0]! };
  return { error: some.length ? `More than one member matches “${text.trim()}”. Pick one from the list.` : `No team member matches “${text.trim()}”` };
}
export function shareAct(s: Share, a: { t: "invite"; name: string; role: Role } | { t: "role"; name: string; role: Role } | { t: "request"; name: string } | { t: "allow"; name: string } | { t: "deny"; name: string } | { t: "revoke"; name: string } | { t: "take-back" } | { t: "drop"; name: string } | { t: "rejoin"; name: string } | { t: "end" } | { t: "expiry"; value: LinkExpiry }): Share {
  const set = (name: string, p: Partial<Participant>) => s.participants.map((x) => (x.name === name ? { ...x, ...p } : x));
  switch (a.t) {
    case "invite": return s.participants.some((p) => p.name === a.name) ? s : { ...s, participants: [...s.participants, { name: a.name, role: a.role, conn: "connected" }] };
    case "role": return { ...s, participants: set(a.name, { role: a.role }), controller: a.role === "view" && s.controller === a.name ? "You" : s.controller };
    case "request": return s.requests.includes(a.name) || !s.participants.some((p) => p.name === a.name && p.conn === "connected") ? s : { ...s, requests: [...s.requests, a.name] };
    case "allow": return { ...s, participants: set(a.name, { role: "control" }), controller: a.name, requests: s.requests.filter((r) => r !== a.name) };
    case "deny": return { ...s, requests: s.requests.filter((r) => r !== a.name) };
    case "revoke": return { ...s, participants: s.participants.filter((p) => p.name !== a.name), controller: s.controller === a.name ? "You" : s.controller, requests: s.requests.filter((r) => r !== a.name) };
    case "take-back": return { ...s, controller: "You" };
    case "drop": return { ...s, participants: set(a.name, { conn: "lost" }), controller: s.controller === a.name ? "You" : s.controller, requests: s.requests.filter((r) => r !== a.name) };
    case "rejoin": return { ...s, participants: set(a.name, { conn: "connected" }) };
    case "expiry": return { ...s, linkExpiry: a.value };
    case "end": return { ...s, active: false, participants: [], requests: [], controller: "You", ended: endedText(s.participants.length) };
  }
}
export function shareLine(s: Share | undefined): string | null {
  if (!s?.active) return null;
  const on = s.participants.filter((p) => p.conn === "connected");
  if (s.controller !== "You") return `${s.controller} has control`;
  if (!on.length) return "Shared. Nobody has joined yet.";
  return on.length === 1 ? `${on[0]!.name} is viewing` : `${on.map((p) => p.name).join(", ")} are viewing`;
}

/** The route a tunnel opens, short: `localhost:4310 → dev-box:3000`. */
export function tunnelRoute(t: Tunnel, hostName = t.hostId): string {
  const port = t.target.split(":").pop();
  const far = /^(127\.0\.0\.1|localhost)$/.test(t.target.split(":")[0] ?? "") ? `${hostName}:${port}` : `${hostName} → ${t.target}`;
  if (t.kind === "Dynamic") return `SOCKS localhost:${t.listen} via ${hostName}`;
  if (t.kind === "Remote") return `${hostName}:${t.listen} → localhost:${port}`;
  return `localhost:${t.listen} → ${far}`;
}
/**
 * A tunnel's state in a word or two, kept apart from its service (spec 14.1): the tunnel can run while the service
 * behind it does not answer. `tone` picks the colour; `label` is the pill; `hint` names the service problem.
 */
export function tunnelStatus(t: Tunnel): { tone: "ok" | "warn" | "err" | "off"; label: string; hint?: string } {
  if (t.state === "conflict") return { tone: "err", label: "Port in use", hint: t.conflict ?? "" };
  if (t.state === "stopped") return { tone: "off", label: "Stopped" };
  if (t.kind === "Dynamic") return { tone: "ok", label: "Running" };
  if (t.service === "not responding") return { tone: "warn", label: "Running", hint: "No reply from the service" };
  if (t.service === "unknown") return { tone: "ok", label: "Running", hint: "Service not checked" };
  return { tone: "ok", label: "Running" };
}
