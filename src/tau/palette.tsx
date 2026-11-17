import { useMemo, useState } from "react";
import { Bot, Columns2, Folder, Globe, PanelRight, Server, Settings2, Terminal as TerminalIcon, Wrench } from "lucide-react";
import { shortcutLabel, useTau } from "./store";

export function Palette() {
  const t = useTau();
  const [q, setQ] = useState(""); const [i, setI] = useState(0);
  const items = useMemo(() => {
    const close = () => t.setPalette(false);
    const base = [
      { label: "New local terminal", hint: shortcutLabel("newTerminal", t.platform), icon: TerminalIcon, run: () => t.newLocalTerminal() },
      { label: "Connect SSH host…", hint: "", icon: Server, run: () => t.setOverlay({ kind: "addhost" }) },
      { label: "Split or change layout", hint: shortcutLabel("split", t.platform), icon: Columns2, run: () => t.toggleSplit() },
      { label: "Toggle sidebar", hint: shortcutLabel("nav", t.platform), icon: PanelRight, run: () => t.setNavOpen(!t.navOpen) },
      { label: "Toggle files and changes", hint: "", icon: PanelRight, run: () => t.setInspectorOpen(!t.inspectorOpen) },
      { label: "Open web preview", hint: t.project.name, icon: Globe, run: () => t.openRouteTab("preview") },
      { label: "Host & terminal settings", hint: t.host.name, icon: Settings2, run: () => t.openRouteTab("settings") },
      { label: "Host tools", hint: "", icon: Wrench, run: () => t.setTools("Hosts") },
      ...t.host.agents.map((a) => ({ label: `Start ${a}`, hint: t.host.name, icon: Bot, run: () => t.newAgentTab(a) })),
      ...t.projects.map((p) => ({ label: `${t.hosts.find((h) => h.id === p.hostId)!.name} / ${p.name}`, hint: p.path, icon: Folder, run: () => t.openProject(p.id) })),
    ];
    return base.filter((x) => `${x.label} ${x.hint}`.toLowerCase().includes(q.toLowerCase())).map((x) => ({ ...x, run: () => { close(); x.run(); } }));
  }, [q, t]);
  return (
    <div className="td-overlay" style={{ alignItems: "flex-start", padding: 0 }} onMouseDown={(e) => { if (e.target === e.currentTarget) t.setPalette(false); }}>
      <div className="td-palette anim-in" role="dialog" aria-label="Command palette">
        <input autoFocus aria-label="Search commands" placeholder="Type a command or project…" value={q} onChange={(e) => { setQ(e.target.value); setI(0); }}
          onKeyDown={(e) => { if (e.key === "Escape") t.setPalette(false); if (e.key === "ArrowDown") { e.preventDefault(); setI((x) => Math.min(x + 1, items.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setI((x) => Math.max(x - 1, 0)); } if (e.key === "Enter") items[i]?.run(); }} />
        <div className="td-palette-list" role="listbox">
          {items.map((x, n) => <button key={x.label} role="option" aria-selected={n === i} onMouseEnter={() => setI(n)} onClick={x.run}><x.icon />{x.label}<small>{x.hint}</small></button>)}
          {!items.length && <div className="td-empty">No matches</div>}
        </div>
      </div>
    </div>
  );
}
