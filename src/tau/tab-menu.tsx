/** The tab menu (right click, the tab's ⋮ button, Shift+F10 or the Menu key) and the dialogs it opens. */
import { useLayoutEffect, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowLeftToLine, ArrowRightToLine, ChevronRight, CircleStop, ColumnsPlusRight, Copy, File, Folder, Info, Maximize2, Minimize2, Pencil, Pin, PinOff, RowsPlusBottom, Save, SelectionInverse, Server, Share2, SquareSplitHorizontal, SquareSplitVertical, SquareTerminal, SquareX, Tag, Terminal as TerminalIcon, Textbox, X } from "./icons";
import { STATUS, canCancel } from "./agents";
import { AgentIcon } from "./agents-ui";
import { Dialog } from "./dialog";
import { plural } from "./copy";
import { shellLabel, type Tab } from "./data";
import { shortcutLabel, useTau, type Overlay } from "./store";
import { NAME_MAX, bulkReason, checkName, docPath, fileName, fitLayout, layoutLabel, hostFilePath, hostPathRef, isDocTab, isSessionTab, moveReason, runtimeSession, splitReason, stripOrder, toConfig, workingDir, type BulkKind, type SplitDir } from "./tabs-logic";

type Tau = ReturnType<typeof useTau>;
interface Item { label: string; icon: ReactNode; run?: (() => void) | undefined; reason?: string | undefined; hint?: ReactNode; kbd?: string; sub?: boolean; mono?: boolean }
type Entry = Item | "sep";

const copyText = (t: Tau, text: string, what: string) => {
  try { void navigator.clipboard?.writeText(text)?.catch(() => {}); } catch { /* no clipboard in this context */ }
  t.toast(`Copied ${what}`);
};

/** Tab actions grouped by what they touch: panes and the agent, closing, references, splits, pinning, names, configs. */
export function TabMenu({ tab, x, y, onClose }: { tab: Tab; x: number; y: number; onClose: (refocus: boolean) => void }) {
  const t = useTau(); const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  const [level, setLevel] = useState<"main" | "copy">("main");
  const focusTo = useRef<"first" | "parent">("first");
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8)), top: Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8)) });
    const enabled = Array.from(el.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'));
    const target = focusTo.current === "parent" ? el.querySelector<HTMLElement>("[data-sub]") : level === "copy" ? enabled[1] ?? enabled[0] : enabled[0];
    target?.focus();
  }, [x, y, level]);
  useEffect(() => {
    const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(false); };
    document.addEventListener("pointerdown", d); return () => document.removeEventListener("pointerdown", d);
  });

  const project = t.projects.find((p) => p.id === tab.projectId) ?? t.project;
  const host = t.hosts.find((h) => h.id === project.hostId) ?? t.host;
  const focusedId = t.tab?.id === tab.id ? t.focusedPaneId : undefined;
  const focused = tab.panes.find((p) => p.id === focusedId) ?? tab.panes[0];
  const multi = tab.panes.length > 1; const isMax = t.maximized === tab.id; const session = isSessionTab(tab);
  const s = focused?.kind === "agent" ? t.sessions.find((x) => x.paneId === focused.id) : undefined;
  const why = s ? (s.status === "cancelling" ? "Cancel already requested" : `Nothing to cancel: ${STATUS[s.status].label}`) : "";
  /** Pane actions act on this tab, so it becomes the selected tab first. */
  const run = (fn: () => void) => { onClose(false); t.selectTab(tab.id); fn(); };
  const act = (fn: () => void, refocus = false) => { onClose(refocus); fn(); };
  const dialog = (o: NonNullable<Overlay>) => act(() => t.setOverlay(o), true);
  // The sidebar opens this menu for tabs of other projects too: bulk closes use that project's strip, moves need the same project.
  const strip = stripOrder(t.tabs[tab.projectId] ?? []); const active = t.tab?.projectId === tab.projectId ? t.tab : undefined;
  const bulk = (label: string, icon: ReactNode, kind: BulkKind): Item => { const r = bulkReason(strip, tab.id, kind); return { label, icon, reason: r, run: r ? undefined : () => act(() => t.closeTabs(tab.id, kind)) }; };
  const split = (label: string, icon: ReactNode, d: SplitDir): Item => { const r = splitReason(tab); return { label, icon, reason: r, run: r ? undefined : () => act(() => t.splitTab(tab.id, d)) }; };
  const move = (label: string, icon: ReactNode, d: SplitDir): Item => { const r = moveReason(tab, active); return { label, icon, reason: r, run: r || !active ? undefined : () => act(() => t.moveTabInto(tab.id, active.id, d)) }; };
  const noPanes = "Only terminal and agent tabs have panes";

  const main: Entry[] = [
    ...(session && focused ? [
      { label: isMax ? "Restore Panes" : "Maximize Pane", icon: isMax ? <Minimize2 /> : <Maximize2 />, reason: multi ? undefined : "Only one pane in this tab", hint: shortcutLabel("maximizePane", t.platform), kbd: shortcutLabel("maximizePane", t.platform), run: multi ? () => run(() => { t.focusPane(tab.id, focused.id); t.setMaximized(isMax ? null : tab.id); }) : undefined },
      { label: "Close Pane", icon: <X />, reason: multi ? undefined : "Only one pane; close the tab instead", hint: shortcutLabel("closePane", t.platform), run: multi ? () => run(() => t.closePane(focused.id)) : undefined },
      { label: "Share Session…", icon: <Share2 />, run: () => run(() => t.setOverlay({ kind: "share", paneId: focused.id })) },
      ...(s ? [
        { label: "Session Info", icon: <Info />, run: () => run(() => t.setOverlay({ kind: "session-info", sessionId: s.id })) },
        { label: "Cancel Agent Task", icon: <CircleStop />, reason: canCancel(s.status) ? undefined : why, run: canCancel(s.status) ? () => run(() => t.cancelSession(s.id)) : undefined },
      ] : []),
      "sep" as const,
    ] : []),
    { label: "Close", icon: <X />, run: () => act(() => t.requestClose(tab.id), session || t.tabDirty(tab)) },
    bulk("Close Other Tabs", <SelectionInverse />, "others"),
    bulk("Close All Tabs", <SquareX />, "all"),
    bulk("Close Tabs to the Left", <ArrowLeftToLine />, "left"),
    bulk("Close Tabs to the Right", <ArrowRightToLine />, "right"),
    "sep",
    { label: "Copy Path/Reference…", icon: <Copy />, sub: true, run: () => { focusTo.current = "first"; setLevel("copy"); } },
    "sep",
    split("Split Right", <ColumnsPlusRight />, "right"),
    move("Split and Move Right", <SquareSplitHorizontal />, "right"),
    split("Split Down", <RowsPlusBottom />, "down"),
    move("Split and Move Down", <SquareSplitVertical />, "down"),
    "sep",
    { label: tab.pinned ? "Unpin Tab" : "Pin Tab", icon: tab.pinned ? <PinOff /> : <Pin />, run: () => act(() => t.togglePin(tab.id), true) },
    "sep",
    { label: "Rename Tab…", icon: <Pencil />, ...(isDocTab(tab) ? { reason: "File tabs show the file name" } : { run: () => dialog({ kind: "rename-tab", tabId: tab.id }) }) },
    { label: "Rename Pane…", icon: <Textbox />, reason: session && focused ? undefined : noPanes, run: session && focused ? () => dialog({ kind: "rename-pane", tabId: tab.id, paneId: focused.id }) : undefined },
    "sep",
    { label: "Save as New Config…", icon: <Save />, reason: session ? undefined : "Only terminal and agent tabs", run: session ? () => dialog({ kind: "save-config", tabId: tab.id }) : undefined },
  ];

  const cwd = workingDir(tab, focused?.id, project.path); const ref2 = hostPathRef(host, cwd); const sess = runtimeSession(tab);
  const back = () => { focusTo.current = "parent"; setLevel("main"); };
  const file = docPath(tab); const full = file ? hostFilePath(project.path, file, host.os.toLowerCase().includes("windows")) : ""; const fileRef = file ? hostPathRef(host, full) : "";
  const copyMenu: Entry[] = file ? [
    { label: "Back", icon: <ArrowLeft />, run: back },
    "sep",
    { label: "Copy path", icon: <File />, hint: full, mono: true, run: () => act(() => copyText(t, full, "path"), true) },
    { label: "Copy relative path", icon: <Folder />, hint: file, mono: true, run: () => act(() => copyText(t, file, "relative path"), true) },
    { label: "Copy host and path", icon: <Server />, hint: fileRef, mono: true, run: () => act(() => copyText(t, fileRef, "host and path"), true) },
    { label: "Copy file name", icon: <Tag />, hint: fileName(file), run: () => act(() => copyText(t, fileName(file), "file name"), true) },
  ] : [
    { label: "Back", icon: <ArrowLeft />, run: back },
    "sep",
    { label: "Copy working directory", icon: <Folder />, hint: cwd, mono: true, run: () => act(() => copyText(t, cwd, "working directory"), true) },
    { label: "Copy host and path", icon: <Server />, hint: ref2, mono: true, run: () => act(() => copyText(t, ref2, "host and path"), true) },
    { label: "Copy session name", icon: <SquareTerminal />, ...(sess ? { hint: sess, mono: true, run: () => act(() => copyText(t, sess, "session name"), true) } : { reason: "Not a tmux or Herdr session" }) },
    { label: "Copy tab name", icon: <Tag />, hint: tab.name, run: () => act(() => copyText(t, tab.name, "tab name"), true) },
  ];

  const keys = (e: React.KeyboardEvent) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []); const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (level === "copy") back(); else onClose(true); }
    else if (e.key === "ArrowLeft" && level === "copy") { e.preventDefault(); back(); }
    else if (e.key === "ArrowRight" && level === "main" && (document.activeElement as HTMLElement | null)?.dataset["sub"] !== undefined) { e.preventDefault(); focusTo.current = "first"; setLevel("copy"); }
    else if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i < 0 ? -1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Tab") onClose(false);
  };
  const entries = level === "main" ? main : copyMenu;
  return createPortal(
    <div className="tm"><div ref={ref} className={`td-menu td-tab-menu td-tabbar-menu anim-in${level === "copy" ? " is-sub" : ""}`} role="menu" aria-label={level === "main" ? `${tab.name} actions` : "Copy Path/Reference"} style={{ left: pos.left, top: pos.top }} onKeyDown={keys}>
      {entries.map((it, i) => it === "sep" ? <div key={`s${i}`} className="td-menu-sep" role="separator" /> : (
        <button key={it.label} role="menuitem" className="td-launch-item" disabled={!it.run} data-reason={it.reason} data-kbd={it.kbd} {...(it.sub ? { "data-sub": "", "aria-haspopup": "menu" as const } : {})} onClick={() => it.run?.()}>
          {it.icon}<span>{it.label}</span>
          {!it.run && it.reason && !it.hint ? <small>{it.reason}</small> : it.hint ? <small className={it.mono ? "td-menu-value td-mono" : "td-menu-value"} data-full={typeof it.hint === "string" ? it.hint : undefined}>{it.hint}</small> : null}
          {it.sub && <ChevronRight className="td-menu-sub-chev" aria-hidden />}
        </button>
      ))}
    </div></div>, document.body);
}

/** One text field: trimmed, capped, never empty; Enter saves and Escape cancels. */
function NameDialog({ title, description, field, initial, what, taken, saveLabel, onSave, onClose, children }: {
  title: string; description?: string | undefined; field: string; initial: string; what: string; taken?: string[]; saveLabel: string; onSave: (name: string) => void; onClose: () => void; children?: ReactNode;
}) {
  const [v, setV] = useState(initial.slice(0, NAME_MAX)); const selected = useRef(false);
  const c = checkName(v, what, taken);
  const save = () => { if (!c.ok) return; onSave(c.name); onClose(); };
  return (
    <Dialog size="sm" title={title} description={description} onClose={onClose}
      footer={<><button onClick={onClose}>Cancel</button><button className="td-primary" disabled={!c.ok} data-reason={c.ok ? undefined : c.reason} onClick={save}>{saveLabel}</button></>}>
      <form className="td-project-form td-name-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <label className="td-form-label">{field}
          <input data-autofocus value={v} maxLength={NAME_MAX} spellCheck={false} aria-invalid={!c.ok} aria-describedby={c.ok ? undefined : "name-err"}
            onFocus={(e) => { if (!selected.current) { selected.current = true; e.currentTarget.select(); } }} onChange={(e) => setV(e.target.value)} />
        </label>
        {c.ok ? <small className="td-name-count" aria-hidden>{c.name.length}/{NAME_MAX}</small> : <small id="name-err" className="td-form-err" role="alert">{c.reason}</small>}
      </form>
      {children}
    </Dialog>
  );
}

/** Rename tab, rename pane and save-as-config dialogs, opened from the tab menu. */
export function TabDialog({ overlay: o, onClose }: { overlay: Extract<NonNullable<Overlay>, { kind: "rename-tab" | "rename-pane" | "save-config" }>; onClose: () => void }) {
  const t = useTau();
  const tab = Object.values(t.tabs).flat().find((x) => x.id === o.tabId); if (!tab) return null;
  const p = t.projects.find((x) => x.id === tab.projectId); const h = p && t.hosts.find((x) => x.id === p.hostId);
  const where = p && h ? `${p.name} on ${h.name}` : undefined;
  if (o.kind === "rename-tab") {
    const taken = (t.tabs[tab.projectId] ?? []).filter((x) => x.id !== tab.id).map((x) => x.name);
    return <NameDialog title="Rename tab" description={`${tab.name} in ${where ?? ""}`} field="Tab name" what="tab name" initial={tab.name} taken={taken} saveLabel="Rename"
      onSave={(n) => { t.renameTab(tab.id, n); t.toast(`Renamed tab to ${n}`); }} onClose={onClose} />;
  }
  if (o.kind === "rename-pane") {
    const pane = tab.panes.find((x) => x.id === o.paneId); if (!pane) return null;
    return <NameDialog title="Rename pane" description={`${pane.title} in ${tab.name}`} field="Pane name" what="pane name" initial={pane.title} saveLabel="Rename"
      onSave={(n) => { t.renamePane(pane.id, n); t.toast(`Renamed pane to ${n}`); }} onClose={onClose} />;
  }
  if (!p || !h) return null;
  const taken = t.configs.filter((c) => c.projectId === p.id).map((c) => c.name);
  const preview = toConfig(tab, tab.name, p.path, t.shells[h.id] ?? h.defaultShell, "preview");
  return (
    <NameDialog title="Save as new config" description={`Opens from New tab in ${where}. Terminal output is not saved.`} field="Config name" what="config name" initial={tab.name} taken={taken} saveLabel="Save config"
      onSave={(n) => t.saveConfig(tab.id, n)} onClose={onClose}>
      <div className="td-config-sum">
        <div className="td-config-sum-head"><span>{plural(preview.panes.length, "pane")}</span><span>{preview.panes.length < 2 ? "Single pane" : layoutLabel(fitLayout(preview.layout, preview.panes.length))}</span></div>
        <ul aria-label="Panes in this config">
          {preview.panes.map((cp, i) => (
            <li key={i}>{cp.kind === "agent" ? <AgentIcon agent={cp.agent ?? ""} /> : <TerminalIcon aria-hidden />}
              <span className="td-trunc">{cp.title}</span>
              <small className="td-mono td-trunc" data-full={cp.cwd}>{cp.kind === "agent" ? cp.agent : shellLabel(cp.shell ?? "")} in {cp.cwd}</small></li>
          ))}
        </ul>
      </div>
    </NameDialog>
  );
}
