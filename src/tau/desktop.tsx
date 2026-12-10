import { plural } from "./copy";
import { WindowSwitcher } from "./parts";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Pin, Copy, GitBranch, LayoutTemplate, Link2, Maximize2, Minimize2, Minus, PanelLeft, PanelRight, Plus, Power, Settings2 as SettingsIcon, Search, Square, Terminal as TerminalIcon, X, Grip, DotsVertical, WifiOff, RefreshCw } from "./icons";
import { Group, Panel, Separator, useGroupRef, usePanelRef } from "react-resizable-panels";
import { PANEL_LIMITS, RAIL_W, railHysteresis, matchShortcut, shortcutLabel, useTau } from "./store";
import { GoneBanner, StartScreen } from "./start";
import { DiffTab } from "./files-ui";
import { value as prefValue } from "./settings-logic";
import { NeedsPopover, TabStatus, TabMenu, Rail, FileView, HostSettings, InspectorBody, LaunchContent, Overlays, PaneBody, PreviewView, Sidebar, TabIcon, TabName, TabOrigin, Tooltips, cx } from "./parts";
import { docPath, docSuffixes, fitLayout, hostFilePath, initialSizes, isSessionTab, layoutTree, readSizes, type LayoutNode } from "./tabs-logic";
import { LayoutMenu } from "./layout-menu";
import type { Pane, Tab } from "./data";
import { ShareBar, ShareMark, ShareStatus } from "./share";
import { connectionOf } from "./agents";
import { HostTools, RunningWork } from "./tools";
import { Palette } from "./palette";

function Tabs({ plusRef }: { plusRef: React.RefObject<HTMLButtonElement | null> }) {
  const t = useTau();
  const [menu, setMenu] = useState<{ tabId: string; x: number; y: number; opener: HTMLElement } | null>(null);
  const openAt = (tabId: string, el: HTMLElement, x?: number, y?: number) => { const r = el.getBoundingClientRect(); setMenu({ tabId, x: x ?? r.left, y: y ?? r.bottom + 4, opener: el }); };
  const menuTab = menu && t.projectTabs.find((x) => x.id === menu.tabId);
  const layoutBtn = useRef<HTMLButtonElement>(null); const [layoutOpen, setLayoutOpen] = useState(false);
  const canLayout = !!t.tab && isSessionTab(t.tab);
  useEffect(() => { if (!canLayout) setLayoutOpen(false); }, [canLayout]);
  // The strip scrolls by itself; the selected tab is kept in view.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.querySelector<HTMLElement>(".td-tab-wrap.active")?.scrollIntoView?.({ block: "nearest", inline: "nearest" }); }, [t.tab?.id]);
  const sfx = docSuffixes(t.projectTabs); const win = t.host.os.toLowerCase().includes("windows");
  return (<>
    <div className="td-tabs">
      <div className="td-tab-scroll" role="tablist" aria-label="Host sessions" ref={scroller} onWheel={(e) => { const el = e.currentTarget; if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && el.scrollWidth > el.clientWidth) el.scrollLeft += e.deltaY; }}>
      {t.projectTabs.map((x) => {
        const on = t.tab?.id === x.id; const path = docPath(x); const dirty = t.tabDirty(x);
        return (
          <div key={x.id} className={cx("td-tab-wrap", on && "active", x.pinned && "pinned", dirty && "dirty")}>
            <button className={cx("td-tab", on && "active")} role="tab" aria-selected={on} aria-haspopup="menu" data-tip={path ? `${x.type === "diff" ? "Diff of " : ""}${hostFilePath(t.project.path, path, win)}` : undefined}
              aria-label={path ? `${x.name}${sfx[x.id] ? `, ${sfx[x.id]}` : ""}${x.type === "diff" ? ", diff" : ""}${x.transient ? ", preview" : ""}${dirty ? ", unsaved changes" : ""}` : undefined}
              onClick={() => t.selectTab(x.id)} onDoubleClick={() => { if (x.transient) t.keepTab(x.id); }} onAuxClick={(e) => { if (e.button === 1 && !x.pinned) t.requestClose(x.id); }}
              onContextMenu={(e) => { e.preventDefault(); openAt(x.id, e.currentTarget, e.clientX, e.clientY); }}
              onKeyDown={(e) => { if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); openAt(x.id, e.currentTarget); } }}>
              <TabIcon tab={x} /><TabName tab={x} suffix={sfx[x.id]} /><ShareMark tab={x} /><TabOrigin tab={x} /><TabStatus tab={x} />
              {x.pinned && dirty && <span className="td-unsaved" role="img" aria-label="Unsaved changes" />}
              {x.pinned && <span className="td-tab-pin" role="img" aria-label="Pinned" data-tip="Pinned. Close it from the tab menu."><Pin /></span>}
            </button>
            <button className="td-tab-more" aria-label={`Actions for ${x.name}`} aria-haspopup="menu" aria-expanded={menu?.tabId === x.id} onClick={(e) => (menu?.tabId === x.id ? setMenu(null) : openAt(x.id, e.currentTarget))}><DotsVertical /></button>
            {!x.pinned && <button className="td-tab-close" aria-label={dirty ? `Close ${x.name}, unsaved changes` : `Close ${x.name}`} onClick={() => t.requestClose(x.id)}>{dirty && <span className="td-unsaved" aria-hidden />}<X /></button>}
          </div>
        );
      })}
        <button ref={plusRef} className="td-tab-new" aria-haspopup="menu" aria-label="New tab" data-kbd={shortcutLabel("newTerminal", t.platform) + " for a local terminal"} aria-expanded={t.launcher} onClick={() => t.setLauncher(!t.launcher)}><Plus /></button>
      </div>
      <div className="td-tab-actions">
        <button ref={layoutBtn} aria-label="Pane layout" aria-haspopup="menu" aria-expanded={layoutOpen} data-kbd={`${shortcutLabel("split", t.platform)} for the next layout`} disabled={!canLayout} onClick={() => setLayoutOpen((o) => !o)}><LayoutTemplate /></button>
      </div>
    </div>
    {menu && menuTab && <TabMenu tab={menuTab} x={menu.x} y={menu.y} onClose={(refocus) => { const o = menu.opener; setMenu(null); if (refocus) o.focus(); }} />}
    {layoutOpen && canLayout && t.tab && layoutBtn.current && <LayoutMenu tab={t.tab} anchor={layoutBtn.current} onClose={(refocus) => { setLayoutOpen(false); if (refocus) layoutBtn.current?.focus(); }} />}
  </>);
}

function Work() {
  const t = useTau();
  return <><GoneBanner projectId={t.project.id} /><WorkInner /></>;
}
function WorkInner() {
  const t = useTau(); const tab = t.tab;
  if (!tab) return (
    <div className="td-workarea"><div className="td-center-empty"><strong>No open tabs in {t.project.name}</strong><span>{t.project.path} on {t.host.name}</span><span className="td-center-actions"><button className="td-primary" onClick={() => t.newShellTab()}><TerminalIcon /> Open terminal</button><button onClick={() => t.setLauncher(true)}>New tab…</button></span></div></div>
  );
  if (tab.type === "preview") return <div className="td-workarea"><PreviewView /></div>;
  if (tab.type === "settings") return <div className="td-workarea"><HostSettings /></div>;
  if (tab.type === "diff" && tab.diffFile) return <div className="td-workarea"><DiffTab file={tab.diffFile} /></div>;
  if (tab.type === "file" && tab.filePath) return <div className="td-workarea"><FileView key={`${tab.id}:${tab.filePath}`} tab={tab} /></div>;
  const multi = tab.panes.length > 1;
  const max = t.maximized === tab.id;
  return (
    <div className="td-workarea">
      {t.firstLaunch && !t.hintDismissed && t.project.hostId === "local" && (
        <div className="td-hint" style={{ marginBottom: 7 }}>Local shell ready. Optional:
          <button onClick={() => t.setOverlay({ kind: "addhost" })}>Connect SSH host</button><button onClick={() => t.setOverlay({ kind: "project", mode: "add", hostId: "local" })}>Open a project</button>
          <button className="td-hint-close" aria-label="Dismiss hint" onClick={() => t.setHintDismissed(true)}><X /></button></div>
      )}
      <WindowSwitcher tab={tab} />
      <SplitPanes key={tab.id} />
    </div>
  );
}

/** Panes in nested resizable groups (`layoutTree`). Maximize hides every panel that does not hold the maximized pane
 * instead of unmounting it, so content, input and focus survive; restore shows the saved sizes again. */
function SplitPanes() {
  const t = useTau(); const tab = t.tab!; const n = tab.panes.length; const max = n > 1 && t.maximized === tab.id;
  const layout = fitLayout(tab.layout, n); const tree = layoutTree(layout, tab.panes.map((p) => p.id));
  const rev = t.layoutRev + (t.paneRev[tab.id] ?? 0);
  const pane = (p: Pane) => {
    const hidden = max && t.focusedPaneId !== p.id;
    return (
      <section className={cx("td-pane", t.focusedPaneId === p.id && "focused", t.shares[p.id]?.active && "shared", max && !hidden && "is-max")} {...(hidden ? { inert: true } : {})}
        onMouseDown={() => t.focusPane(tab.id, p.id)} onFocus={() => t.focusPane(tab.id, p.id)}>
        <ShareBar paneId={p.id} />
        <PaneBody pane={p} />
        <PaneSize />
        {n > 1 && <PaneControls tabId={tab.id} paneId={p.id} max={max} />}
      </section>
    );
  };
  if (typeof tree !== "object") return <div className="td-split single">{tab.panes[0] && pane(tab.panes[0])}</div>;
  const byId = new Map(tab.panes.map((p) => [p.id, p]));
  const render = (node: LayoutNode, path: string): ReactNode => (typeof node === "string"
    ? (byId.get(node) ? pane(byId.get(node)!) : null)
    : <SplitGroup key={`${layout}${n}-${path}`} tab={tab} layout={layout} node={node} path={path} max={max} rev={rev} render={render} />);
  return <div className={cx("td-split-root", max && "max")}>{render(tree, "g0")}</div>;
}

/** One resizable group of a layout. A two-pane tab keeps its first-pane ratio per tab; larger layouts save sizes per group. */
function SplitGroup({ tab, layout, node, path, max, rev, render }: { tab: Tab; layout: Tab["layout"]; node: Exclude<LayoutNode, string>; path: string; max: boolean; rev: number; render: (node: LayoutNode, path: string) => ReactNode }) {
  const t = useTau(); const g = useGroupRef();
  const ids = node.kids.map((k, i) => (typeof k === "string" ? k : `${path}-${i}`));
  const two = tab.panes.length === 2; const key = `${tab.id}:${layout}:${path}`;
  const base = initialSizes(layout, path === "g0", ids.length);
  const ratio = t.layout.panes[tab.id];
  // Panel defaultSize is fixed at mount; later changes go through setLayout.
  const [init] = useState(() => (two ? (ratio !== undefined ? [ratio, 100 - ratio] : base) : readSizes(t.layout.splits?.[key], ids.length) ?? base));
  const seen = useRef(rev);
  useEffect(() => { if (seen.current === rev) return; seen.current = rev; g.current?.setLayout(Object.fromEntries(ids.map((id, i) => [id, base[i]!]))); }, [rev]); // eslint-disable-line react-hooks/exhaustive-deps
  const h = node.dir === "h"; const min = h ? (ids.length > 2 ? 180 : 260) : (ids.length > 2 ? 90 : 120);
  return (
    <Group groupRef={g} orientation={h ? "horizontal" : "vertical"} className="td-split-group"
      onLayoutChanged={(l, m) => { if (!m.isUserInteraction || max) return; const sizes = ids.map((id) => l[id] ?? 0); if (two) t.setPaneRatio(tab.id, sizes[0]!); else t.setSplitSizes(key, sizes); }}>
      {node.kids.map((k, i) => (
        <Fragment key={ids[i]}>
          {i > 0 && <Separator className={cx("td-sep", h ? "v" : "h")} disabled={max} aria-label={h ? "Resize panes side by side" : "Resize panes top and bottom"} />}
          <Panel id={ids[i]!} defaultSize={`${init[i]}%`} minSize={min} className="td-split-panel">{render(k, ids[i]!)}</Panel>
        </Fragment>
      ))}
    </Group>
  );
}

/** Maximize or restore, and close, in the pane's top right corner. Shown on hover and focus, always on touch screens. */
function PaneControls({ tabId, paneId, max }: { tabId: string; paneId: string; max: boolean }) {
  const t = useTau();
  return (
    <div className="td-pane-ctl">
      <button aria-label={max ? "Restore panes" : "Maximize pane"} data-kbd={shortcutLabel("maximizePane", t.platform)} onClick={() => { t.focusPane(tabId, paneId); t.setMaximized(max ? null : tabId); }}>{max ? <Minimize2 /> : <Maximize2 />}</button>
      <button aria-label="Close pane" data-kbd={shortcutLabel("closePane", t.platform)} onClick={() => t.closePane(paneId)}><X /></button>
    </div>
  );
}

/** Shows cols×rows in the pane corner while its size changes, like a real terminal, then hides. */
function PaneSize() {
  const ref = useRef<HTMLSpanElement>(null); const [txt, setTxt] = useState<string | null>(null);
  useEffect(() => {
    const pane = ref.current?.parentElement; const term = pane?.querySelector<HTMLElement>(".td-terminal"); if (!pane || !term) return;
    const cs = getComputedStyle(term); const ctx = document.createElement("canvas").getContext("2d");
    if (ctx) ctx.font = `${cs.fontSize} ${cs.fontFamily}`;
    const cw = ctx?.measureText("M").width || 7.8; const lh = parseFloat(cs.lineHeight) || 20;
    let first = true; let tm: ReturnType<typeof setTimeout> | undefined;
    const ro = new ResizeObserver(() => {
      const w = term.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); const h = term.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      if (first) { first = false; return; }
      setTxt(`${Math.max(1, Math.floor(w / cw))}×${Math.max(1, Math.floor(h / lh))}`); clearTimeout(tm); tm = setTimeout(() => setTxt(null), 900);
    });
    ro.observe(term); return () => { ro.disconnect(); clearTimeout(tm); };
  }, []);
  return <span ref={ref} className="td-pane-size" aria-hidden={!txt} role="status">{txt}</span>;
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

/** Narrow-window sheet over the work area. Escape or a click outside closes it; focus returns to the opener. */
function Sheet({ side, label, onClose, children }: { side: "left" | "right"; label: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    ref.current?.querySelector<HTMLElement>("input,button:not(.td-sheet-close)")?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (ref.current?.contains(n) || opener?.contains(n) || (n as HTMLElement).closest?.(".td-scrim,.td-menu")) return; onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".td-scrim")) { e.stopPropagation(); onClose(); } };
    document.addEventListener("pointerdown", down); window.addEventListener("keydown", key, true);
    return () => { document.removeEventListener("pointerdown", down); window.removeEventListener("keydown", key, true); if (opener && document.contains(opener)) opener.focus(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cls = cx(side === "left" ? "td-sidebar" : "td-inspector", "td-sheet", side, "anim-in");
  return side === "left" ? <nav ref={ref} className={cls} aria-label={label}>{children}</nav> : <aside ref={ref} className={cls} aria-label={label}>{children}</aside>;
}

type Mode = "wide" | "medium" | "narrow";
const MAIN_MIN = 520;

/** Three columns when they fit; otherwise the inspector becomes a sheet over the work area, then the sidebar too. */
function Body({ plusRef, sheetNav, setSheetNav, sheetInsp, setSheetInsp, onMode }: { plusRef: React.RefObject<HTMLButtonElement | null>; sheetNav: boolean; setSheetNav: (v: boolean) => void; sheetInsp: boolean; setSheetInsp: (v: boolean) => void; onMode: (m: Mode) => void }) {
  const t = useTau(); const w = t.widths;
  const el = useRef<HTMLDivElement>(null); const [bw, setBw] = useState(1280);
  useLayoutEffect(() => { const n = el.current; if (!n) return; const m = () => { if (n.clientWidth > 0) setBw(n.clientWidth); }; const ro = new ResizeObserver(m); ro.observe(n); m(); return () => ro.disconnect(); }, []);
  const sideW = t.navOpen ? w.sidebar : RAIL_W;
  const mode: Mode = bw >= sideW + w.inspector + MAIN_MIN ? "wide" : bw >= sideW + MAIN_MIN ? "medium" : "narrow";
  const side = usePanelRef(), insp = usePanelRef();
  // The sidebar never collapses to nothing: it is either the full tree or the icon rail.
  const rail = mode === "narrow" || !t.navOpen; const inspDocked = mode === "wide" && t.inspectorOpen;
  const fromDrag = useRef(false); const dragging = useRef(false);
  useEffect(() => { const up = () => { dragging.current = false; }; window.addEventListener("pointerup", up); return () => window.removeEventListener("pointerup", up); }, []);
  useEffect(() => { onMode(mode); if (mode !== "narrow") setSheetNav(false); if (mode === "wide") setSheetInsp(false); }, [mode]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const s = side.current, i = insp.current;
    if (i) setPx(null, inspDocked ? w.inspector : 0);
  }, [inspDocked]); // eslint-disable-line react-hooks/exhaustive-deps
  const grp = useGroupRef();
  const [initSide] = useState(() => (rail ? RAIL_W : w.sidebar)); const [initInsp] = useState(() => (inspDocked ? w.inspector : 0));
  /** Set the sidebar to an exact pixel width through the group layout (Panel.resize ignores pixel targets mid-transition). */
  const setPx = (side: number | null, inspector: number | null) => {
    const g = grp.current, gw = el.current?.clientWidth; if (!g || !gw) return;
    const l = g.getLayout(); const sp = side === null ? (l["sidebar"] ?? 0) : (side / gw) * 100; const ip = inspector === null ? (l["inspector"] ?? 0) : (inspector / gw) * 100;
    g.setLayout({ sidebar: sp, main: 100 - sp - ip, inspector: ip });
  };
  const sizeSide = (px: number) => setPx(px, null);
  useEffect(() => { if (fromDrag.current) { fromDrag.current = false; return; } sizeSide(rail ? RAIL_W : w.sidebar); }, [rail]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (t.layoutRev) { setPx(rail ? RAIL_W : w.sidebar, inspDocked ? w.inspector : 0); } }, [t.layoutRev]); // eslint-disable-line react-hooks/exhaustive-deps
  const inspector = <><div className="td-inspector-tabs">{(["Files", "Changes", "Ports"] as const).map((x) => <button key={x} className={t.inspector === x ? "active" : undefined} aria-pressed={t.inspector === x} onClick={() => t.setInspector(x)}>{x}</button>)}</div><div className="td-inspector-content"><InspectorBody kind={t.inspector} /></div></>;
  return (
    <div ref={el} className={cx("td-body", `mode-${mode}`)}>
      <Group groupRef={grp} orientation="horizontal" className="td-body-group" onLayoutChanged={(_l, m) => {
        if (!m.isUserInteraction) return;
        const s = side.current, i = insp.current;
        if (s && mode !== "narrow") {
          const px = s.getSize().inPixels;
          if (rail) { if (px !== RAIL_W) sizeSide(RAIL_W); }
          else if (px < PANEL_LIMITS.sidebar.min) { sizeSide(PANEL_LIMITS.sidebar.min); t.setPanelWidth("sidebar", PANEL_LIMITS.sidebar.min); }
          else t.setPanelWidth("sidebar", px);
        }
        if (i && mode === "wide" && !i.isCollapsed()) t.setPanelWidth("inspector", i.getSize().inPixels);
      }}>
        <Panel id="sidebar" panelRef={side} defaultSize={initSide} minSize={RAIL_W} maxSize={PANEL_LIMITS.sidebar.max} groupResizeBehavior="preserve-pixel-size"
          onResize={(sz, _id, prev) => {
            if (!prev || !dragging.current || mode === "narrow") return;
            // Drag hysteresis: collapse below RAIL_COLLAPSE_AT, expand again only above RAIL_EXPAND_AT.
            const next = railHysteresis(sz.inPixels, !t.navOpen);
            if (next !== !t.navOpen) { fromDrag.current = true; t.setNavOpen(!next); }
          }} className="td-panel-side">
          {rail ? <Rail />
            : <nav className="td-sidebar" aria-label="Hosts"><Sidebar /></nav>}
        </Panel>
        <Separator className={cx("td-sep", "v")} disabled={mode === "narrow"} onPointerDown={() => { dragging.current = true; }} onKeyDown={() => { dragging.current = true; }} onKeyUp={() => { dragging.current = false; }} aria-label="Resize sidebar" />
        <Panel id="main" minSize={MAIN_MIN - 120} groupResizeBehavior="preserve-relative-size" className="td-panel-main">
          <main className="td-main">
            <Tabs plusRef={plusRef} />
            <Work />
            {t.launcher && <Launcher plusRef={plusRef} />}
            {t.toastMsg && <div className="td-toast" role="status">{t.toastMsg}</div>}
            {mode !== "wide" && sheetInsp && <Sheet side="right" label="Files changes and ports" onClose={() => setSheetInsp(false)}><button className="td-sheet-close" aria-label="Close files and changes" onClick={() => setSheetInsp(false)}><X /></button>{inspector}</Sheet>}
          </main>
        </Panel>
        <Separator className={cx("td-sep", "v", !inspDocked && "hidden")} disabled={!inspDocked} aria-label="Resize files and changes" />
        <Panel id="inspector" panelRef={insp} defaultSize={initInsp} minSize={PANEL_LIMITS.inspector.min} maxSize={PANEL_LIMITS.inspector.max} collapsible collapsedSize={0} groupResizeBehavior="preserve-pixel-size" className="td-panel-insp" {...(!inspDocked ? { inert: true } : {})}>
          <aside className="td-inspector" aria-label="Files changes and ports">{inspDocked && inspector}</aside>
        </Panel>
      </Group>
      {sheetNav && <Sheet side="left" label="Hosts" onClose={() => setSheetNav(false)}><Sidebar onPick={() => setSheetNav(false)} /></Sheet>}
    </div>
  );
}

function WindowControls() {
  const t = useTau(); const mac = t.platform === "mac";
  const toTray = prefValue(t.prefs, "workspace.minimize") === "tray"; const quit = prefValue(t.prefs, "workspace.closeButton") === "quit";
  const close = () => (quit ? t.setOverlay({ kind: "quit" }) : t.setLife("tray"));
  // macOS: the three traffic lights sit at the left edge; their glyphs show on hover of the group.
  if (mac) return (
    <div className="td-wc mac" role="group" aria-label="Window">
      <button className="td-tl close" aria-label={quit ? "Quit Tauminus" : "Close to tray"} onClick={close}><X aria-hidden /></button>
      <button className="td-tl min" aria-label={toTray ? "Minimize to tray" : "Minimize"} onClick={() => t.setLife(toTray ? "tray" : "minimized")}><Minus aria-hidden /></button>
      <button className="td-tl zoom" aria-label={t.frameMax ? "Exit full screen" : "Enter full screen"} onClick={() => t.setFrameMax(!t.frameMax)}><Plus aria-hidden /></button>
    </div>
  );
  return (
    <div className={cx("td-wc", mac ? "mac" : "win")} role="group" aria-label="Window">
      <button aria-label={toTray ? "Minimize to tray" : "Minimize"} onClick={() => t.setLife(toTray ? "tray" : "minimized")}><Minus /></button>
      <button aria-label={t.frameMax ? "Restore down" : "Maximize"} onClick={() => t.setFrameMax(!t.frameMax)}>{t.frameMax ? <Copy style={{ transform: "scaleX(-1)" }} /> : <Square />}</button>
      <button className="td-wc-close" aria-label={quit ? "Quit Tauminus" : "Close to tray"} onClick={() => (quit ? t.setOverlay({ kind: "quit" }) : t.setLife("tray"))}><X /></button>
    </div>
  );
}

/** App menu on the app name: Start, Settings, Quit. */
function AppMenu() {
  const t = useTau(); const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return; menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (!menu.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }, [open]);
  const run = (fn: () => void) => { setOpen(false); fn(); };
  const keys = (e: React.KeyboardEvent) => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []); const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
  };
  return (
    <span className="td-app-menu">
      <button ref={btn} className="td-brand" aria-haspopup="menu" aria-expanded={open} data-tip="App menu" onClick={() => setOpen((v) => !v)}><img className="td-mark td-app-mark" src="/brand/tauminus-mark.svg" alt="" aria-hidden draggable={false} /> tauminus</button>
      {open && <div ref={menu} className="td-menu td-side-menu down anim-in" role="menu" aria-label="App menu" onKeyDown={keys}>
        <button role="menuitem" className="td-launch-item" onClick={() => run(() => t.setStartOpen(true))}><LayoutTemplate /><span>Open start screen</span></button>
        <button role="menuitem" className="td-launch-item" onClick={() => run(() => t.openSettings())}><SettingsIcon /><span>Settings</span><small>{shortcutLabel("settings", t.platform)}</small></button>
        <div className="td-menu-sep" role="separator" />
        <button role="menuitem" className="td-launch-item" onClick={() => run(() => t.setOverlay({ kind: "quit" }))}><Power /><span>Quit Tauminus…</span></button>
      </div>}
    </span>
  );
}

function AppWindow() {
  const t = useTau(); const h = t.host;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (t.life !== "open") return;
      const id = matchShortcut(e, t.platform);
      if (id === "palette") { e.preventDefault(); t.openPalette("all"); }
      else if (id === "newTerminal") { e.preventDefault(); t.newLocalTerminal(); }
      else if (id === "split") { e.preventDefault(); t.toggleSplit(); }
      else if (id === "nav") { e.preventDefault(); t.setNavOpen(!t.navOpen); }
      else if (id === "settings") { e.preventDefault(); t.openSettings(); }
      else if (id === "maximizePane") { e.preventDefault(); const tb = t.tab; if (tb && tb.panes.length > 1) t.setMaximized(t.maximized === tb.id ? null : tb.id); }
      else if (id === "closePane") { e.preventDefault(); const tb = t.tab; if (tb && tb.panes.length > 1 && t.focusedPaneId) t.closePane(t.focusedPaneId); }
      else if (e.key === "Escape") { t.setLauncher(false); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [t]);
  const prod = h.env === "production";
  const plusRef = useRef<HTMLButtonElement>(null);
  const needsRef = useRef<HTMLButtonElement>(null); const [needsOpen, setNeedsOpen] = useState(false);
  const closeNeeds = useCallback(() => setNeedsOpen(false), []);
  // Palette "Needs input" opens the same anchored popover.
  useEffect(() => { if (t.overlay?.kind === "attention") { t.setOverlay(null); setNeedsOpen(true); } }, [t.overlay]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mode, setMode] = useState<Mode>("wide"); const [sheetNav, setSheetNav] = useState(false); const [sheetInsp, setSheetInsp] = useState(false);
  const inspShown = mode === "wide" ? t.inspectorOpen : sheetInsp;
  const [frame, setFrame] = useState<{ w: number; h: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const sizeBy = (dw: number, dh: number, base?: { w: number; h: number }) => {
    const r = root.current?.getBoundingClientRect(); const area = root.current?.parentElement?.parentElement?.getBoundingClientRect(); if (!r || !area) return;
    const b = base ?? { w: r.width, h: r.height };
    setFrame({ w: Math.round(Math.min(area.width - 16, Math.max(560, b.w + dw))), h: Math.round(Math.min(area.height - 16, Math.max(420, b.h + dh))) });
  };
  const grip = (e: React.PointerEvent) => {
    e.preventDefault(); const r = root.current!.getBoundingClientRect(); const x0 = e.clientX, y0 = e.clientY; const base = { w: r.width, h: r.height };
    // Window grows from its centre, so a corner drag moves each edge by the pointer delta.
    const move = (ev: PointerEvent) => sizeBy((ev.clientX - x0) * 2, (ev.clientY - y0) * 2, base);
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  return (
    <div ref={root} style={!t.frameMax && frame ? { maxWidth: frame.w, maxHeight: frame.h } : undefined} className={cx("tm td-app", mode === "narrow" && "narrow-top", !t.navOpen && "no-nav", !t.inspectorOpen && "no-inspector", prod && "td-prod")}>
      <header className={cx("td-top", t.platform === "mac" && "mac")}>
        {t.platform === "mac" && <WindowControls />}
        <button aria-label={(mode === "narrow" ? sheetNav : t.navOpen) ? "Hide sidebar" : "Show sidebar"} data-kbd={shortcutLabel("nav", t.platform)} aria-pressed={mode === "narrow" ? sheetNav : t.navOpen} onClick={() => (mode === "narrow" ? setSheetNav(!sheetNav) : t.setNavOpen(!t.navOpen))}><PanelLeft /></button>
        <AppMenu />
        <div className="td-top-spacer" aria-hidden />
        <button onClick={() => t.openPalette("all")} aria-label={`Search commands (${shortcutLabel("palette", t.platform)})`} data-tip="Search commands" className="td-palette-btn"><Search /><span className="td-palette-text">Search commands</span> <kbd>{shortcutLabel("palette", t.platform)}</kbd></button>
        <button aria-label={inspShown ? "Hide files and changes" : "Show files and changes"} aria-pressed={inspShown} onClick={() => (mode === "wide" ? t.setInspectorOpen(!t.inspectorOpen) : setSheetInsp(!sheetInsp))}><PanelRight /></button>
        {t.platform !== "mac" && <WindowControls />}
      </header>
      {t.startOpen && <StartScreen />}
      <div style={{ display: t.startOpen ? "none" : "contents" }}><Body plusRef={plusRef} sheetNav={sheetNav} setSheetNav={setSheetNav} sheetInsp={sheetInsp} setSheetInsp={setSheetInsp} onMode={setMode} /></div>
      <footer className="td-footer">
        <span className={cx("td-footer-state", h.status !== "connected" && "warn")} role="status" data-tip={h.kind === "local" ? undefined : `${h.name} at ${h.user}@${h.addr}`}>{h.status === "connected" ? <Link2 /> : <WifiOff />} {h.kind === "local" ? "Local shell" : <><span>{h.name}</span><span>{connectionOf(h)}</span><span>{h.runtime}</span></>}</span>
        {t.project.branch && <span><GitBranch /> {t.project.branch}</span>}
        <span className="td-footer-right">
          <ShareStatus />
          <RunningWork />
          {t.connIssues.offline.length > 0 && <span className="td-footer-conn" data-tip={t.connIssues.offline.map((x) => x.name).join(", ")}><WifiOff />{plural(t.connIssues.offline.length, "host")} offline</span>}
          {t.connIssues.reconnecting.length > 0 && <span className="td-footer-conn" data-tip={t.connIssues.reconnecting.map((x) => x.name).join(", ")}><RefreshCw />{t.connIssues.reconnecting.length} reconnecting</span>}
          <button ref={needsRef} className="td-footer-needs" aria-expanded={needsOpen} aria-haspopup="dialog" onClick={() => setNeedsOpen((o) => !o)}>{t.needsInput > 0 ? `${t.needsInput} need${t.needsInput === 1 ? "s" : ""} input` : "Nothing needs input"}</button>
        </span>
      </footer>
      {!t.frameMax && <button className="td-window-grip" aria-label="Resize window" data-kbd="Drag, or use arrow keys" onPointerDown={grip}
        onKeyDown={(e) => { const d = e.shiftKey ? 80 : 20; const m: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }; const v = m[e.key]; if (v) { e.preventDefault(); sizeBy(v[0], v[1]); } }}><Grip /></button>}
      {t.tools && <HostTools />}
      {needsOpen && needsRef.current && <NeedsPopover anchor={needsRef.current} onClose={closeNeeds} />}
      <Overlays />
      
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
      {t.life === "minimized" && <div className="td-sys-state anim-in" role="status"><img className="td-mark td-app-mark" src="/brand/tauminus-mark.svg" alt="" aria-hidden draggable={false} /><h2>Tauminus is minimized to the taskbar</h2><p>Everything keeps running. Restore it from the taskbar button below.</p><div className="td-sys-actions"><button className="td-primary" onClick={() => t.setLife("open")}>Restore window</button></div></div>}
      {t.life === "tray" && t.overlay?.kind !== "quit" && <div className="td-sys-state anim-in" role="status"><img className="td-mark td-app-mark" src="/brand/tauminus-mark.svg" alt="" aria-hidden draggable={false} /><h2>Tauminus is running in the tray</h2><p>The window is closed. Terminals, agents, transfers and forwards keep running.</p><div className="td-sys-actions"><button className="td-primary" onClick={() => t.setLife("open")}>Restore</button><button onClick={() => t.setOverlay({ kind: "quit" })}><Power /> Quit app…</button></div></div>}
      {t.life === "quit" && <div className="td-sys-state anim-in" role="status"><Power /><h2>Tauminus is not running</h2><p>Persistent tmux and Herdr sessions are still on their hosts and reattach on launch.</p><div className="td-sys-actions"><button className="td-primary" onClick={t.launchApp}>Launch tauminus</button></div></div>}
      {!open && <div className="tm"><Overlays /></div>}
    </div>
    {t.life !== "open" && <div className="td-taskbar" role="toolbar" aria-label="Simulated taskbar">
      {t.life === "minimized" && <button className="td-taskbar-app running" aria-label="Restore tauminus" onClick={() => t.setLife("open")}><img className="td-mark td-app-mark" src="/brand/tauminus-mark.svg" alt="" aria-hidden draggable={false} /> tauminus</button>}
      <span className="td-tray-icons">{t.life !== "quit" && <button aria-label="Open Tauminus from the tray" onClick={() => t.setLife("open")}><img className="td-mark td-app-mark" src="/brand/tauminus-mark.svg" alt="" aria-hidden draggable={false} /></button>}</span>
    </div>}
    <Tooltips />
  </>);
}
