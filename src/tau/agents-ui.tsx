import { useState } from "react";
import { Asterisk, Ban, Bot, CircleCheck, CircleDashed, CircleDot, CirclePause, CircleQuestionMark, CircleSlash, CircleX, Code, Feather, Hexagon, MessageSquareDot, MousePointer2, Pi, Search, WifiOff, type LucideIcon , CircleStop } from "lucide-react";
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

const FILTERS: [AgentFilter, string][] = [["active", "All active"], ["input", "Needs input"], ["recent", "Recent"]];

/** Cross-host agent sessions. Same rows in the sidebar region, the rail flyout and (round 11) mobile. */
/** Cancel for an agent pane; hidden once the task is finished, failed or already cancelling. */
export function CancelAgent({ paneId }: { paneId: string }) {
  const t = useTau(); const s = t.sessions.find((x) => x.paneId === paneId);
  if (!s || !canCancel(s.status)) return null;
  return <button onClick={() => t.cancelSession(s.id)} data-tip={`Cancel task on ${t.hosts.find((h) => h.id === s.hostId)?.name}`} aria-label={`Cancel ${s.name}`}><CircleStop /></button>;
}

export function AgentsList({ onPick }: { onPick?: () => void }) {
  const t = useTau(); const [f, setF] = useState<AgentFilter>("active"); const [q, setQ] = useState("");
  const rows = filterSessions(t.sessions, f, q, t.hosts, t.projects);
  const unavailable = t.hosts.filter(agentStatusUnavailable);
  const empty = f === "input" ? "No session is waiting for a reply." : f === "recent" ? "No completed or cancelled sessions yet." : "No active agent sessions. Start one from New tab.";
  return (
    <div className="td-agents">
      <div className="td-agents-tools">
        <div className="td-seg" role="tablist" aria-label="Filter agent sessions">
          {FILTERS.map(([id, l]) => <button key={id} role="tab" aria-selected={f === id} className={cx(f === id && "on")} onClick={() => setF(id)}>{l}{id === "input" && t.needsInput > 0 && <span className="td-count td-amber">{t.needsInput}</span>}</button>)}
        </div>
        <div className="td-search td-search-sm"><Search /><input aria-label="Search agent sessions" placeholder="Session, agent, host…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      <ul className="td-agent-rows" aria-label="Agent sessions">
        {rows.map((s) => {
          const h = t.hosts.find((x) => x.id === s.hostId)!; const p = t.projects.find((x) => x.id === s.projectId);
          const stale = isStale(s, t.hosts); const active = t.focusedPaneId === s.paneId && !!s.paneId;
          return (
            <li key={s.id}>
              <button className={cx("td-agent-row", active && "active", stale && "stale")} aria-current={active ? "true" : undefined} disabled={t.attaching === s.id} onClick={() => { t.goSession(s.id); onPick?.(); }}
                aria-label={`${s.name} · ${s.agent} on ${h.name} · ${p?.name ?? ""} · ${STATUS[s.status].label}${stale ? ` · ${offlineText(h)}` : ""}`}>
                <AgentIcon agent={s.agent} />
                <span className="td-agent-main">
                  <span className="td-agent-name td-trunc" data-full={s.name}>{s.name}</span>
                  <span className="td-agent-sub">
                    <span className="td-agent-meta td-trunc" data-full={`${s.agent} · ${h.name} · ${p?.name ?? ""}${s.cause ? ` · ${s.cause}` : ""}`}>{h.name} · {p?.name}{s.cause && s.status !== "unknown" ? ` · ${s.cause}` : ""}</span>
                    {t.attaching === s.id ? <span className="td-muted td-small">Attaching…</span> : <StatusMark status={s.status} short stale={stale} />}
                    <span className="td-agent-time">{stale ? <WifiOff aria-label="Stale: host disconnected" /> : s.since}</span>
                  </span>
                </span>
              </button>
              {canCancel(s.status) && !stale && <button className="td-icon-btn td-agent-cancel" data-tip={`Cancel ${s.name}`} aria-label={`Cancel ${s.name} on ${h.name}`} onClick={() => t.cancelSession(s.id)}><CircleStop /></button>}
            </li>
          );
        })}
        {!rows.length && <li className="td-agents-empty">{q ? `No session matches "${q}".` : empty}</li>}
      </ul>
      {f !== "input" && unavailable.map((h) => <p key={h.id} className="td-agents-note">{unavailableText(h)}</p>)}
    </div>
  );
}
