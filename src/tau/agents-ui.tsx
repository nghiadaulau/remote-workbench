import { CircleAlert, CircleHelp, Asterisk, Ban, Bot, CircleCheck, CircleDashed, CircleDot, CirclePause, CircleQuestionMark, CircleSlash, CircleX, Code, Feather, Hexagon, MessageSquareDot, MousePointer2, Pi, WifiOff, type LucideIcon , CircleStop } from "./icons";
import { STATUS, agentStatusUnavailable, groupSessions, isStale, unavailableText, offlineText, markStatus, statusLabel, type AgentStatus , canCancel } from "./agents";
import { useTau } from "./store";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
export const STATUS_ICON: Record<AgentStatus, LucideIcon> = {
  starting: CircleDashed, working: CircleDot, "needs-input": MessageSquareDot, idle: CirclePause, completed: CircleCheck,
  cancelling: CircleSlash, cancelled: Ban, failed: CircleX, interrupted: CircleAlert, unconfirmed: CircleHelp, unknown: CircleQuestionMark,
};
const AGENT_ICON: Record<string, LucideIcon> = { "Claude Code": Asterisk, Codex: Hexagon, OpenCode: Code, Hermes: Feather, "oh-my-pi": Pi, Pi, Cursor: MousePointer2 };
export function AgentIcon({ agent }: { agent: string }) { const I = AGENT_ICON[agent] ?? Bot; return <I aria-hidden className="td-agent-ico" />; }

/** Status icon + word from the shared vocabulary. `iconOnly` keeps the label as tooltip and accessible name. */
export function StatusMark({ status, iconOnly, stale, short, text }: { status: AgentStatus; iconOnly?: boolean; stale?: boolean; short?: boolean; text?: string }) {
  const m = STATUS[status]; const I = STATUS_ICON[status];
  const base = text ?? m.label; const label = stale ? `${base} (last known)` : base;
  // Short (list) form: only Needs input and Failed carry colour; the rest stay neutral.
  const tone = short ? (m.tone === "amber" || m.tone === "red" ? m.tone : "neutral") : m.tone;
  return <span className={cx("td-status", `tone-${tone}`, stale && "stale")} role="img" aria-label={label} data-tip={`${label}. ${m.hint}`}><I />{!iconOnly && <span>{text ?? (short ? m.short ?? m.label : m.label)}</span>}</span>;
}

/** Cross-host agent sessions. Same rows in the sidebar region, the rail flyout and (round 11) mobile. */
/** Cancel for an agent pane; hidden once the task is finished, failed or already cancelling. */
export function CancelAgent({ paneId }: { paneId: string }) {
  const t = useTau(); const s = t.sessions.find((x) => x.paneId === paneId);
  if (!s || !canCancel(s.status)) return null;
  return <button onClick={() => t.cancelSession(s.id)} data-tip={`Cancel task on ${t.hosts.find((h) => h.id === s.hostId)?.name}`} aria-label={`Cancel ${s.name}`}><CircleStop /></button>;
}

/** Grouped by state (Need Attention → In Progress → Completed → Idle). The group heading carries the status, so rows do not repeat it. */
/** `touch`: phones show the status word next to the icon (no hover tooltips there). */
export function AgentsList({ onPick, touch }: { onPick?: () => void; touch?: boolean }) {
  const t = useTau();
  const groups = groupSessions(t.sessions);
  const unavailable = t.hosts.filter(agentStatusUnavailable);
  return (
    <div className="td-agents">
      {groups.map((g) => (
        <section key={g.id} className={cx("td-agent-group", `g-${g.id}`)} aria-label={`${g.label}, ${g.rows.length}`}>
          <h4 className="td-agent-group-head">{g.label}<span className="td-count">{g.rows.length}</span></h4>
          <ul className="td-agent-rows">
            {g.rows.map((s) => {
              const h = t.hosts.find((x) => x.id === s.hostId)!; const p = t.projects.find((x) => x.id === s.projectId);
              const stale = isStale(s, t.hosts); const word = statusLabel(s); const tip = `${s.name}. ${stale ? `${word} (last known)` : word}${s.unseen ? ". Not opened yet" : ""}`;
              return (
                <li key={s.id}>
                  <button className={cx("td-agent-row", stale && "stale", s.unseen && "unseen")} data-tip={s.cause ? `${tip}: ${s.cause}` : tip} disabled={t.attaching === s.id} onClick={() => { t.goSession(s.id); onPick?.(); }}
                    aria-label={`${s.name}. ${s.agent}, ${p?.name ?? ""} on ${h.name}. ${s.status === "unknown" ? "Status unknown" : word}${s.unseen ? ". Not opened yet" : ""}${stale ? `. ${offlineText(h)}` : ""}`}>
                    <AgentIcon agent={s.agent} />
                    <span className="td-agent-main">
                      <span className="td-agent-name td-trunc" data-full={s.name}>{s.name}</span>
                      <span className="td-agent-sub">
                        <span className="td-agent-meta td-trunc" data-full={`${s.agent}, ${p?.name ?? ""} on ${h.name}`}>{p?.name} on {h.name}</span>
                        <span className="td-agent-time">{t.attaching === s.id ? "Attaching…" : stale ? <WifiOff aria-label="Stale: host disconnected" /> : s.since}</span>
                      </span>
                    </span>
                    {s.unseen && <span className="td-agent-unseen" aria-hidden />}
                    <StatusMark status={markStatus(s)} text={word} stale={stale} short iconOnly={!touch} />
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
