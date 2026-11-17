import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Columns2, Copy, GitBranch, Link2, Minus, PanelLeft, PanelRight, Plus, Power, Rows2, Search, Server, Square, Terminal as TerminalIcon, X, Laptop } from "lucide-react";
import { matchShortcut, shortcutLabel, useTau } from "./store";
import { PaneStatusInline, DocumentView, HostSettings, InspectorBody, LaunchContent, NeedsInput, Onboarding, Overlays, PaneBody, PaneHead, PreviewView, Sidebar, TabIcon, Tooltips, cx } from "./parts";
import { HostTools } from "./tools";
import { Palette } from "./palette";

function Tabs({ plusRef }: { plusRef: React.RefObject<HTMLButtonElement | null> }) {
  const t = useTau();
  return (
    <div className="td-tabs" role="tablist" aria-label="Host sessions">
      {t.projectTabs.map((x) => {
        const on = t.tab?.id === x.id;
        return (
          <div key={x.id} className={cx("td-tab-wrap", on && "active")}>
            <button className={cx("td-tab", on && "active")} role="tab" aria-selected={on} onClick={() => t.selectTab(x.id)} onAuxClick={(e) => { if (e.button === 1) t.setOverlay({ kind: "close-tab", tabId: x.id }); }}>
              <TabIcon tab={x} />{x.name}{x.panes.some((p) => p.question) && <NeedsInput />}
            </button>
            <button className="td-tab-close" aria-label={`Close ${x.name}`} onClick={() => (x.type === "preview" || x.type === "settings" ? t.closeTab(x.id, "end") : t.setOverlay({ kind: "close-tab", tabId: x.id }))}><X /></button>
          </div>
        );
      })}
      <div className="td-tab-actions">
        {t.tab && t.tab.panes.length === 1 && !t.doc && <PaneStatusInline pane={t.tab.panes[0]!} />}
        <button ref={plusRef} aria-haspopup="menu" aria-label="New tab" data-kbd={shortcutLabel("newTerminal", t.platform) + " for a local terminal"} aria-expanded={t.launcher} onClick={() => t.setLauncher(!t.launcher)}><Plus /></button>
        <button aria-label={t.tab && t.tab.panes.length > 1 ? "Change split layout" : "Split pane"} data-kbd={shortcutLabel("split", t.platform)} disabled={!t.tab || t.tab.type === "preview" || t.tab.type === "settings"} onClick={t.toggleSplit}>{t.tab && t.tab.panes.length > 1 && t.tab.layout === "cols" ? <Rows2 /> : <Columns2 />}</button>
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
            {multi && <PaneHead tab={tab} pane={p} canMax canClose />}
            <PaneBody pane={p} />
          </section>
        ))}
      </div>
    </div>
  );
}

/** Anchored under the + button. Escape or an outside click closes it and focus returns to +. */
function Launcher({ plusRef }: { plusRef: React.RefObject<HTMLButtonElement | null> }) {
  const t = useTau(); const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    const b = plusRef.current, m = ref.current?.offsetParent as HTMLElement | null; if (!b || !m) return;
    const br = b.getBoundingClientRect(), mr = m.getBoundingClientRect(); const w = ref.current!.offsetWidth;
    setPos({ left: Math.max(8, Math.min(br.left - mr.left, mr.width - w - 8)), top: br.bottom - mr.top + 4 });
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [plusRef]);
  const close = (refocus = true) => { t.setLauncher(false); if (refocus) plusRef.current?.focus(); };
  useEffect(() => {
    const down = (e: PointerEvent) => { const n = e.target as Node; if (ref.current?.contains(n) || plusRef.current?.contains(n)) return; close(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="td-launcher td-menu anim-in" style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); close(); } }}>
      <LaunchContent onDone={() => t.setLauncher(false)} />
    </div>
  );
}

function WindowControls() {
  const t = useTau(); const mac = t.platform === "mac";
  return (
    <div className={cx("td-wc", mac ? "mac" : "win")} role="group" aria-label="Window">
      <button aria-label="Minimize" onClick={() => t.setLife("minimized")}><Minus /></button>
      <button aria-label={t.frameMax ? "Restore down" : "Maximize"} onClick={() => t.setFrameMax(!t.frameMax)}>{t.frameMax ? <Copy style={{ transform: "scaleX(-1)" }} /> : <Square />}</button>
      <button className="td-wc-close" aria-label="Close to tray" onClick={() => t.setLife("tray")}><X /></button>
    </div>
  );
}

function AppWindow() {
  const t = useTau(); const h = t.host;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (t.life !== "open") return;
      const id = matchShortcut(e, t.platform);
      if (id === "palette") { e.preventDefault(); t.setPalette(true); }
      else if (id === "newTerminal") { e.preventDefault(); t.newLocalTerminal(); }
      else if (id === "split") { e.preventDefault(); t.toggleSplit(); }
      else if (id === "nav") { e.preventDefault(); t.setNavOpen(!t.navOpen); }
      else if (e.key === "Escape") { t.setLauncher(false); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [t]);
  const prod = h.env === "production";
  const plusRef = useRef<HTMLButtonElement>(null);
  return (
    <div className={cx("tm td-app", !t.navOpen && "no-nav", !t.inspectorOpen && "no-inspector", prod && "td-prod")}>
      <header className="td-top">
        <button aria-label={t.navOpen ? "Hide sidebar" : "Show sidebar"} data-kbd={shortcutLabel("nav", t.platform)} aria-pressed={t.navOpen} onClick={() => t.setNavOpen(!t.navOpen)}><PanelLeft /></button>
        <div className="td-brand"><span className="td-mark"><TerminalIcon /></span> tauminus</div>
        <div className="td-breadcrumb"><span className="td-crumb-host">{h.kind === "local" ? <Laptop /> : <Server />}{h.name}</span><span className="td-crumb-sep">/</span><b>{t.project.path}</b>{prod && <span className="td-prod-label">· production</span>}</div>
        <button onClick={() => t.setPalette(true)} aria-label="Command palette" className="td-palette-btn"><Search /> Search commands <kbd>{shortcutLabel("palette", t.platform)}</kbd></button>
        <button aria-label={t.inspectorOpen ? "Hide files and changes" : "Show files and changes"} aria-pressed={t.inspectorOpen} onClick={() => t.setInspectorOpen(!t.inspectorOpen)}><PanelRight /></button>
        <WindowControls />
      </header>
      <div className="td-body">
        <nav className="td-sidebar" aria-label="Hosts"><Sidebar /></nav>
        <main className="td-main">
          <Tabs plusRef={plusRef} />
          <Work />
          {t.launcher && <Launcher plusRef={plusRef} />}
          {t.toastMsg && <div className="td-toast" role="status">{t.toastMsg}</div>}
        </main>
        <aside className="td-inspector" aria-label="Files changes and ports">
          <div className="td-inspector-tabs">{(["Files", "Changes", "Ports"] as const).map((x) => <button key={x} className={t.inspector === x ? "active" : undefined} aria-pressed={t.inspector === x} onClick={() => t.setInspector(x)}>{x}</button>)}</div>
          <div className="td-inspector-content"><InspectorBody kind={t.inspector} /></div>
        </aside>
      </div>
      <footer className="td-footer">
        <span><Link2 /> {h.kind === "local" ? "Local shell" : `${h.runtime} · ${h.status}`}</span>
        {t.project.branch && <span><GitBranch /> {t.project.branch}</span>}
        <span className="td-footer-right">{t.attention.length > 0 ? `${t.attention.length} need${t.attention.length === 1 ? "s" : ""} you` : "Nothing needs you"}</span>
      </footer>
      {t.tools && <HostTools />}
      <Overlays />
      <Onboarding />
      {t.palette && <Palette />}
    </div>
  );
}

/** Simulated desktop: window frame, OS taskbar and tray. The window stays mounted so nothing is lost. */
export function Desktop() {
  const t = useTau();
  const open = t.life === "open";
  return (<>
    <div className={cx("td-stage-area", t.frameMax && "maximized")}>
      {t.life !== "quit" && <div style={{ display: open ? "contents" : "none" }}><AppWindow /></div>}
      {t.life === "minimized" && <div className="td-sys-state anim-in" role="status"><TerminalIcon /><h2>Tauminus is minimized to the taskbar</h2><p>Everything keeps running. Restore it from the taskbar button below.</p><div className="td-sys-actions"><button className="td-primary" onClick={() => t.setLife("open")}>Restore window</button></div></div>}
      {t.life === "tray" && t.overlay?.kind !== "quit" && <div className="td-sys-state anim-in" role="status"><TerminalIcon /><h2>Tauminus is running in the tray</h2><p>The window is closed. Terminals, agents, transfers and forwards keep running.</p><div className="td-sys-actions"><button className="td-primary" onClick={() => t.setLife("open")}>Restore</button><button onClick={() => t.setOverlay({ kind: "quit" })}><Power /> Quit app…</button></div></div>}
      {t.life === "quit" && <div className="td-sys-state anim-in" role="status"><Power /><h2>Tauminus is not running</h2><p>Persistent tmux and Herdr sessions are still on their hosts and reattach on launch.</p><div className="td-sys-actions"><button className="td-primary" onClick={t.launchApp}>Launch tauminus</button></div></div>}
      {!open && <div className="tm"><Overlays /></div>}
    </div>
    {t.life !== "open" && <div className="td-taskbar" role="toolbar" aria-label="Simulated taskbar">
      {t.life === "minimized" && <button className="td-taskbar-app running" aria-label="Restore tauminus" onClick={() => t.setLife("open")}><TerminalIcon /> tauminus</button>}
      <span className="td-tray-icons">{t.life !== "quit" && <button aria-label="Tauminus in the tray · open" onClick={() => t.setLife("open")}><TerminalIcon /></button>}</span>
    </div>}
    <Tooltips />
  </>);
}
