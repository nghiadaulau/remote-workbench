import { plural } from "./copy";
/** Project sources, session runtimes and tmux/Herdr discovery. Pure; the store keeps one shared inventory. */
import type { Host, Project } from "./data";

export type ProjectSource = "manual" | "herdr";
export type RuntimeKind = "plain" | "tmux" | "herdr";
/** Runtime of one tab/session. A project may hold tabs of different runtimes. */
export interface SessionRuntime { kind: RuntimeKind; version?: string; session?: string; window?: string; sessionId?: string }

export const SOURCE_LABEL: Record<ProjectSource, string> = { manual: "Added manually", herdr: "Discovered via Herdr" };
export const runtimeLabel = (r?: SessionRuntime) => {
  if (!r || r.kind === "plain") return "Plain terminal";
  if (r.kind === "herdr") return `Herdr Core${r.session ? `, session ${r.session}` : ""}`;
  return `tmux${r.session ? `, session ${r.session}` : ""}${r.window ? `, window ${r.window}` : ""}`;
};
export const survivalText = (r?: SessionRuntime) => (!r || r.kind === "plain" ? "Ends when the connection drops; no reattach" : "Survives disconnects; reattach on reconnect");

/* ---------- Path matching ---------- */
const isWin = (h: Pick<Host, "os">) => /windows/i.test(h.os);
/** Normalise a path for comparison on this host's OS. Windows: case-insensitive, \ and / equal. Linux: case-sensitive, ~ → home. */
export function normPath(p: string, h: Pick<Host, "os" | "home">): string {
  if (isWin(h)) {
    let x = p.trim().replaceAll("/", "\\");
    if (x === "~" || x.startsWith("~\\")) x = h.home.replaceAll("/", "\\") + x.slice(1);
    x = x.replace(/^([a-zA-Z]):/, (_, d: string) => `${d.toLowerCase()}:`).replace(/\\+/g, "\\");
    if (x.length > 3) x = x.replace(/\\$/, "");
    return x.toLowerCase();
  }
  let x = p.trim();
  if (x === "~" || x.startsWith("~/")) x = h.home + x.slice(1);
  x = x.replace(/\/+/g, "/"); if (x.length > 1) x = x.replace(/\/$/, "");
  return x;
}
/** True when `cwd` is `root` or inside it on a directory boundary (never a plain string prefix). */
export function within(cwd: string, root: string, h: Pick<Host, "os" | "home">) {
  const c = normPath(cwd, h), r = normPath(root, h); const sep = isWin(h) ? "\\" : "/";
  return c === r || c.startsWith(r.endsWith(sep) ? r : r + sep);
}
/** Project for a CWD: same host only, deepest root by directory boundary. Home-folder projects are not used as catch-alls. */
export function matchProject(cwd: string | undefined, hostId: string, projects: Project[], hosts: Host[]): { projectId: string; exact: boolean } | null {
  const h = hosts.find((x) => x.id === hostId); if (!h || !cwd) return null;
  const home = normPath(h.home, h);
  const hits = projects.filter((p) => p.hostId === hostId && normPath(p.path, h) !== home && within(cwd, p.path, h)).sort((a, b) => normPath(b.path, h).length - normPath(a.path, h).length);
  const best = hits[0]; if (!best) return null;
  return { projectId: best.id, exact: normPath(cwd, h) === normPath(best.path, h) };
}

/* ---------- Discovered sessions ---------- */
export interface DiscoveredWindow { index: number; name: string; cwd?: string }
export interface DiscoveredSession { hostId: string; runtime: "tmux" | "herdr"; id: string; name: string; windows: DiscoveredWindow[]; created: string }
/** Stable identity: host + runtime + runtime session id. Names can change; this cannot. */
export const sessionKey = (s: Pick<DiscoveredSession, "hostId" | "runtime" | "id">) => `${s.hostId}/${s.runtime}/${s.id}`;

export type Placement = { kind: "project"; projectId: string; confirmed: boolean } | { kind: "unassigned"; reason: string };
/** Where a discovered session belongs. A confirmed mapping always wins; otherwise every window must point at one project. */
export function placeSession(s: DiscoveredSession, projects: Project[], hosts: Host[], confirmed: Record<string, string>): Placement {
  const c = confirmed[sessionKey(s)]; if (c) return { kind: "project", projectId: c, confirmed: true };
  if (s.windows.some((w) => !w.cwd)) return { kind: "unassigned", reason: "Unknown working directory in some windows" };
  const ids = new Set(s.windows.map((w) => matchProject(w.cwd, s.hostId, projects, hosts)?.projectId ?? "?"));
  if (ids.has("?")) return { kind: "unassigned", reason: "Working directory outside every project" };
  if (ids.size > 1) return { kind: "unassigned", reason: `Windows span ${ids.size} projects` };
  return { kind: "project", projectId: [...ids][0]!, confirmed: false };
}

/** Merge one host's scan into the inventory by stable key: renames update in place, nothing duplicates, gone sessions drop. */
export function mergeSessions(prev: DiscoveredSession[], hostId: string, scanned: DiscoveredSession[]) {
  const before = new Set(prev.filter((p) => p.hostId === hostId).map(sessionKey));
  const others = prev.filter((p) => p.hostId !== hostId);
  return { merged: [...others, ...scanned], added: scanned.filter((s) => !before.has(sessionKey(s))).length };
}

export interface HostInventory { hostId: string; runtimes: { name: string; version: string }[]; scannedAt: string; error?: string }
export function scanSummary(h: Host, inv: HostInventory, sessions: DiscoveredSession[], added: number, projects: Project[], hosts: Host[], confirmed: Record<string, string>) {
  if (inv.error) return `${h.name}: ${inv.error}`;
  const mine = sessions.filter((s) => s.hostId === h.id);
  const un = mine.filter((s) => placeSession(s, projects, hosts, confirmed).kind === "unassigned").length;
  const rt = inv.runtimes.map((r) => `${r.name} ${r.version}`).join(", ") || "no tmux or Herdr";
  return `${h.name}: ${rt}, ${plural(mine.length, "session")}; ${added} new, ${un} unassigned`;
}
