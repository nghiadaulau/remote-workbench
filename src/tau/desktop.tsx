import { useEffect, useState } from "react";
import { Columns2, GitBranch, Link2, Minus, PanelLeft, PanelRight, Plus, Rows2, Server, Terminal as TerminalIcon, X, Laptop } from "lucide-react";
import { useTau } from "./store";
import { DocumentView, HostSettings, InspectorBody, LaunchContent, Onboarding, Overlays, PaneBody, PaneHead, PreviewView, Sidebar, TabIcon, cx } from "./parts";
import { HostTools } from "./tools";
import { Palette } from "./palette";

function Tabs() {
  const t = useTau();
  return (
    <div className="td-tabs" role="tablist" aria-label="Host sessions">
      {t.projectTabs.map((x) => {
        const on = t.tab?.id === x.id;
        return (
          <div key={x.id} className={cx("td-tab-wrap", on && "active")}>
            <button className={cx("td-tab", on && "active")} role="tab" aria-selected={on} onClick={() => t.selectTab(x.id)} onAuxClick={(e) => { if (e.button === 1) t.setOverlay({ kind: "close-tab", tabId: x.id }); }}>
              <TabIcon tab={x} />{x.name}{x.panes.some((p) => p.question) && <span className="td-amber">?</span>}
            </button>
            <button className="td-tab-close" aria-label={`Close ${x.name}`} onClick={() => (x.type === "preview" || x.type === "settings" ? t.closeTab(x.id, "end") : t.setOverlay({ kind: "close-tab", tabId: x.id }))}><X /></button>
          </div>
        );
      })}
      <div className="td-tab-actions">
        <button aria-label="New tab" aria-expanded={t.launcher} onClick={() => t.setLauncher(!t.launcher)}><Plus /></button>
        <button aria-label="Change split layout" onClick={t.toggleSplit}>{t.tab && t.tab.panes.length > 1 && t.tab.layout === "cols" ? <Rows2 /> : <Columns2 />}</button>
      </div>
    </div>
  );
}

function Work() {
  const t = useTau(); const tab = t.tab;
  if (t.doc) return <div className="td-workarea"><DocumentView /></div>;
  if (!tab) return (
    <div className="td-workarea"><div className="td-center-empty"><strong>No open tabs in {t.project.name}</strong><span>{t.host.name} · {t.project.path}</span><button className="td-primary" onClick={() => t.newShellTab()}><TerminalIcon /> New {t.shells[t.host.id]} terminal</button></div></div>
  );
  if (tab.type === "preview") return <div className="td-workarea"><PreviewView /></div>;
  if (tab.type === "settings") return <div className="td-workarea"><HostSettings /></div>;
  const multi = tab.panes.length > 1;
  const max = t.maximized === tab.id;
  return (
    <div className="td-workarea">
      {t.firstLaunch && !t.hintDismissed && t.project.hostId === "local" && (
        <div className="td-hint" style={{ marginBottom: 7 }}>Local shell ready. Optional:
          <button onClick={() => t.setOverlay({ kind: "addhost" })}>Connect SSH host</button><button onClick={() => t.openProject("local-tauminus")}>Open a project</button>
          <button className="td-hint-close" aria-label="Dismiss hint" onClick={() => t.setHintDismissed(true)}><X /></button></div>
      )}
      <div className={cx("td-split", !multi && "single", multi && tab.layout === "cols" && "side-by-side", max && "max")}>
        {tab.panes.map((p) => (
          <section key={p.id} className={cx("td-pane", t.focusedPaneId === p.id && "focused")} onMouseDown={() => t.focusPane(tab.id, p.id)} onFocus={() => t.focusPane(tab.id, p.id)}>
            <PaneHead tab={tab} pane={p} canMax={multi} canClose={multi} />
            <PaneBody pane={p} />
          </section>
        ))}
      </div>
    </div>
  );
}

export function Desktop() {
  const t = useTau(); const h = t.host;
  const [mac, setMac] = useState(true);
  useEffect(() => { setMac(/Mac|iPhone|iPad/.test(navigator.platform)); }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const mod = mac ? e.metaKey : e.ctrlKey;
      if (mod && e.key.toLowerCase() === "k") { e.preventDefault(); t.setPalette(true); }
      else if ((mac && e.metaKey && !e.shiftKey && e.key.toLowerCase() === "t") || (!mac && e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "t")) { e.preventDefault(); t.newLocalTerminal(); }
      else if (mod && e.key === "\\") { e.preventDefault(); t.toggleSplit(); }
      else if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); t.setNavOpen(!t.navOpen); }
      else if (e.key === "Escape") { t.setLauncher(false); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [t, mac]);
  const prod = h.env === "production";
  return (
    <div className={cx("tm td-app", !t.navOpen && "no-nav", !t.inspectorOpen && "no-inspector", prod && "td-prod")}>
      <header className="td-top">
        <button aria-label="Toggle navigation" aria-pressed={t.navOpen} onClick={() => t.setNavOpen(!t.navOpen)}><PanelLeft /></button>
        <div className="td-brand"><span className="td-mark"><TerminalIcon /></span> tauminus</div>
        <div className="td-breadcrumb"><span>{h.name}</span><span>/</span><b>{t.project.path}</b>{prod && <span className="td-prod-label">· production</span>}</div>
        <button style={{ marginLeft: "auto" }} onClick={() => t.setPalette(true)} aria-label="Command palette" className="td-small td-muted">{mac ? "⌘K" : "Ctrl K"}</button>
        <button aria-label="Toggle files and changes" aria-pressed={t.inspectorOpen} onClick={() => t.setInspectorOpen(!t.inspectorOpen)}><PanelRight /></button>
        <button aria-label="Minimize to system tray" onClick={() => t.setTray(true)}><Minus /></button>
      </header>
      <div className="td-body">
        <nav className="td-sidebar" aria-label="Hosts"><Sidebar /></nav>
        <main className="td-main">
          <Tabs />
          <Work />
          {t.launcher && <div className="td-launcher" role="dialog" aria-label="New tab"><div className="td-launch-top"><span>New tab</span><button onClick={() => t.setLauncher(false)} aria-label="Close new tab"><X /></button></div><LaunchContent /></div>}
          {t.toastMsg && <div className="td-toast" role="status">{t.toastMsg}</div>}
        </main>
        <aside className="td-inspector" aria-label="Files changes and ports">
          <div className="td-inspector-tabs">{(["Files", "Changes", "Ports"] as const).map((x) => <button key={x} className={t.inspector === x ? "active" : undefined} aria-pressed={t.inspector === x} onClick={() => t.setInspector(x)}>{x}</button>)}</div>
          <div className="td-inspector-content"><InspectorBody kind={t.inspector} /></div>
        </aside>
      </div>
      <footer className="td-footer">
        <span>{h.kind === "local" ? <Laptop /> : <Server />} {h.name}</span>
        {t.project.branch && <span><GitBranch /> {t.project.branch}</span>}
        <span className="td-footer-right"><Link2 /> {h.kind === "local" ? "local shell" : `${h.runtime} · ${h.status}`}</span>
      </footer>
      {t.tools && <HostTools />}
      {t.tray && (
        <div className="td-tray-screen"><div className="td-tray-menu"><div className="td-tray-heading"><TerminalIcon /> tauminus is running</div><p>Connections, forwards and persistent sessions stay available from the system tray.</p>
          <button className="td-primary" onClick={() => t.setTray(false)}>Open tauminus</button><button onClick={() => { t.setTray(false); t.setOverlay({ kind: "quit" }); }}>Quit…</button></div></div>
      )}
      <Overlays />
      <Onboarding />
      {t.palette && <Palette />}
    </div>
  );
}
