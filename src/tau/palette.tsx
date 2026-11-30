import { useEffect, useMemo, useRef, useState } from "react";
import { buildCommands, groupCommands, type Command } from "./commands";
import { Dialog } from "./dialog";
import { useTau } from "./store";
import { STATUS } from "./agents";

export function Palette() {
  const t = useTau();
  const [q, setQ] = useState(""); const [i, setI] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const scoped = t.paletteScope === "projects";
  const sections = useMemo(() => groupCommands(buildCommands({
    platform: t.platform, host: t.host, project: t.project, hosts: t.hosts, projects: t.projects, navOpen: t.navOpen, inspectorOpen: t.inspectorOpen, theme: t.theme, attentionCount: t.needsInput,
    canSplit: !!t.tab && (t.tab.type === "terminal" || t.tab.type === "agent"),
    newLocalTerminal: t.newLocalTerminal, newShellTab: (s) => t.newShellTab(s), newAgentTab: t.newAgentTab, toggleSplit: t.toggleSplit, setNavOpen: t.setNavOpen, setInspectorOpen: t.setInspectorOpen,
    openRouteTab: t.openRouteTab, openProject: (id, tabId) => t.openProject(id, tabId), resetLayout: t.resetLayout, openSettings: t.openSettings, openStart: () => t.setStartOpen(true), goSession: t.goSession, rescan: t.rescan, scanning: t.scanning,
    sessions: t.sessions.map((x) => { const h = t.hosts.find((y) => y.id === x.hostId); const p = t.projects.find((y) => y.id === x.projectId); const stale = h?.status !== "connected"; return { id: x.id, name: x.name, agent: x.agent, target: `${p?.name} on ${h?.name}`, status: `${STATUS[x.status].label}${stale ? " (last known)" : ""}`, ...(stale && !x.paneId ? { disabled: `${h?.name} is disconnected. Reconnect to attach.` } : {}) }; }),
    openTabs: Object.entries(t.tabs).flatMap(([pid, ts]) => { const p = t.projects.find((x) => x.id === pid); const h = p && t.hosts.find((x) => x.id === p.hostId); return p && h ? ts.map((x) => ({ id: x.id, name: x.name, projectId: pid, target: `${p.name} on ${h.name}` })) : []; }), reconnect: t.reconnect, addHost: () => t.setOverlay({ kind: "addhost" }), addProject: () => t.setOverlay({ kind: "project", mode: "add" }), openTools: t.setTools, openAttention: () => t.setOverlay({ kind: "attention" }), setTheme: t.setTheme,
  }).filter((c) => !scoped || c.id.startsWith("nav.project.") || c.id.startsWith("nav.tab.")), q, scoped ? [] : t.recent), [q, t, scoped]);
  const flat = sections.flatMap((s) => s.items);
  const close = () => { t.setPalette(false); t.setPaletteScope("all"); };
  const run = (c: Command | undefined) => {
    if (!c) return;
    if (c.disabled) { setReason(`${c.label}: ${c.disabled}`); return; }
    t.noteRecent(c.id); close(); c.run();
  };
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [i, q]);
  let n = -1;
  return (
    <Dialog size="palette" anchor="top" bare label="Command palette" onClose={close}>
      <input data-autofocus className="td-palette-input" aria-label="Search commands" role="combobox" aria-expanded="true" aria-controls="td-palette-list" aria-activedescendant={flat[i] ? `cmd-${flat[i]!.id}` : undefined}
        placeholder={scoped ? "Find a host, project or tab…" : "Type a command, host or project…"} value={q} onChange={(e) => { setQ(e.target.value); setI(0); setReason(null); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") setReason(null);
          if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => (flat.length ? (x + 1) % flat.length : 0)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => (flat.length ? (x - 1 + flat.length) % flat.length : 0)); }
          if (e.key === "Enter") { e.preventDefault(); run(flat[i]); }
        }} />
      <div ref={list} id="td-palette-list" className="td-palette-list" role="listbox" aria-label="Commands">
        {sections.map((s) => (
          <div key={s.group} role="group" aria-labelledby={`grp-${s.group}`}>
            <div className="td-palette-group" id={`grp-${s.group}`} role="presentation">{s.group}</div>
            {s.items.map((c) => { n++; const idx = n; const sel = idx === i; return (
              <div key={`${s.group}-${c.id}`} id={`cmd-${c.id}`} role="option" aria-selected={sel} aria-disabled={c.disabled ? true : undefined} className="td-palette-row"
                onMouseMove={(e) => { const p = { x: e.clientX, y: e.clientY }; if (lastPointer.current && (lastPointer.current.x !== p.x || lastPointer.current.y !== p.y) && !sel) setI(idx); lastPointer.current = p; }}
                onMouseDown={(e) => e.preventDefault()} onClick={() => { setI(idx); run(c); }}>
                <c.icon /><span className="td-palette-label">{c.label}</span>
                {c.disabled ? <small className="td-palette-reason">{c.disabled}</small> : c.target && <small className="td-palette-target">{c.target}</small>}
                {c.shortcut && <kbd>{c.shortcut}</kbd>}
              </div>
            ); })}
          </div>
        ))}
        {!flat.length && <div className="td-empty td-palette-empty">No command or project matches “{q}”. Try a host name, a project, or “terminal”.</div>}
      </div>
      <div className="td-palette-foot" role="status">{reason ?? <><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>Enter</kbd> run</span><span><kbd>Esc</kbd> close</span></>}</div>
    </Dialog>
  );
}
