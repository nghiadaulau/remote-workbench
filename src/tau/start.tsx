import { FolderOpen, History, Server, SquareTerminal } from "./icons";
import { useTau } from "./store";
import { STATUS } from "./agents";
import { restoreOptions } from "./projects-logic";
import { AlertTriangle, X } from "./icons";

/** Start screen: four paths into work. Rows, not cards; recent data comes from the store. */
export function StartScreen() {
  const t = useTau();
  const recentProjects = [...t.recent.filter((r) => r.startsWith("nav.project.")).map((r) => r.slice(12)), ...t.projects.filter((p) => p.hostId !== "local" || p.id !== "local-home").map((p) => p.id)]
    .filter((id, i, a) => a.indexOf(id) === i && !t.hiddenRecent.includes(id)).map((id) => t.projects.find((p) => p.id === id)).filter((p): p is NonNullable<typeof p> => !!p).slice(0, 4);
  const recentSessions = [...t.sessions].filter((s) => s.since).sort((a, b) => b.since.localeCompare(a.since)).slice(0, 3);
  const hn = (id: string) => t.hosts.find((h) => h.id === id)?.name ?? "";
  const close = () => t.setStartOpen(false);
  return (
    <main className="td-start" aria-label="Start">
      <div className="td-start-inner">
        <h2 className="td-start-title">Start</h2>
        <p className="td-start-sub">Pick up where you left off, or open something new.</p>
        <section className="td-start-path">
          <SquareTerminal aria-hidden />
          <div><h3>Open local terminal</h3><p>{t.shells["local"] === "pwsh" ? "PowerShell" : t.shells["local"]} on This computer. No account or SSH needed.</p></div>
          <button className="td-start-act" autoFocus onClick={() => { close(); t.newLocalTerminal(); }}>Open terminal</button>
        </section>
        <section className="td-start-path">
          <Server aria-hidden />
          <div><h3>Connect host</h3><p>SSH with a preflight for shells, agents and tmux or Herdr. Or import from ~/.ssh/config.</p></div>
          <button className="td-start-act" onClick={() => t.setOverlay({ kind: "addhost" })}>Add host…</button>
        </section>
        <section className="td-start-path">
          <FolderOpen aria-hidden />
          <div><h3>Open project</h3><p>Recent projects across hosts.</p></div>
          <button className="td-start-act" onClick={() => t.openPalette("projects")}>Browse…</button>
          <ul className="td-start-recent">{recentProjects.map((p) => <li key={p.id}><button onClick={() => { close(); t.openProject(p.id); }}>{p.name}<span className="td-muted td-mono td-small">{p.path} on {hn(p.hostId)}</span></button></li>)}</ul>
        </section>
        <section className="td-start-path">
          <History aria-hidden />
          <div><h3>Resume session</h3><p>Last agent sessions with host and time. Persistent sessions reattach.</p></div>
          <button className="td-start-act" onClick={close}>Restore session</button>
          {t.goneSpaces.map((g) => { const p = t.projects.find((x) => x.id === g.projectId); const h = t.hosts.find((x) => x.id === g.hostId); if (!p || !h) return null;
            const ts = t.tabs[p.id] ?? []; const live = h.status === "connected" ? ts.map((x) => x.runtime?.session ?? "").filter(Boolean) : [];
            const o = restoreOptions(g, h.name, ts, live);
            return (<div key={g.projectId} className="td-start-gone" role="group" aria-label={`Restore ${p.name}`}>
              <p className="td-start-gone-msg"><AlertTriangle aria-hidden /><span><strong>{p.name}</strong>: {o.message}. {g.lostTabs.length ? `Its Herdr tabs (${g.lostTabs.join(", ")}) cannot be restored.` : ""} <span className="td-dim">{o.tmuxNote}.</span></span></p>
              <div className="td-start-gone-acts">
                <button className="td-start-act" onClick={() => t.resolveGone(p.id, "fresh")}>Open with fresh terminals</button>
                {o.tmux.length > 0 && <button className="td-start-act" onClick={() => t.resolveGone(p.id, "tmux", o.tmux[0]!.id)}>Reopen tmux tabs ({o.tmux.length})</button>}
                <button className="td-start-act" onClick={() => t.resolveGone(p.id, "remove")}>Remove from recent</button>
              </div>
            </div>); })}
          <ul className="td-start-recent">{recentSessions.map((s) => <li key={s.id}><button onClick={() => { close(); t.goSession(s.id); }}>{s.name}<span className="td-muted td-small">{STATUS[s.status].label} on {hn(s.hostId)}</span><small>{s.since}</small></button></li>)}</ul>
        </section>
        <div className="td-start-foot">
          <span className="td-small td-dim">Launch opens a terminal. Restore last workspace is in Settings, Workspace.</span>
          <button onClick={close}>Close</button>
        </div>
      </div>
    </main>
  );
}

/** Restore that could not fully happen: shown at the top of that project's work area (spec 3). */
export function GoneBanner({ projectId }: { projectId: string }) {
  const t = useTau();
  const g = t.goneSpaces.find((x) => x.projectId === projectId);
  if (!g || t.goneDismissed.includes(projectId)) return null;
  const p = t.projects.find((x) => x.id === g.projectId); const h = t.hosts.find((x) => x.id === g.hostId); if (!p || !h) return null;
  const ts = t.tabs[p.id] ?? []; const live = h.status === "connected" ? ts.map((x) => x.runtime?.session ?? "").filter(Boolean) : [];
  const o = restoreOptions(g, h.name, ts, live);
  return (
    <div className="td-restore-banner" role="region" aria-label={`Restore ${p.name}`}>
      <AlertTriangle aria-hidden />
      <p><strong>{o.message}.</strong> {g.lostTabs.length ? `Its Herdr tabs (${g.lostTabs.join(", ")}) cannot be restored.` : ""} <span className="td-dim">{o.tmuxNote}.</span></p>
      <div className="td-restore-acts">
        <button onClick={() => t.resolveGone(p.id, "fresh")}>Open with fresh terminals</button>
        {o.tmux.length > 0 && <button onClick={() => t.resolveGone(p.id, "tmux", o.tmux[0]!.id)}>Reopen tmux tabs ({o.tmux.length})</button>}
        <button onClick={() => t.resolveGone(p.id, "remove")}>Remove from recent</button>
        <button className="td-icon-btn" aria-label="Dismiss" data-tip="Dismiss" onClick={() => t.dismissGone(p.id)}><X /></button>
      </div>
    </div>
  );
}
