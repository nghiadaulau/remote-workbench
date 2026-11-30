/** Agent sessions across hosts and the one status vocabulary. Pure, tested without UI. */
import type { Host, Pane, Project, Tab } from "./data";

export type AgentStatus = "starting" | "working" | "needs-input" | "idle" | "completed" | "cancelling" | "cancelled" | "failed" | "unknown";
export type Tone = "accent" | "amber" | "green" | "red" | "muted";
/** One set of words for every surface: Agents, tree, tabs, pane headers, palette, toasts. */
export const STATUS: Record<AgentStatus, { label: string; tone: Tone; hint: string; short?: string }> = {
  starting: { label: "Starting", tone: "muted", hint: "Launch requested, readiness not confirmed" },
  working: { label: "Working", tone: "accent", hint: "The agent confirmed it is processing" },
  "needs-input": { label: "Needs input", tone: "amber", hint: "A question or permission request is waiting" },
  idle: { label: "Idle", tone: "muted", hint: "Session alive, waiting for a new task" },
  completed: { label: "Completed", short: "Done", tone: "green", hint: "Last task finished; the agent may still be running" },
  cancelling: { label: "Cancelling…", tone: "muted", hint: "Cancel sent, not yet confirmed" },
  cancelled: { label: "Cancelled", tone: "muted", hint: "Cancel confirmed by the agent" },
  failed: { label: "Failed", tone: "red", hint: "Confirmed error" },
  unknown: { label: "Unknown", tone: "muted", hint: "Not enough reliable data" },
};
export const isFinished = (s: AgentStatus) => s === "completed" || s === "cancelled";

/** A discovered agent session. `paneId` set means it is attached in a tab right now. */
export interface AgentSession {
  id: string; agent: string; name: string; hostId: string; projectId: string;
  status: AgentStatus; since: string; started: number;
  tabId?: string; paneId?: string; cause?: string; runtimeSession?: string;
}
export type Connection = "Connected" | "Reconnecting" | "Disconnected";
export const connectionOf = (h: Host): Connection => (h.status === "connected" ? "Connected" : h.status === "reconnecting" ? "Reconnecting" : "Disconnected");
/** Rows on a host that is not connected are last-known data, never dropped. */
export const isStale = (s: AgentSession, hosts: Host[]) => hosts.find((h) => h.id === s.hostId)?.status !== "connected";

/** Hosts whose runtime cannot report agent state (plain SSH, no tmux/Herdr). */
export const agentStatusUnavailable = (h: Host) => h.kind === "ssh" && h.runtime === "ssh" && h.agents.length === 0;
export const unavailableText = (h: Host) => `Agent status not available on ${h.name} (plain SSH, no tmux/Herdr)`;

/** Attached sessions come from agent panes; detached ones are discovered on the host. */
export function sessionsFrom(tabs: Record<string, Tab[]>, projects: Project[], detached: AgentSession[]): AgentSession[] {
  const out: AgentSession[] = [];
  for (const [pid, ts] of Object.entries(tabs)) {
    const p = projects.find((x) => x.id === pid); if (!p) continue;
    for (const t of ts) for (const pane of t.panes) if (pane.kind === "agent") out.push(paneSession(pane, t, p));
  }
  return [...out, ...detached.filter((d) => !out.some((o) => o.id === d.id))];
}
export function paneSession(pane: Pane, t: Tab, p: Project): AgentSession {
  return { id: pane.sessionId ?? pane.id, agent: pane.agent ?? pane.title, name: pane.task ?? t.name, hostId: p.hostId, projectId: p.id, status: pane.agentStatus === "cancelling" ? "cancelling" : pane.question ? "needs-input" : pane.agentStatus ?? "unknown", since: pane.since ?? "", started: pane.started ?? 0, tabId: t.id, paneId: pane.id, ...(pane.cause ? { cause: pane.cause } : {}) };
}

const RANK: Record<AgentStatus, number> = { "needs-input": 0, failed: 0, working: 1, cancelling: 1, idle: 2, starting: 3, unknown: 3, completed: 4, cancelled: 4 };
/** Needs input and Failed first, then Working, Idle, Starting/Unknown, then finished. Stable by start time inside a group. */
export const sortSessions = (list: AgentSession[]) => [...list].sort((a, b) => RANK[a.status] - RANK[b.status] || a.started - b.started || a.id.localeCompare(b.id));

/** Agents list groups, in display order. Unknown sits with Idle; its own tooltip still says "Status unknown". */
export type AgentGroup = "attention" | "progress" | "completed" | "idle";
export const GROUPS: { id: AgentGroup; label: string }[] = [
  { id: "attention", label: "Need Attention" }, { id: "progress", label: "In Progress" }, { id: "completed", label: "Completed" }, { id: "idle", label: "Idle" },
];
export const groupOf = (s: AgentStatus): AgentGroup =>
  s === "needs-input" || s === "failed" ? "attention" : s === "starting" || s === "working" || s === "cancelling" ? "progress" : s === "completed" || s === "cancelled" ? "completed" : "idle";
/** Non-empty groups in order; rows keep the stable sort inside each group. */
export function groupSessions(list: AgentSession[]) {
  const sorted = sortSessions(list);
  return GROUPS.map((g) => ({ ...g, rows: sorted.filter((x) => groupOf(x.status) === g.id) })).filter((g) => g.rows.length > 0);
}
/** Tooltip for a row's group marker. */
export const statusTip = (s: AgentStatus) => (s === "unknown" ? "Status unknown" : `${STATUS[s].label} · ${STATUS[s].hint}`);
/** The single Needs input number. Connection problems never add to it. */
export const needsInputCount = (list: AgentSession[]) => list.filter((x) => x.status === "needs-input").length;

/* Honesty rules: what each event may and may not do to a status. */
/** Closing a tab detaches; the status stays what the agent last reported. */
export const onTabClosed = (s: AgentSession): AgentSession => { const { tabId: _t, paneId: _p, ...rest } = s; return rest; };
/** A lost connection changes nothing about the task; staleness is derived from the host. */
export const onConnectionLost = (s: AgentSession): AgentSession => s;
/** A running process alone proves nothing about the task. */
export const statusFromProcess = (_processAlive: boolean): AgentStatus => "unknown";
/** Cancel is possible while the task could still be running. */
export const canCancel = (st: AgentStatus) => !isFinished(st) && st !== "failed" && st !== "cancelling" && st !== "unknown";
/** Resolve a pending cancel: confirmed → Cancelled; not confirmed → back to the status before the request, with the reason. */
export function resolveCancel(prev: AgentStatus, confirmed: boolean, reason?: string): { status: AgentStatus; cause?: string } {
  return confirmed ? { status: "cancelled" } : { status: prev, cause: `Cancel not confirmed: ${reason ?? "agent did not respond"}` };
}
/** A cancel request is pending until the agent confirms it. */
export const requestCancel = (s: AgentSession): AgentSession => (isFinished(s.status) || s.status === "failed" ? s : { ...s, status: "cancelling" });

/** The one sentence for a disconnected host's sessions. Never claims they kept running. */
export const offlineText = (h: Host) =>
  `Disconnected${h.lastSeen ? ` · last seen ${h.lastSeen}` : ""}${h.lastSession ? ` with ${h.runtime} session \`${h.lastSession}\`` : h.runtime === "tmux" || h.runtime === "herdr" ? ` with a ${h.runtime} session` : ""}; state unknown until reconnect`;

/** Needs input list: oldest question first (HH:MM asked); rows without a time go last, order otherwise stable. */
export function sortAttention<T extends { since?: string }>(list: T[]): T[] {
  const key = (s?: string) => (s && /^\d{1,2}:\d{2}$/.test(s) ? Number(s.split(":")[0]) * 60 + Number(s.split(":")[1]) : Infinity);
  return list.map((x, i) => [x, i] as const).sort((a, b) => key(a[0].since) - key(b[0].since) || a[1] - b[1]).map(([x]) => x);
}
