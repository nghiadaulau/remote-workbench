import { Asterisk, Ban, Bot, CircleCheck, CircleDashed, CircleDot, CirclePause, CircleQuestionMark, CircleSlash, CircleX, Code, Feather, Hexagon, MessageSquareDot, MousePointer2, Pi, WifiOff, type LucideIcon , CircleStop } from "lucide-react";
import { STATUS, agentStatusUnavailable, filterSessions, isStale, unavailableText, offlineText, type AgentFilter, type AgentStatus , canCancel } from "./agents";
import { useTau } from "./store";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
export const STATUS_ICON: Record<AgentStatus, LucideIcon> = {
  starting: CircleDashed, working: CircleDot, "needs-input": MessageSquareDot, idle: CirclePause, completed: CircleCheck,
  cancelling: CircleSlash, cancelled: Ban, failed: CircleX, unknown: CircleQuestionMark,
};
const AGENT_ICON: Record<string, LucideIcon> = { "Claude Code": Asterisk, Codex: Hexagon, OpenCode: Code, Hermes: Feather, "oh-my-pi": Pi, Pi, Cursor: MousePointer2 };
export function AgentIcon({ agent }: { agent: string }) { const I = AGENT_ICON[agent] ?? Bot; return <I aria-hidden className="td-agent-ico" />; }

/** Status icon + word from the shared vocabulary. `iconOnly` keeps the label as tooltip and accessible name. */
export function StatusMark({ status, iconOnly, stale, short }: { status: AgentStatus; iconOnly?: boolean; stale?: boolean; short?: boolean }) {
  const m = STATUS[status]; const I = STATUS_ICON[status];
  const label = stale ? `${m.label} (last known)` : m.label;
  // Short (list) form: only Needs input and Failed carry colour; the rest stay neutral.
  const tone = short ? (m.tone === "amber" || m.tone === "red" ? m.tone : "neutral") : m.tone;
  return <span className={cx("td-status", `tone-${tone}`, stale && "stale")} role="img" aria-label={label} data-tip={`${label} · ${m.hint}`}><I />{!iconOnly && <span>{short ? m.short ?? m.label : m.label}</span>}</span>;
}

/** Agents groups, in display order. Colour marks the group, so rows carry no status label. */
export const AGENT_GROUPS: { id: string; label: string; tone: string; match: AgentStatus[] }[] = [
  { id: "attention", label: "Need attention", tone: "amber", match: ["needs-input", "failed", "unknown"] },
  { id: "progress", label: "In progress", tone: "accent", match: ["starting", "working", "cancelling"] },
  { id: "completed", label: "Completed", tone: "sky", match: ["completed", "cancelled"] },
  { id: "idle", label: "Idle", tone: "gray", match: ["idle"] },
];
export function groupSessions<T extends { status: AgentStatus }>(rows: T[]) {
  return AGENT_GROUPS.map((g) => ({ ...g, rows: rows.filter((r) => g.match.includes(r.status)) }));
}

/** Cross-host agent sessions. Same rows in the sidebar region, the rail flyout and (round 11) mobile. */
/** Cancel for an agent pane; hidden once the task is finished, failed or already cancelling. */
export function CancelAgent({ paneId }: { paneId: string }) {
  const t = useTau(); const s = t.sessions.find((x) => x.paneId === paneId);
  if (!s || !canCancel(s.status)) return null;
  return <button onClick={() => t.cancelSession(s.id)} data-tip={`Cancel task on ${t.hosts.find((h) => h.id === s.hostId)?.name}`} aria-label={`Cancel ${s.name}`}><CircleStop /></button>;
}

export function AgentsList({ onPick }: { onPick?: () => void }) {
  const t = useTau();
  const rows = filterSessions(t.sessions, "active" as AgentFilter, "", t.hosts, t.projects);
  const all = [...rows, ...filterSessions(t.sessions, "recent" as AgentFilter, "", t.hosts, t.projects).filter((r) => !rows.includes(r))];
  const unavailable = t.hosts.filter(agentStatusUnavailable);
  const groups = groupSessions(all).filter((g) => g.rows.length);
  return (
    <div className="td-agents">
      {groups.map((g) => (
        <section key={g.id} className={cx("td-agent-group", `grp-${g.tone}`)} aria-label={g.label}>
          <h4 className="td-agent-group-head"><span className="td-agent-group-bar" aria-hidden />{g.label}<span className="td-count">{g.rows.length}</span></h4>
          <ul className="td-agent-rows">
            {g.rows.map((s) => {
              const h = t.hosts.find((x) => x.id === s.hostId)!; const p = t.projects.find((x) => x.id === s.projectId);
              const stale = isStale(s, t.hosts);
              return (
                <li key={s.id}>
                  <button className={cx("td-agent-row", stale && "stale")} disabled={t.attaching === s.id} onClick={() => { t.goSession(s.id); onPick?.(); }}
                    aria-label={`${s.name} · ${s.agent} on ${h.name} · ${p?.name ?? ""} · ${STATUS[s.status].label}${stale ? ` · ${offlineText(h)}` : ""}`} data-tip={`${STATUS[s.status].label}${s.cause ? ` · ${s.cause}` : ""}`}>
                    <AgentIcon agent={s.agent} />
                    <span className="td-agent-main">
                      <span className="td-agent-name td-trunc" data-full={s.name}>{s.name}</span>
                      <span className="td-agent-sub">
                        <span className="td-agent-meta td-trunc">{h.name} · {p?.name}</span>
                        {t.attaching === s.id && <span className="td-muted td-small">Attaching…</span>}
                        <span className="td-agent-time">{stale ? <WifiOff aria-label="Stale: host disconnected" /> : s.since}</span>
                      </span>
                    </span>
                  </button>
                  {canCancel(s.status) && !stale && <button className="td-icon-btn td-agent-cancel" data-tip={`Cancel ${s.name}`} aria-label={`Cancel ${s.name} on ${h.name}`} onClick={() => t.cancelSession(s.id)}><CircleStop /></button>}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      {!groups.length && <p className="td-agents-empty">No agent sessions. Start one from New tab.</p>}
      {unavailable.map((h) => <p key={h.id} className="td-agents-note">{unavailableText(h)}</p>)}
    </div>
  );
}
