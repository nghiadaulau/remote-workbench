import { plural } from "./copy";
import { CancelAgent } from "./agents-ui";
import { canCancel } from "./agents";
import { Ellipsis as Ellipsis, CircleStop, FileDiff, BrandMark, FolderPlus } from "./icons";
import { forgeMark, osMark } from "./brand";
import { browse, loadHistory, nextWord, remember, saveHistory, suggestion } from "./suggest";
import { ProjectDialog, RemoveProjectDialog, RowMenu, hostMenuItems, projectMenuItems, useRowMenu } from "./tree-menu";
import { originTip, projectMarkers, tabOrigin } from "./projects-logic";
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronsDownUp, ChevronsUpDown, LocateFixed, Pin, Wrench, LayoutTemplate, MoreHorizontal, ArrowLeft, MessageSquareDot, Power, CircleCheck, CircleSlash, ArrowRight, ArrowUpRight, Bot, Check, ChevronRight, Database, FileCode2, FileText, Folder, FolderOpen, GitBranch, GitPullRequest, Globe, Laptop, Layers, LockKeyhole, Maximize2, Minimize2, Plus, RefreshCw, RotateCw, Server, Settings2, Share2, Sparkles, SquareTerminal, Terminal as TerminalIcon, WifiOff, X } from "./icons";
import { AGENTS, AGENT_CMD, LOCAL_ID, promptFor, shellLabel, type Host, type Line, type Pane, type Tab } from "./data";
import { nodeKey, shortcutLabel, useTau, type InspectorTab, type Startup } from "./store";
import { Dialog } from "./dialog";
import { TabDialog, TabMenu } from "./tab-menu";
import { configReason, docSuffixes, isDocTab, stripOrder } from "./tabs-logic";
import { continues, highlightShell, inputRows, isLongCommand, lineCount, normalizePaste, onFirstLine, onLastLine, promptPlace, runTime } from "./term-input";
import { hostTag } from "./host-tag";
import { ShareDialog, ShareMark } from "./share";
import { ChangesPanel, CloseFileDialog, DiffView, FileIcon, FileTree, FileView } from "./files-ui";
import { AddHostDialog } from "./addhost";
import { SettingsDialog } from "./settings";
import { value as prefValue } from "./settings-logic";
import { AgentIcon, AgentsList, StatusMark } from "./agents-ui";
import { SOURCE_LABEL, runtimeLabel, survivalText, matchProject } from "./discovery";
import { Boxes, Info, Radar, ScanSearch, ShieldAlert } from "./icons";
import { AlertTriangle as WarnIcon, Copy, ScrollText as CopyOut } from "./icons";
import { STATUS, STATUS_SOURCE_LABEL, allowedModes, hostAxes, layers, offlineText, paneSession } from "./agents";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

/** The single "Needs input" marker, used everywhere that state appears. */
export function NeedsInput({ count }: { count?: number }) {
  const label = count && count > 1 ? `Needs input, ${count}` : "Needs input";
  return <span className="td-needs" role="img" aria-label={label} data-tip={label}><MessageSquareDot /></span>;
}

/** Tooltip layer: icon-only buttons (aria-label, no text) and [data-tip] elements. Fixed position, never clipped. */
/** True when an element's text (or an input's placeholder) is cut off. Truncated chrome text gets a full-value tooltip. */
function isTruncated(el: HTMLElement) {
  if (el instanceof HTMLInputElement) {
    if (el.value) return false; const cs = getComputedStyle(el); const c = document.createElement("canvas").getContext("2d"); if (!c) return false;
    c.font = `${cs.fontSize} ${cs.fontFamily}`; return c.measureText(el.placeholder).width > el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  }
  return el.scrollWidth > el.clientWidth + 1;
}
export function Tooltips() {
  const [tip, setTip] = useState<{ text: string; kbd?: string | undefined; x: number; y: number; below: boolean } | null>(null);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const find = (n: EventTarget | null) => {
      const full = (n as HTMLElement | null)?.closest?.<HTMLElement>("[data-full]");
      if (full && full.closest(".tm") && isTruncated(full)) return full;
      const el = (n as HTMLElement | null)?.closest?.<HTMLElement>("[data-tip], button[aria-label]");
      if (!el || !el.closest(".tm")) return null;
      if (!el.dataset["tip"] && (el.textContent ?? "").trim()) return null;
      return el;
    };
    const show = (el: HTMLElement, delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const r = el.getBoundingClientRect(); const below = r.bottom + 34 < window.innerHeight;
        const text = (el.dataset["full"] && isTruncated(el) ? el.dataset["full"] : undefined) ?? el.dataset["tip"] ?? el.getAttribute("aria-label") ?? "";
        const reason = el.hasAttribute("disabled") && el.dataset["reason"] ? `. ${el.dataset["reason"]}` : "";
        setTip({ text: text + reason, kbd: el.dataset["kbd"], x: Math.min(Math.max(r.left + r.width / 2, 80), window.innerWidth - 80), y: below ? r.bottom + 6 : r.top - 6, below });
      }, delay);
    };
    const over = (e: PointerEvent) => { if (e.pointerType === "touch") return; const el = find(e.target); if (el) show(el, 350); else { clearTimeout(timer); setTip(null); } };
    const focus = (e: FocusEvent) => { const el = find(e.target); if (el && (e.target as HTMLElement).matches(":focus-visible")) show(el, 0); else setTip(null); };
    const hide = () => { clearTimeout(timer); setTip(null); };
    document.addEventListener("pointerover", over); document.addEventListener("focusin", focus); document.addEventListener("focusout", hide); document.addEventListener("pointerdown", hide); window.addEventListener("scroll", hide, true);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("focusin", focus); document.removeEventListener("focusout", hide); document.removeEventListener("pointerdown", hide); window.removeEventListener("scroll", hide, true); };
  }, []);
  if (!tip) return null;
  return createPortal(<div className="tm-tooltip" role="tooltip" style={{ left: tip.x, top: tip.y, transform: `translate(-50%, ${tip.below ? "0" : "-100%"})` }}>{tip.text}{tip.kbd && <kbd>{tip.kbd}</kbd>}</div>, document.body);
}

/** Back-compat wrapper: every modal goes through Dialog. */
export function Popover({ title, onClose, children, label }: { title: ReactNode; onClose: () => void; children: ReactNode; label?: string }) {
  return <Dialog title={title} onClose={onClose} label={label} size="sm">{children}</Dialog>;
}

/* ---------- Sidebar: Host → Project → Tab ---------- */
/** Avatars fetched once per session; a failed URL stays failed so it never shows a broken image. */
const avatarState = new Map<string, "ok" | "failed">();
/** GitHub owner of a remote such as github.com/KKloudTarus/tauminus; other forges return undefined. */
export const githubOwner = (remote?: string) => remote?.match(/^(?:https?:\/\/)?(?:git@)?github\.com[/:]([A-Za-z0-9-]+)\//)?.[1];
/** A host's operating system mark; This computer follows the prototype platform. Unknown systems keep the generic icon. */
export function HostIcon({ h }: { h: Host }) {
  const t = useTau();
  const mark = h.kind === "local" ? osMark(t.platform === "mac" ? "macOS" : h.os) : osMark(h.os);
  if (!mark) return h.kind === "local" ? <Laptop /> : <Server />;
  return <span className="td-host-mark" role="img" aria-label={mark.label} data-tip={h.os}><BrandMark mark={mark} /></span>;
}
function ProjectAvatar({ projectId }: { projectId: string }) {
  const t = useTau(); const p = t.projects.find((x) => x.id === projectId);
  const owner = githubOwner(p?.remote); const on = prefValue<boolean>(t.prefs, "appearance.avatars");
  const url = owner ? `https://github.com/${owner}.png?size=64` : "";
  const [, bump] = useState(0);
  const forge = forgeMark(p?.remote);
  if (!on || !owner || avatarState.get(url) === "failed") return forge ? <BrandMark mark={forge} className="td-project-mark" /> : <Folder />;
  const loaded = avatarState.get(url) === "ok";
  return <span className={cx("td-avatar-wrap", loaded && "loaded")}><Folder aria-hidden /><img className="td-avatar" src={url} alt="" width={16} height={16} onLoad={() => { avatarState.set(url, "ok"); bump((n) => n + 1); }} onError={() => { avatarState.set(url, "failed"); bump((n) => n + 1); }} /></span>;
}
/** Project → tabs rows. Shared by the tree and the rail flyout so both look the same. */
export function ProjectRows({ projectId, onPick, forceOpen, onOpenView }: { projectId: string; onPick?: () => void; forceOpen?: boolean; onOpenView?: (v: "Files" | "Changes") => void }) {
  const t = useTau(); const p = t.projects.find((x) => x.id === projectId)!;
  const ts = stripOrder(t.tabs[p.id] ?? []); const sel = t.project.id === p.id; const sfx = docSuffixes(ts);
  const k = nodeKey("p", p.id); const open = forceOpen || t.isOpen(k);
  const pm = useRowMenu(); const tm = useRowMenu(); const [tabMenu, setTabMenu] = useState<string | null>(null);
  const r = useReorder("project", p.id, p.hostId, t.projects.filter((x) => x.hostId === p.hostId).map((x) => x.id), t.moveProject, !!forceOpen);
  // The body selects the project and never changes open state; only the arrow does.
  return (
    <div className={cx("td-project-card", sel && "selected", open && "open")} role="treeitem" aria-expanded={open} aria-selected={sel}>
      <div className={cx("td-project-row", r.dropClass)} onContextMenu={pm.rowProps.onContextMenu} {...r.props} {...r.target}>
        <button className="td-project" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onKeyDown={(e) => { pm.rowProps.onKeyDown(e); r.keys(e); }} onClick={() => { t.openProject(p.id); onPick?.(); }} aria-current={sel ? "true" : undefined}>
          <ProjectAvatar projectId={p.id} /><span className="td-project-title td-trunc" data-full={`${p.name} in ${p.path}`}>{p.name}</span>
        </button>
        {!open && <ProjectMarks projectId={p.id} />}
        {!forceOpen && <button className={cx("td-card-chev", open && "open")} aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} tabs in ${p.name}`} onClick={() => t.toggleNode(k)}><ChevronRight /></button>}
        <span className="td-region-menu td-card-menu">
          <button aria-label={`More actions for ${p.name}`} aria-haspopup="menu" aria-expanded={!!pm.at} onClick={(e) => (pm.at ? pm.close(false) : pm.openAt(e.currentTarget))}><MoreHorizontal /></button>
        </span>
      </div>
      {pm.at && <RowMenu x={pm.at.x} y={pm.at.y} label={`${p.name} actions`} items={projectMenuItems(t, p, onOpenView)} onClose={pm.close} />}
      {tm.at && tabMenu && (() => { const tab = ts.find((x) => x.id === tabMenu); return tab ? <TabMenu tab={tab} x={tm.at.x} y={tm.at.y} onClose={(r) => { setTabMenu(null); tm.close(r); }} /> : null; })()}
      {open && <div className="td-tree-tabs" role="group">
        {ts.map((x) => {
          const active = sel && t.tab?.id === x.id;
          return (
            <div key={x.id} className="td-tree-tab-row">
              <button data-tab-id={x.id} className={cx("td-tree-tab", active && "active")} aria-current={active ? "page" : undefined} onClick={() => { t.openProject(p.id, x.id); onPick?.(); }}
                onContextMenu={(e) => { setTabMenu(x.id); tm.rowProps.onContextMenu(e); }} onKeyDown={(e) => { if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) setTabMenu(x.id); tm.rowProps.onKeyDown(e); }}>
                <TabIcon tab={x} /><TabName tab={x} suffix={sfx[x.id]} /><ShareMark tab={x} /><TabOrigin tab={x} />
              </button>
            </div>
          );
        })}
        {t.placements.filter((d) => !d.attached && d.place.kind === "project" && d.place.projectId === p.id).map((d) => (
          <div key={d.key} className="td-tree-tab td-proposed">
            <RuntimeIcon kind={d.session.runtime} /><span className="td-trunc" data-full={`${d.session.runtime} session ${d.session.name}, ${plural(d.session.windows.length, "window")}, matches ${p.path}`}>{d.session.name}</span>
            <small className="td-muted">{d.session.windows.length}w</small>
            <button className="td-host-action" aria-label={`Attach ${d.session.runtime} session ${d.session.name} to ${p.name}`} onClick={() => { t.attachDiscovered(d.key, p.id); onPick?.(); }}>Attach</button>
          </div>
        ))}
        {!ts.length && <button className="td-tree-tab td-muted" onClick={() => { t.openProject(p.id); t.newShellTab(undefined, p.id); onPick?.(); }}><Plus /><span>New terminal</span></button>}
      </div>}
    </div>
  );
}

export function HostStatus({ h }: { h: ReturnType<typeof useTau>["host"] }) {
  const t = useTau();
  if (h.kind === "local") return null;
  const ax = hostAxes(h, t.inventory[h.id]?.runtimes, t.inventory[h.id]?.error);
  const tip = `${ax.connDetail}. ${ax.runtime}. ${ax.freshness}.`;
  if (h.status === "attention") return <button className="td-host-action amber" data-tip={tip} aria-label={`${h.name}: ${ax.connDetail}`} onClick={(e) => { e.stopPropagation(); t.toast(`${h.name}: ${h.reason ?? "action required"}`); }}><ShieldAlert />Needs attention</button>;
  if (h.status === "disabled") return <span className="td-muted td-small" data-tip={tip}>Disabled</span>;
  if (h.status === "offline") return <button className="td-host-action" data-tip={tip} onClick={(e) => { e.stopPropagation(); t.reconnect(h.id); }} aria-label={`Reconnect ${h.name}. ${ax.connDetail}. ${offlineText(h)}`}><WifiOff />Reconnect</button>;
  return <span className={cx("td-dot", h.status !== "connected" && "amber")} role="img" aria-label={ax.connDetail} data-tip={tip} />;
}

/** Draggable boundary between Hosts and Agents. Same look and keys as the workspace separators. */
function RegionDivider() {
  const t = useTau(); const ref = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    const col = ref.current?.closest(".td-side-col") as HTMLElement | null; if (!col) return;
    e.preventDefault(); (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const r = col.getBoundingClientRect(); const bottom = col.querySelector(".td-sidebar-bottom")?.getBoundingClientRect().top ?? r.bottom;
    const top = col.querySelector(".td-region")?.getBoundingClientRect().top ?? r.top;
    const move = (ev: PointerEvent) => t.setRegionPct(((bottom - ev.clientY) / (bottom - top)) * 100);
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up);
  };
  const key = (e: React.KeyboardEvent) => {
    const m: Record<string, number> = { ArrowUp: t.regionPct + 5, ArrowDown: t.regionPct - 5, Home: 75, End: 20 };
    if (e.key in m) { e.preventDefault(); t.setRegionPct(m[e.key]!); }
  };
  return <div ref={ref} className="td-region-sep" role="separator" aria-orientation="horizontal" aria-label="Resize Hosts and Agents" aria-valuenow={t.regionPct} aria-valuemin={20} aria-valuemax={75} tabIndex={0} onPointerDown={drag} onKeyDown={key} />;
}

export function RuntimeIcon({ kind }: { kind: "tmux" | "herdr" }) { return kind === "herdr" ? <Boxes className="td-rt-ico" aria-hidden /> : <Layers className="td-rt-ico" aria-hidden />; }
/** Project card markers: Herdr origin and tmux tabs. Monochrome icons with tooltips, aligned before the arrow. */
function ProjectMarks({ projectId }: { projectId: string }) {
  const t = useTau(); const p = t.projects.find((x) => x.id === projectId)!; const hn = t.hosts.find((h) => h.id === p.hostId)?.name ?? "";
  const m = projectMarkers(p, t.tabs[p.id] ?? [], hn, t.goneSpaces.some((g) => g.projectId === p.id));
  if (!m.herdr && !m.tmux) return null;
  return <span className="td-card-marks">{m.herdr && <span className="td-src" role="img" aria-label={m.herdr} data-tip={m.herdr}><RuntimeIcon kind="herdr" /></span>}{m.tmux && <span className="td-src" role="img" aria-label={m.tmux} data-tip={m.tmux}><RuntimeIcon kind="tmux" /></span>}</span>;
}

/** Split a discovery error into a short title and the cause after the last ": ". */
export function discoveryError(error: string, runtime?: string): { title: string; detail: string } {
  const cut = error.lastIndexOf(": ");
  const cause = (cut >= 0 ? error.slice(cut + 2) : error).trim();
  return { title: "Can't list sessions", detail: cause ? `${cause[0]!.toUpperCase()}${cause.slice(1)}${runtime ? ` (${runtime})` : ""}` : "" };
}

/** Discovery state under a host: scan progress and read errors with Retry. */
function HostDiscovery({ hostId }: { hostId: string }) {
  const t = useTau(); const inv = t.inventory[hostId];
  return (<>
    {t.scanning[hostId] && <div className="td-tree-note" role="status"><ScanSearch />Scanning sessions…</div>}
    {!t.scanning[hostId] && inv?.error && (() => {
      const { title, detail } = discoveryError(inv.error, inv.runtimes[0]?.name);
      return (<div className="td-tree-note td-err-row" role="alert" data-full={detail ? `${title}. ${detail}` : title}>
        <WarnIcon className="td-err-icon" aria-hidden /><span className="td-err-msg">{title}</span>
        <button className="td-err-retry" onClick={() => t.rescan(hostId)}>Retry</button>
      </div>);
    })()}
  </>);
}

function HostRowMenu({ hostId }: { hostId: string }) {
  const t = useTau(); const h = t.hosts.find((x) => x.id === hostId)!; const m = useRowMenu();
  return (
    <span className="td-region-menu td-host-menu">
      <button aria-label={`Add project on ${h.name}`} data-tip={`Add project on ${h.name}`} onClick={(e) => { e.stopPropagation(); t.setOverlay({ kind: "project", mode: "add", hostId }); }}><Plus /></button>
      <button aria-label={`More actions for ${h.name}`} aria-haspopup="menu" aria-expanded={!!m.at} onClick={(e) => { e.stopPropagation(); if (m.at) m.close(false); else m.openAt(e.currentTarget); }}><MoreHorizontal /></button>
      {m.at && <RowMenu x={m.at.x} y={m.at.y} label={`${h.name} actions`} items={hostMenuItems(t, h)} onClose={m.close} />}
    </span>
  );
}

/** Host row: right-click or the keyboard menu key opens the same menu as its "…" button. */
function HostRow({ h, open, onToggle }: { h: Host; open: boolean; onToggle: () => void }) {
  const t = useTau(); const m = useRowMenu(); const local = h.kind === "local";
  const ids = t.hosts.filter((x) => x.kind !== "local").map((x) => x.id);
  const r = useReorder("host", h.id, h.id, ids, t.moveHost, local);
  return (
    <div className={cx("td-host-row", r.dropClass)} onContextMenu={m.rowProps.onContextMenu} {...r.props} {...r.target}>
      <button className="td-host-toggle" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} projects on ${h.name}`} aria-keyshortcuts={local ? undefined : "Alt+ArrowUp Alt+ArrowDown"} data-full={local ? h.name : `${h.name} at ${h.user}@${h.addr}`} onClick={onToggle} onKeyDown={(e) => { m.rowProps.onKeyDown(e); r.keys(e); }}>
        <HostIcon h={h} /><span className="td-host-name td-trunc">{h.name}</span>{(() => { const tg = hostTag(h); return tg && <span className={cx("td-env-tag", `tag-${tg.color}`)} data-tip={h.env === "production" ? "Production host: the prod guard checks commands and agent tool calls" : "Host tag"}>{tg.label}</span>; })()}
      </button>
      <HostStatus h={h} />
      <HostRowMenu hostId={h.id} />
      {m.at && <RowMenu x={m.at.x} y={m.at.y} label={`${h.name} actions`} items={hostMenuItems(t, h)} onClose={m.close} />}
    </div>
  );
}

function HostsMenu() {
  const t = useTau(); const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return; menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (!menu.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }, [open]);
  const pick = (fn: () => void) => { setOpen(false); fn(); btn.current?.focus(); };
  return (
    <span className="td-region-menu">
      <button ref={btn} aria-label="More host actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}><MoreHorizontal /></button>
      {open && <div ref={menu} className="td-menu td-side-menu down anim-in" role="menu" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } }}>
        <button role="menuitem" className="td-launch-item" onClick={() => pick(t.expandAll)}><ChevronsUpDown /><span>Expand all</span></button>
        <button role="menuitem" className="td-launch-item" disabled={!t.tab} data-reason="No open tab in this project" onClick={() => pick(t.revealActive)}><LocateFixed /><span>Reveal active tab</span><small className="td-trunc">{t.tab?.name}</small></button>
      </div>}
    </span>
  );
}

/* ---------- Drag to reorder: hosts among hosts (This computer stays first), projects within their host ---------- */
type Drag = { kind: "host" | "project"; id: string; hostId: string } | null;
let dragging: Drag = null;
type DropAt = { id: string; after: boolean } | null;
/** Drag and keyboard handlers for one row. Alt+Up and Alt+Down move the row without a mouse. */
export function useReorder(kind: "host" | "project", id: string, hostId: string, siblings: string[], move: (id: string, target: string, after: boolean) => void, locked = false) {
  const [drop, setDrop] = useState<DropAt>(null);
  const accepts = () => !!dragging && dragging.kind === kind && dragging.id !== id && (kind === "host" || dragging.hostId === hostId);
  const props = locked ? {} : {
    draggable: true,
    onDragStart: (e: React.DragEvent) => { dragging = { kind, id, hostId }; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); e.stopPropagation(); },
    onDragEnd: () => { dragging = null; setDrop(null); },
  };
  const target = {
    onDragOver: (e: React.DragEvent) => { if (!accepts()) return; e.preventDefault(); e.stopPropagation(); const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const after = locked || e.clientY > r.top + r.height / 2; if (drop?.after !== after) setDrop({ id, after }); },
    onDragLeave: () => setDrop(null),
    onDrop: (e: React.DragEvent) => { if (!accepts()) return; e.preventDefault(); e.stopPropagation(); move(dragging!.id, id, drop?.after ?? false); dragging = null; setDrop(null); },
  };
  const keys = (e: React.KeyboardEvent) => {
    if (locked || !e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    const i = siblings.indexOf(id); const j = e.key === "ArrowUp" ? i - 1 : i + 1; const other = siblings[j];
    if (other === undefined) return; e.preventDefault(); move(id, other, e.key === "ArrowDown");
    requestAnimationFrame(() => (e.target as HTMLElement).focus());
  };
  return { props, target, keys, dropClass: drop ? (drop.after ? "drop-after" : "drop-before") : undefined };
}

export function Sidebar({ onPick }: { onPick?: () => void }) {
  const t = useTau();
  const tree = useRef<HTMLDivElement>(null);
  // When the host list itself changes (e.g. a demo scenario), start at the top instead of a stale offset.
  useEffect(() => { tree.current?.scrollTo?.({ top: 0 }); }, [t.hosts.length]);
  const groups = t.hosts;
  const regionOpen = t.isOpen("r:hosts");
  const showAgents = prefValue<boolean>(t.prefs, "workspace.agentsRegion");
  useEffect(() => {
    if (!t.reveal) return;
    const id = requestAnimationFrame(() => tree.current?.querySelector(`[data-tab-id="${t.reveal!.tabId}"]`)?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(id);
  }, [t.reveal]);
  return (<div className="td-side-col">
    <section className={cx("td-region", regionOpen && "open")} aria-label="Hosts">
      <div className="td-region-head">
        <button className="td-region-toggle" aria-expanded={regionOpen} onClick={() => t.toggleNode("r:hosts")}><ChevronRight className={cx("td-region-chev", regionOpen && "open")} />Hosts<span className="td-count">{groups.length}</span></button>
        <button aria-label="Collapse all hosts and projects" onClick={t.collapseAll}><ChevronsDownUp /></button>
        <HostsMenu />
      </div>
      {regionOpen && <div className="td-nav-tree" role="tree" aria-label="Hosts and projects" ref={tree}>
        {groups.map((h) => {
          const ps = t.projects.filter((p) => p.hostId === h.id);
          const k = nodeKey("h", h.id); const open = t.isOpen(k);
          return (
            <div key={h.id} className={cx("td-host", h.kind === "local" && "local", t.host.id === h.id && "current")} role="treeitem" aria-expanded={open}>
              <HostRow h={h} open={open} onToggle={() => t.toggleNode(k)} />
              {open && <div className="td-tree-children" role="group">
                {ps.map((p) => <ProjectRows key={p.id} projectId={p.id} {...(onPick ? { onPick } : {})} />)}
                {!ps.length && <button className="td-tree-add" onClick={() => t.setOverlay({ kind: "project", mode: "add", hostId: h.id })}><FolderPlus /><span>Add project</span></button>}
                <HostDiscovery hostId={h.id} />
              </div>}
            </div>
          );
        })}
      </div>}
    </section>
    {showAgents && regionOpen && t.isOpen("r:agents") && <RegionDivider />}
    {showAgents && 
    <section className={cx("td-region td-region-agents", t.isOpen("r:agents") && "open")} aria-label="Agents" style={regionOpen && t.isOpen("r:agents") ? { flex: `0 0 ${t.regionPct}%`, height: "auto" } : undefined}>
      <div className="td-region-head">
        <button className="td-region-toggle" aria-expanded={t.isOpen("r:agents")} onClick={() => t.toggleNode("r:agents")}><ChevronRight className={cx("td-region-chev", t.isOpen("r:agents") && "open")} />Agents<span className="td-count">{t.sessions.length}</span>{t.needsInput > 0 && <NeedsInput count={t.needsInput} />}</button>
      </div>
      {t.isOpen("r:agents") && <div className="td-region-scroll">{<AgentsList {...(onPick ? { onPick } : {})} />}</div>}
    </section>}
    <div className="td-sidebar-bottom">
      <button onClick={() => { t.setTools("Hosts"); onPick?.(); }}><Wrench /> Host tools</button>
      <button data-kbd={shortcutLabel("settings", t.platform)} onClick={() => { t.openSettings(); onPick?.(); }}><Settings2 /><span className="td-trunc">Settings</span></button>
      <button onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /> Add host</button>
      <SidebarMore />
    </div>
  </div>);
}

/** Collapsed sidebar: icon rail. The host list scrolls; the bottom group is pinned. */
export function Rail() {
  const t = useTau();
  const [fly, setFly] = useState<{ hostId: string; top: number } | null>(null);
  const [agentsFly, setAgentsFly] = useState<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const hs = t.hosts.filter((h) => t.projects.some((p) => p.hostId === h.id));
  const total = t.needsInput;
  const openFly = (e: React.MouseEvent<HTMLButtonElement>, id: string) => {
    setAgentsFly(null);
    if (fly?.hostId === id) { setFly(null); return; }
    opener.current = e.currentTarget; const r = e.currentTarget.getBoundingClientRect(); const base = e.currentTarget.closest(".td-body")!.getBoundingClientRect();
    setFly({ hostId: id, top: r.top - base.top });
  };
  return (<>
    <div className={cx("td-rail", !prefValue<boolean>(t.prefs, "workspace.railLabels") && "no-labels")} role="navigation" aria-label="Hosts (collapsed)">
      <div className="td-rail-hosts">
        {hs.map((h) => {
          const on = t.host.id === h.id;
          const label = `${h.name}, ${h.kind === "local" ? "local" : `${h.user}@${h.addr}`}, ${h.status}`;
          return (
            <button key={h.id} className={cx("td-rail-host", on && "active", fly?.hostId === h.id && "open")} aria-label={label} aria-current={on ? "true" : undefined} aria-haspopup="dialog" aria-expanded={fly?.hostId === h.id} onClick={(e) => openFly(e, h.id)}>
              <span className="td-rail-ico"><HostIcon h={h} />{h.kind !== "local" && <span className={cx("td-rail-dot", h.status)} aria-hidden />}</span>
              <span className="td-rail-name" aria-hidden>{h.name}</span>
            </button>
          );
        })}
      </div>
      <div className="td-rail-sep" />
      <button className={cx("td-rail-host", agentsFly !== null && "open")} aria-label={`Agents, ${total} need input`} aria-haspopup="dialog" aria-expanded={agentsFly !== null} onClick={(e) => {
        setFly(null); if (agentsFly !== null) { setAgentsFly(null); return; }
        opener.current = e.currentTarget; const base = e.currentTarget.closest(".td-body")!.getBoundingClientRect(); setAgentsFly(e.currentTarget.getBoundingClientRect().top - base.top);
      }}><span className="td-rail-ico"><Bot /></span><span className="td-rail-name" aria-hidden>Agents</span>{total > 0 && <span className="td-rail-badge" aria-hidden>{total}</span>}</button>
      <div className="td-rail-bottom">
        <button aria-label="Host tools" onClick={() => t.setTools("Hosts")}><Wrench /></button>
        <button aria-label="Settings" data-kbd={shortcutLabel("settings", t.platform)} onClick={() => t.openSettings()}><Settings2 /></button>
        <button aria-label="Add host" onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /></button>
      </div>
    </div>
    {agentsFly !== null && <AgentsFlyout top={agentsFly} opener={opener} onClose={(refocus) => { setAgentsFly(null); if (refocus) opener.current?.focus(); }} />}
    {fly && <RailFlyout hostId={fly.hostId} top={fly.top} onClose={(refocus) => { setFly(null); if (refocus) opener.current?.focus(); }} opener={opener} />}
  </>);
}

function RailFlyout({ hostId, top, onClose, opener }: { hostId: string; top: number; onClose: (refocus: boolean) => void; opener: React.RefObject<HTMLElement | null> }) {
  const t = useTau(); const h = t.hosts.find((x) => x.id === hostId)!; const ref = useRef<HTMLDivElement>(null);
  const [y, setY] = useState(top);
  useLayoutEffect(() => {
    const el = ref.current; const par = el?.offsetParent as HTMLElement | null; if (!el || !par) return;
    setY(Math.max(8, Math.min(top, par.clientHeight - el.offsetHeight - 8)));
    el.querySelector<HTMLElement>(".td-project, .td-tree-tab")?.focus();
  }, [top]);
  useEffect(() => {
    const down = (e: PointerEvent) => { const n = e.target as Node; if (ref.current?.contains(n) || opener.current?.contains(n)) return; onClose(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="td-flyout anim-in" role="dialog" aria-label={`${h.name} projects and tabs`} style={{ top: y }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(true); } }}>
      <div className="td-flyout-head">
        <HostIcon h={h} /><strong className="td-trunc" data-full={h.name}>{h.name}</strong>
<HostStatus h={h} />
        <button aria-label="Pin sidebar open" onClick={() => { onClose(false); t.setNavOpen(true); }}><Pin /></button>
      </div>
      <div className="td-flyout-body">{t.projects.filter((p) => p.hostId === h.id).map((p) => <ProjectRows key={p.id} projectId={p.id} forceOpen onPick={() => onClose(false)} />)}</div>
    </div>
  );
}

function AgentsFlyout({ top, onClose, opener }: { top: number; onClose: (refocus: boolean) => void; opener: React.RefObject<HTMLElement | null> }) {
  const t = useTau(); const ref = useRef<HTMLDivElement>(null); const [y, setY] = useState(top);
  useLayoutEffect(() => {
    const el = ref.current; const par = el?.offsetParent as HTMLElement | null; if (!el || !par) return;
    setY(Math.max(8, Math.min(top - 120, par.clientHeight - el.offsetHeight - 8)));
    el.querySelector<HTMLElement>(".td-agent-row")?.focus();
  }, [top]);
  useEffect(() => {
    const down = (e: PointerEvent) => { const n = e.target as Node; if (ref.current?.contains(n) || opener.current?.contains(n)) return; onClose(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={ref} className="td-flyout td-flyout-agents anim-in" role="dialog" aria-label="Agent sessions on all hosts" style={{ top: y }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(true); } }}>
      <div className="td-flyout-head"><Bot /><strong>Agents</strong>{t.needsInput > 0 && <NeedsInput count={t.needsInput} />}
        <button aria-label="Pin sidebar open" onClick={() => { onClose(false); t.setNavOpen(true); t.toggleNode("r:agents", true); }}><Pin /></button></div>
      <div className="td-flyout-body"><AgentsList onPick={() => onClose(false)} /></div>
    </div>
  );
}

/** Status of the agent in a tab, in the shared vocabulary. Shell tabs show nothing. */
export function TabStatus({ tab }: { tab: Tab }) {
  const t = useTau();
  if (tab.panes.some((p) => p.question)) return <NeedsInput />;
  const a = tab.panes.find((p) => p.kind === "agent"); if (!a) return null;
  const p = t.projects.find((x) => x.id === tab.projectId); const st = p ? paneSession(a, tab, p).status : "unknown";
  return <StatusMark status={st} iconOnly stale={!!p && t.hosts.find((h) => h.id === p.hostId)?.status !== "connected"} />;
}

export function TabIcon({ tab }: { tab: Tab }) {
  if (tab.type === "file") return <FileIcon name={tab.name} />;
  if (tab.type === "diff") return <FileDiff />;
  if (tab.type === "preview") return <Globe />;
  if (tab.type === "settings") return <Settings2 />;
  const a = tab.panes.find((p) => p.kind === "agent");
  if (a?.agent) return <AgentIcon agent={a.agent} />;
  if (tab.type === "agent") return <Bot />;
  return <SquareTerminal />;
}

/** A tab's name. File and diff tabs show the file name, a muted folder suffix when two names collide, and italics while a preview tab. */
export function TabName({ tab, suffix }: { tab: Tab; suffix?: string | undefined }) {
  const doc = isDocTab(tab);
  return <><span className={cx("td-trunc", tab.transient && "td-tab-transient")} {...(doc ? {} : { "data-full": tab.name })}>{tab.name}</span>{suffix ? <span className="td-tab-suffix">{suffix}</span> : null}</>;
}

/** Where a tab's session lives (tmux or Herdr), shown after the name so the tab keeps its own icon. */
export function TabOrigin({ tab }: { tab: Tab }) {
  const t = useTau();
  const o = tabOrigin(tab);
  if (o === "plain") return null;
  const tip = originTip(tab, t.projects.find((x) => x.id === tab.projectId)?.herdrSpace) ?? o;
  return <span className="td-tab-origin" role="img" aria-label={tip} data-tip={tip}><RuntimeIcon kind={o} /></span>;
}

/* ---------- New tab launcher: an anchored menu, not a palette ---------- */
export function LaunchContent({ onDone }: { onDone?: () => void }) {
  const t = useTau(); const h = t.host;
  const done = () => onDone?.();
  const down = h.status !== "connected";
  const missing = AGENTS.filter((a) => !h.agents.includes(a));
  const [showMissing, setShowMissing] = useState(false);
  const configs = t.configs.filter((c) => c.projectId === t.project.id);
  const menuKeys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])'));
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length]?.focus(); }
    else if (e.key === "Home") { e.preventDefault(); items[0]?.focus(); }
    else if (e.key === "End") { e.preventDefault(); items[items.length - 1]?.focus(); }
  };
  return (
    <div className="td-menu-body" role="menu" aria-label={`New tab on ${h.name}`} onKeyDown={menuKeys}>
      <div className="td-launch-context"><strong>{h.name}</strong><span>{t.project.path}</span></div>
      <div className="td-launch-label" role="presentation">Terminal</div>
      {h.shells.map((s) => (
        <button key={s} role="menuitem" className="td-launch-item" disabled={down} data-reason={`${h.name} is ${h.status}`} onClick={() => { t.newShellTab(s); done(); }}><TerminalIcon /><span>{shellLabel(s)}</span>{t.shells[h.id] === s && <small>default</small>}</button>
      ))}
      <div className="td-launch-label" role="presentation">Coding agents</div>
      {AGENTS.filter((a) => h.agents.includes(a)).map((a) => (
        <button key={a} role="menuitem" className="td-launch-item" disabled={down} data-reason={`${h.name} is ${h.status}`} onClick={() => { if (t.newAgentTab(a)) done(); }}><AgentIcon agent={a} /><span>{a}</span><small className="td-mono">{AGENT_CMD[a]}</small></button>
      ))}
      {missing.length > 0 && <button role="menuitem" className="td-launch-item td-launch-more" aria-expanded={showMissing} onClick={() => setShowMissing((v) => !v)}><ChevronRight className={showMissing ? "rot" : undefined} /><span>{plural(missing.length, "more agent")} not installed on {h.name}</span></button>}
      {showMissing && missing.map((a) => <div key={a} className="td-launch-item is-missing"><AgentIcon agent={a} /><span>{a}</span><small>Not installed</small><button role="menuitem" className="td-link" onClick={() => { t.openRouteTab("settings"); done(); }} aria-label={`Setup instructions for ${a} on ${h.name}`}>Setup</button></div>)}
      {configs.length > 0 && <>
        <div className="td-launch-label" role="presentation">Saved configs</div>
        {configs.map((c) => { const why = configReason(c, h); return (
          <button key={c.id} role="menuitem" className="td-launch-item" disabled={!!why} data-reason={why} onClick={() => { if (t.openConfig(c.id)) done(); }}><LayoutTemplate /><span className="td-trunc" data-full={c.name}>{c.name}</span><small>{why ?? plural(c.panes.length, "pane")}</small></button>
        ); })}
      </>}
      <div className="td-launch-label" role="presentation">Preview &amp; settings</div>
      <button role="menuitem" className="td-launch-item" onClick={() => { t.openRouteTab("preview"); done(); }}><Globe /><span>Web preview</span><small>{t.project.name}</small></button>
      <button role="menuitem" className="td-launch-item" onClick={() => { done(); t.openSettings("terminal", h.id); }}><Settings2 /><span>Host settings</span><small>{h.name}</small></button>
    </div>
  );
}

/* ---------- Terminal pane ---------- */
/** A few commands each mock host has run before, so suggestions show from the first keystroke. */
const SEED_HISTORY: Record<string, string[]> = {
  local: ["git status", "pnpm dev", "code .", "Get-ChildItem"],
  "dev-box": ["git status", "git checkout -b fix/auth-refresh", "pnpm test -- src/auth", "pnpm test", "docker compose up -d postgres", "git push -u origin fix/auth-refresh"],
  "gpu-lab": ["nvidia-smi", "python train.py --config configs/distill.yaml", "tail -f logs/train.log", "tmux attach -t train"],
  "prod-web": ["systemctl status storefront", "journalctl -u storefront -n 200", "df -h"],
};

export function PaneBody({ pane, mobile }: { pane: Pane; mobile?: boolean }) {
  const t = useTau();
  const [val, setVal] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const found = t.findPane(pane.id);
  const p = found ? t.projects.find((x) => x.id === found.tab.projectId)! : t.project;
  const h = t.hosts.find((x) => x.id === p.hostId)!;
  // Shell history per host, saved on this device; agent prompts keep their own short list.
  const [hist, setHist] = useState<string[]>(() => (pane.kind === "shell" ? loadHistory(h.id, SEED_HISTORY[h.id] ?? []) : []));
  const [at, setAt] = useState<number | null>(null); const [prefix, setPrefix] = useState("");
  const hl = useRef<HTMLPreElement>(null);
  const ghost = pane.kind === "shell" && at === null && !val.includes("\n") ? suggestion(val, hist) : "";
  const down = h.status !== "connected";
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [pane.lines.length, pane.question]);
  const draft = t.drafts[pane.id];
  useEffect(() => { if (draft !== undefined) { setVal(draft); t.setDrafts((d) => { const { [pane.id]: _x, ...r } = d; return r; }); } }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    if (pane.kind === "agent") { t.sendToAgent(pane.id, val); setVal(""); return; }
    const r = t.runCommand(pane.id, val);
    if (r === "ok") { if (val.trim()) setHist((x) => { const n = remember(x, val); saveHistory(h.id, n); return n; }); setVal(""); setAt(null); }
  };
  const renderLine = (l: Line, i: number) => {
        if (l.k === "rule") return <div key={i} className="td-rule" />;
        if (l.k === "title") return <div key={i} className="td-cli-title">{l.t}</div>;
        if (l.k === "user") return <span key={i} className="td-line td-cli-user">{l.t}</span>;
        if (l.k === "out" && l.t.includes("\n")) return <span key={i} className="td-line" style={{ whiteSpace: "pre-wrap" }}>{l.t}</span>;
        if (l.k === "ok") return <span key={i} className="td-line"><span className="td-green">{l.t.slice(0, 1)}</span>{l.t.slice(1)}</span>;
        return <span key={i} className={cx("td-line", l.k)}>{l.t}</span>;
  };
  return (<>
    {down && <div className="td-pane-cached" role="status"><LockKeyhole aria-hidden /><span>Cached{h.lastSeen ? ` at ${h.lastSeen}` : ""}. Input is locked until {h.name} reconnects and sends a fresh screen.</span></div>}
    <div className="td-terminal" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) return; (e.currentTarget.querySelector("textarea") as HTMLTextAreaElement | null)?.focus(); }}>
      {lineGroups(pane.lines).map((g, gi) => g.cmd === null
        ? <Fragment key={gi}>{g.lines.map((x) => renderLine(x.l, x.i))}</Fragment>
        : <CommandBlock key={gi} place={g.place} cmd={g.cmd} ms={g.ms} out={g.lines.map((x) => x.l.t).join("\n")}>{g.lines.map((x) => renderLine(x.l, x.i))}</CommandBlock>)}
      {pane.question && (<>
        <div className="td-cli-question">{pane.question.text}</div>
        {pane.question.options.map((o, i) => <button key={o} className="td-command-option" onClick={() => t.answer(pane.id, i)}>{i === 0 ? "❯ " : "  "}{i + 1}. {o}</button>)}
      </>)}
      {down ? null : !pane.question && mobile ? (
        pane.kind === "shell" ? <div className="td-mobile-prompt">{promptFor(h.id, p.path, pane.shell ?? "bash", h).split("\n").map((x, i) => <span key={i} className="td-line"><span className="td-green">{x}</span></span>)}</div> : null
      ) : !pane.question && (<>
        <div className={cx("td-ti-area", pane.kind === "agent" && "agent")}>
          {pane.kind === "shell" && <div className="td-ti-chips" aria-label="Session context">
            <span className="td-ti-chip"><TerminalIcon aria-hidden />{shellLabel(pane.shell ?? "bash")}</span>
            <span className="td-ti-chip" data-tip={p.path}><Folder aria-hidden />{promptPlace(splitPrompt(promptFor(h.id, p.path, pane.shell ?? "bash", h).split("\n").pop() ?? "")[0]) || p.path}</span>
            {p.branch && <span className="td-ti-chip"><GitBranch aria-hidden />{p.branch}</span>}
          </div>}
          <div className="td-terminal-input">
            {pane.kind === "agent" && <span className="td-prompt">❯ </span>}
            <span className="td-ti-wrap">
              <pre ref={hl} className="td-ti-hl" aria-hidden>{(pane.kind === "shell" ? highlightShell(val) : [{ t: val }]).map((x, k) => <span key={k} className={x.c ? `sh-${x.c}` : undefined}>{x.t}</span>)}{ghost && <span className="td-ghost-tail">{ghost}</span>}{"\n"}</pre>
              <textarea aria-label={`Input for ${pane.title} on ${h.name}`} aria-describedby={ghost ? `ghost-${pane.id}` : undefined} value={val} rows={inputRows(val)} wrap="off" placeholder={pane.kind === "shell" ? `Run a command on ${h.kind === "local" ? "This computer" : h.name}` : undefined}
                onScroll={(e) => { if (hl.current) { hl.current.scrollTop = e.currentTarget.scrollTop; hl.current.scrollLeft = e.currentTarget.scrollLeft; } }}
              onPaste={(e) => { const txt = e.clipboardData.getData("text/plain"); if (!txt.includes("\r")) return; e.preventDefault(); const el = e.currentTarget; const a = el.selectionStart, b = el.selectionEnd; const n = normalizePaste(txt); setVal(val.slice(0, a) + n + val.slice(b)); setAt(null); requestAnimationFrame(() => el.setSelectionRange(a + n.length, a + n.length)); }} spellCheck={false} autoComplete="off" onChange={(e) => { setVal(e.target.value); setAt(null); }}
              onKeyDown={(e) => {
                const el = e.currentTarget; const atEnd = el.selectionStart === val.length && el.selectionEnd === val.length;
                if (e.key === "Enter") { if (e.shiftKey || e.altKey || continues(val, el.selectionStart)) return; e.preventDefault(); submit(); return; }
                if (e.key === "c" && e.ctrlKey) { setVal(""); setAt(null); return; }
                if (ghost && atEnd && (e.key === "ArrowRight" || e.key === "End") && !e.ctrlKey) { e.preventDefault(); setVal(val + ghost); return; }
                if (ghost && atEnd && e.key === "ArrowRight" && e.ctrlKey) { e.preventDefault(); setVal(val + nextWord(ghost)); return; }
                if ((e.key === "ArrowUp" && onFirstLine(val, el.selectionStart)) || (e.key === "ArrowDown" && onLastLine(val, el.selectionEnd))) {
                  if (!hist.length) return; e.preventDefault();
                  const pre = at === null ? val : prefix; const r = browse(hist, pre, at ?? hist.length, e.key === "ArrowUp" ? -1 : 1);
                  if (!r) return; if (at === null) setPrefix(val); setAt(r.at === hist.length ? null : r.at); setVal(r.cmd);
                }
                if (e.key === "Escape" && at !== null) { e.preventDefault(); setVal(prefix); setAt(null); }
              }} />
              {ghost && <span id={`ghost-${pane.id}`} className="td-sr">Suggestion: {val + ghost}. Press Right arrow to accept.</span>}
            </span>
          </div>
          {val.includes("\n") && <div className="td-ti-hint">Enter runs all {lineCount(val)} lines. Shift+Enter adds a line.</div>}
        </div>
      </>)}
      <div ref={end} />
    </div>
  </>);
}

/** Split a history line into the prompt exactly as the shell printed it and the typed command. */
/** The folder and the command of a prompt line, for lines written by runCommand (`cmd` set) and for seeded lines (`prompt command`). */
function ranCommand(l: Line): { place: string; cmd: string } {
  const ls = l.t.split("\n"); const [pr, rest] = splitPrompt(ls.pop() ?? "");
  const place = ls.length ? ls[0]!.replace(/^\S+@\S+ \S+ /, "") : promptPlace(pr);
  return { place, cmd: l.cmd ?? rest.trim() };
}

/** Output lines grouped by the command that printed them. Lines before the first command, and bare prompts, stay outside any block. O(n). */
function lineGroups(lines: Line[]): { place: string; cmd: string | null; ms?: number | undefined; lines: { l: Line; i: number }[] }[] {
  const out: { place: string; cmd: string | null; ms?: number | undefined; lines: { l: Line; i: number }[] }[] = [];
  lines.forEach((l, i) => {
    if (l.k === "prompt") { const r = ranCommand(l); if (r.cmd.trim()) { out.push({ place: r.place, cmd: r.cmd, ms: l.ms, lines: [] }); return; } out.push({ place: "", cmd: null, lines: [] }); return; }
    const last = out[out.length - 1];
    if (last) last.lines.push({ l, i }); else out.push({ place: "", cmd: null, lines: [{ l, i }] });
  });
  return out;
}

/** One command and its output: a quiet header (folder, run time), the command in bold with shell colours, then the output.
 * A long command scrolls inside past 8 lines and long output past 16. Copy actions show on hover. */
function CommandBlock({ place, cmd, ms, out, children }: { place: string; cmd: string; ms?: number | undefined; out: string; children: ReactNode }) {
  const n = lineCount(cmd); const t = useTau();
  const copy = (text: string, what: string) => (navigator.clipboard?.writeText(text) ?? Promise.reject()).then(() => t.toast(`Copied ${what}`), () => t.toast("Copy blocked by the browser"));
  return (<section className="td-blk" aria-label={`Command in ${place || "shell"}${ms !== undefined ? `, ran in ${runTime(ms)}` : ""}`}>
    <div className="td-blk-head"><span>{place}{ms !== undefined && <span className="td-blk-time"> ({runTime(ms)})</span>}</span>
      <span className="td-blk-acts"><button aria-label="Copy command" data-tip="Copy command" onClick={() => copy(cmd, "command")}><Copy /></button>{out && <button aria-label="Copy output" data-tip="Copy output" onClick={() => copy(out, "output")}><CopyOut /></button>}</span></div>
    <div className={cx("td-blk-cmd", isLongCommand(cmd) && "long")} tabIndex={isLongCommand(cmd) ? 0 : undefined} aria-label={n > 1 ? `Command, ${n} lines` : undefined}>
      <pre>{highlightShell(cmd).map((x, k) => <span key={k} className={x.c ? `sh-${x.c}` : undefined}>{x.t}</span>)}</pre>
    </div>
    {out && <div className="td-blk-out" tabIndex={0} aria-label="Output">{children}</div>}
  </section>);
}
export function splitPrompt(line: string): [string, string] {
  const m = /^(PS [^>]*>|[A-Za-z]:\\[^>]*>|\S+@\S+:[^$#]*[$#]|[$#])(.*)$/.exec(line);
  return m ? [m[1]!, m[2]!] : ["", line];
}

const TONE_CLS = { accent: "td-accent", amber: "td-amber", green: "td-green", red: "td-red", muted: "td-muted" } as const;
export function paneStatus(p: Pane): { text: string; cls: string } {
  if (p.kind === "agent") { const st = p.question ? "needs-input" : p.agentStatus ?? "unknown"; return { text: STATUS[st].label, cls: TONE_CLS[STATUS[st].tone] }; }
  switch (p.status) {
    case "needs-input": return { text: "Needs input", cls: "td-amber" };
    case "working": return { text: "Working", cls: "td-muted" };
    case "done": return { text: "Done", cls: "td-green" };
    case "passed": return { text: "Passed", cls: "td-green" };
    case "failed": return { text: "Failed", cls: "td-red" };
    case "running": return { text: "Running", cls: "td-green" };
    default: return { text: "Connected", cls: "td-green" };
  }
}

export { TabMenu };

/** tmux sessions with more windows than fit as panes: pick the window shown in this tab. */
export function WindowSwitcher({ tab }: { tab: Tab }) {
  const t = useTau(); if (!tab.windows) return null;
  return (<div className="td-winbar" role="tablist" aria-label={`${tab.runtime?.kind ?? "tmux"} windows in ${tab.name}`}>
    <span className="td-muted td-small">{tab.windows.length} windows</span>
    {tab.windows.map((w) => <button key={w.index} role="tab" aria-selected={tab.activeWindow === w.index} className={cx(tab.activeWindow === w.index && "on")} onClick={() => t.switchWindow(tab.id, w.index)}><span className="td-mono">{w.index}</span> {w.name}</button>)}
  </div>);
}

/* ---------- Inspector content ---------- */
export function PortsList({ onPreview }: { onPreview: () => void }) {
  const t = useTau(); const ps = t.ports.filter((p) => p.projectId === t.project.id);
  return (<>
    <div className="td-inspector-title"><span>Project services</span><span>{plural(ps.length, "forward")}</span></div>
    {!ps.length && <div className="td-empty"><strong>No services declared</strong>Add a forward to reach a port on {t.host.name}.</div>}
    {ps.map((p) => (
      <div key={p.id} className="td-port">
        <div className="td-port-title">{p.icon === "globe" ? <Globe /> : <Database />} {p.name}</div>
        <div className="td-port-route">{p.remote}<br />→ {p.local}</div>
        <div className="td-port-actions">
          <span className={cx("td-small", p.on ? "td-green" : "td-muted")}>{p.on ? "Forwarding" : "Stopped"}</span>
          {p.on && p.preview ? <button style={{ marginLeft: "auto" }} onClick={onPreview}>Open <ArrowUpRight /></button> : null}
          <button style={p.on && p.preview ? undefined : { marginLeft: "auto" }} onClick={() => { t.togglePort(p.id); t.toast(`${p.name} ${p.on ? "stopped" : "forwarding"}`); }}>{p.on ? "Stop" : "Start"}</button>
        </div>
      </div>
    ))}
    <button className="td-review-button" onClick={() => t.setTools("Tunnels")}><Plus /> Add forward</button>
  </>);
}

export function InspectorBody({ kind, mobile }: { kind: InspectorTab; mobile?: boolean }) {
  const t = useTau();
  const preview = () => { t.openRouteTab("preview"); if (mobile) t.setMobileView("Preview"); };
  // The phone has no hover or double click, so a file opens as a kept tab and the Terminal view shows it.
  if (kind === "Files") return <FileTree onOpen={(f, keep) => { t.openFile(f, { keep: !!keep || !!mobile }); if (mobile) t.setMobileView("Terminal"); }} />;
  if (kind === "Changes") return <ChangesPanel onOpen={(f) => { t.openDiff(f); if (mobile) t.setMobileView("Terminal"); }} />;
  return <PortsList onPreview={preview} />;
}
export { DiffView, FileView };

/* ---------- Preview ---------- */
export function PreviewView() {
  const t = useTau(); const p = t.project;
  const port = t.ports.find((x) => x.projectId === p.id && x.preview);
  const [url, setUrl] = useState(port ? (port.local.startsWith("this device") ? `localhost:${port.local.split(":")[1]}` : port.remote) : "");
  const [n, setN] = useState(0);
  if (!port) return <div className="td-preview-state"><Globe /><strong>No web service for {p.name}</strong><span>Declare a service or forward a port to open a preview.</span><button className="td-primary" onClick={() => t.setTools("Tunnels")}>Add forward</button></div>;
  if (!port.on) return <div className="td-preview-state"><Globe /><strong>Tunnel not running</strong><span>{port.remote} → {port.local} is stopped. The dev server may still be running on {t.host.name}.</span><button className="td-primary" onClick={() => t.togglePort(port.id)}>Start forward</button></div>;
  if (p.preview === "building") return <div className="td-preview-state"><RefreshCw className="live" /><strong>Building…</strong><span>Vite is compiling on {t.host.name}. Reload when the build finishes.</span><button onClick={() => { setN(n + 1); t.toast("Still building. Last checked just now."); }} style={{ border: "1px solid var(--tm-line)" }}>Reload</button></div>;
  if (p.preview === "failed") return <div className="td-preview-state"><X /><strong>Service not responding</strong><span>The tunnel is up but {port.remote} returned no response. The build failed in the terminal.</span><pre>src/runbooks/index.ts:41:18 - error TS2345</pre></div>;
  return (
    <div className="td-preview" key={n}>
      <div className="td-address"><LockKeyhole /><input aria-label="Preview address" value={url} onChange={(e) => setUrl(e.target.value)} />
        <button aria-label="Copy address" onClick={() => t.toast("Address copied")}><ArrowUpRight /></button>
        <button aria-label="Reload preview" onClick={() => { setN(n + 1); t.toast("Preview reloaded"); }}><RotateCw /></button></div>
      <div className="td-demo-site"><div className="td-demo-logo"><Layers /> {p.name}</div><h3>Good to have you back.</h3><p>Your workspace is ready when you are.</p><div className="td-small">Email address</div><div className="td-demo-field">vinh@example.com</div><div className="td-demo-action">Continue to workspace →</div></div>
    </div>
  );
}

/* ---------- Host & terminal settings tab ---------- */
/** Saved "Host settings" tabs from earlier versions point to the one Settings dialog (host scope). */
export function HostSettings() {
  const t = useTau();
  return (<div className="td-preview-state"><Settings2 /><strong>Host settings live in Settings</strong><span>Default shell, connection and agent settings for {t.host.name} are in Settings with the host scope selected.</span>
    <button className="td-primary" onClick={() => t.openSettings("terminal", t.host.id)}>Open Settings for {t.host.name}</button></div>);
}

/* ---------- Overlays ---------- */
/** Needs input rows: agent icon | question + "Project on host" | time asked. Up/Down move, Enter goes to the pane. */
export function AttentionItems({ onGo }: { onGo?: () => void }) {
  const t = useTau();
  if (!t.attention.length) return <p className="td-needs-empty">Nothing needs input</p>;
  const move = (e: React.KeyboardEvent<HTMLButtonElement>, d: number) => { const all = Array.from(e.currentTarget.closest(".td-needs-list")?.querySelectorAll<HTMLButtonElement>(".td-needs-row") ?? []); const i = all.indexOf(e.currentTarget); all[Math.max(0, Math.min(all.length - 1, i + d))]?.focus(); e.preventDefault(); };
  return <ul className="td-needs-list">{t.attention.map((a) => (
    <li key={a.id}><button className="td-needs-row" onClick={() => { t.setOverlay(null); t.openProject(a.projectId, a.tabId, a.paneId, false); onGo?.(); }}
      onKeyDown={(e) => { if (e.key === "ArrowDown") move(e, 1); if (e.key === "ArrowUp") move(e, -1); }}>
      <AgentIcon agent={a.agent} />
      <span className="td-needs-text"><span className="td-needs-q td-trunc" data-full={a.text}>{a.text}</span><span className="td-needs-sub td-trunc">{a.sub}</span></span>
      <time className="td-needs-time">{a.since ?? ""}</time>
    </button></li>
  ))}</ul>;
}

/** Status bar "N need input": popover anchored above the item, right edges aligned. */
export function NeedsPopover({ anchor, onClose }: { anchor: HTMLElement; onClose: () => void }) {
  const t = useTau(); const ref = useRef<HTMLDivElement>(null);
  const r = anchor.getBoundingClientRect();
  useLayoutEffect(() => { (ref.current?.querySelector<HTMLElement>(".td-needs-row") ?? ref.current)?.focus(); }, []);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) { onClose(); anchor.focus(); } };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); anchor.focus(); } };
    window.addEventListener("mousedown", down); window.addEventListener("keydown", key, true);
    return () => { window.removeEventListener("mousedown", down); window.removeEventListener("keydown", key, true); };
  }, [anchor, onClose]);
  return createPortal(<div className="tm td-menu-layer"><div ref={ref} tabIndex={-1} className="td-needs-pop" role="dialog" aria-label="Needs input"
    style={{ right: Math.max(8, window.innerWidth - r.right), bottom: window.innerHeight - r.top + 6, maxHeight: Math.min(420, r.top - 16) }}>
    <h4 className="td-needs-head">Needs input<span className="td-count">{t.attention.length}</span></h4>
    <AttentionItems onGo={onClose} />
  </div></div>, document.querySelector(".tm.td-app") ?? document.body);
}

export function Overlays() {
  const t = useTau(); const o = t.overlay;
  const [typed, setTyped] = useState("");
  if (!o) return null;
  const close = () => { t.setOverlay(null); setTyped(""); };
  if (o.kind === "attention" && t.device === "desktop") return null;
  if (o.kind === "attention") return <Dialog size="md" title="Needs input" description={`${t.needsInput} waiting for a reply across all hosts`} onClose={close}><AttentionItems /></Dialog>;
  if (o.kind === "addhost") return <AddHostDialog onClose={close} />;
  if (o.kind === "settings") return <SettingsDialog group={o.group} hostId={o.hostId} onClose={close} />;
  if (o.kind === "quit") {
    const localTabs = t.projects.filter((p) => p.hostId === LOCAL_ID).flatMap((p) => t.tabs[p.id] ?? []).filter((x) => x.type === "terminal" || x.type === "agent");
    const forwards = t.ports.filter((p) => p.on).length;
    const running = t.transfers.filter((x) => x.state === "active").length;
    const persistent = (h: { runtime: string }) => h.runtime === "tmux" || h.runtime === "herdr";
    const remote = t.hosts.filter((h) => h.kind !== "local");
    const keep = remote.filter((h) => persistent(h) && h.status === "connected");
    const unknown = remote.filter((h) => persistent(h) && h.status !== "connected");
    const lost = remote.filter((h) => !persistent(h));
    return (
      <Dialog size="sm" title="Quit tauminus?" description="Closing to the tray keeps everything running. Quitting stops what runs on this computer." onClose={close}
        footer={<><button className="td-danger" onClick={t.quitApp}><Power /> Quit tauminus</button><button className="td-primary" data-autofocus onClick={close}>Keep running</button></>}>
        <div className="td-quit-h">Stops on This computer</div>
        <ul className="td-quit-list">
          <li><CircleSlash className="td-red" /><span>{plural(localTabs.length, "local terminal and agent tab")}</span></li>
          {forwards > 0 && <li><CircleSlash className="td-red" /><span>{plural(forwards, "active port forward")}</span></li>}
          {running > 0 && <li><CircleSlash className="td-red" /><span>{plural(running, "running SFTP transfer")}</span></li>}
          {lost.map((h) => <li key={h.id}><CircleSlash className="td-red" /><span>Plain SSH sessions on {h.name}</span></li>)}
        </ul>
        <div className="td-quit-h">On remote hosts</div>
        <ul className="td-quit-list">
          {keep.map((h) => <li key={h.id}><CircleCheck className="td-green" /><span>{h.name}: {h.runtime} session keeps running</span></li>)}
          {unknown.map((h) => <li key={h.id}><WifiOff className="td-muted" /><span>{h.name}: {offlineText(h)}</span></li>)}
          {!keep.length && !unknown.length && <li><span className="td-muted">No host uses tmux or Herdr</span></li>}
        </ul>
      </Dialog>
    );
  }
  if (o.kind === "confirm") {
    const found = t.findPane(o.paneId); const p = found && t.projects.find((x) => x.id === found.tab.projectId); const h = p && t.hosts.find((x) => x.id === p.hostId);
    const name = h?.name ?? "";
    return (
      <Dialog size="sm" title={<span className="td-red">Run on production?</span>} label="Confirm production command" onClose={close} dirty={!!typed}
        footer={<><button onClick={close}>Cancel</button><button className="td-danger" disabled={typed !== name} data-reason={`Type ${name} to confirm`} onClick={() => { if (o.byAgent) t.answer(o.paneId, 0, true); else t.runCommand(o.paneId, o.cmd, true); setTyped(""); }}>{o.byAgent ? `Allow on ${name}` : `Run on ${name}`}</button></>}>
        {o.byAgent && <p>{o.byAgent} asks to run this tool call. It is held until you confirm.</p>}
        <p><code style={{ color: "var(--tm-text)" }}>{o.cmd}</code> will run on <strong style={{ color: "var(--tm-text)" }}>{name}</strong> ({p?.path}). This can stop or remove live data.</p>
        <label className="td-field"><span>Type <strong>{name}</strong> to confirm</span><input aria-label="Type the host name to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      </Dialog>
    );
  }
  if (o.kind === "close-file") return <CloseFileDialog tabId={o.tabId} onClose={close} />;
  if (o.kind === "close-tab") {
    const tab = Object.values(t.tabs).flat().find((x) => x.id === o.tabId);
    if (!tab) return null;
    const h = t.hosts.find((x) => x.id === t.projects.find((p) => p.id === tab.projectId)?.hostId);
    const persistent = h && (h.runtime === "tmux" || h.runtime === "herdr");
    return (
      <Dialog size="sm" title={`Close ${tab.name}?`} description={h ? `${h.name}: ${t.projects.find((p) => p.id === tab.projectId)?.path ?? ""}` : undefined} onClose={close}
        footer={<><button data-autofocus={persistent ? undefined : true} onClick={close}>Cancel</button><button className={persistent ? undefined : "td-danger"} onClick={() => t.closeTab(tab.id, "end")}>End process</button>{persistent && <button className="td-primary" data-autofocus onClick={() => t.closeTab(tab.id, "detach")}>Detach</button>}</>}>
        <p>{persistent ? `Detach keeps the ${h!.runtime} session running on ${h!.name}; you can reattach later. End stops the process.` : h?.kind === "local" ? "This is a local shell. Closing the tab ends its process." : "This is a plain SSH session. Closing ends the remote process."}</p>
      </Dialog>
    );
  }
  if (o.kind === "share") return <ShareDialog paneId={o.paneId} onClose={close} />;
  if (o.kind === "rename-tab" || o.kind === "rename-pane" || o.kind === "save-config") return <TabDialog overlay={o} onClose={close} />;
  if (o.kind === "project") return <ProjectDialog mode={o.mode} hostId={o.mode === "add" ? o.hostId : undefined} projectId={o.mode === "add" ? undefined : o.projectId} onClose={close} />;
  if (o.kind === "remove-project") return <RemoveProjectDialog projectId={o.projectId} onClose={close} />;
  if (o.kind === "session-info") return <SessionInfo sessionId={o.sessionId} onClose={close} />;
  if (o.kind === "delete-host") {
    const h = t.hosts.find((x) => x.id === o.hostId); if (!h) return null;
    const imp = t.hostImpact(h.id); const persistent = h.runtime === "tmux" || h.runtime === "herdr";
    const rows: [string, string[]][] = [["Agent sessions", imp.sessions.map((x) => x.name)], ["Tabs", imp.tabs.map((x) => x.name)], ["Active tunnels", imp.tunnels.map((x) => x.name)], ["Transfers", imp.transfers.map((x) => x.file)]];
    const any = rows.some(([, v]) => v.length);
    return (
      <Dialog size="sm" title={`Delete ${h.name} from Tauminus?`} description="Nothing on the host is deleted." onClose={close}
        footer={<><button data-autofocus onClick={close}>Cancel</button><button className="td-danger" onClick={() => t.deleteHost(h.id, "end")}>End them</button><button className="td-primary" onClick={() => t.deleteHost(h.id, "detach")}>{persistent ? "Detach and keep running" : "Detach"}</button></>}>
        {any ? <ul className="td-impact-list">{rows.filter(([, v]) => v.length).map(([k, v]) => <li key={k}><span>{plural(v.length, k.toLowerCase().replace(/s$/, ""))}</span><span className="td-muted td-trunc">{v.join(", ")}</span></li>)}</ul> : <p>No open sessions, tabs, tunnels or transfers on {h.name}.</p>}
        <p className="td-muted">{persistent ? `Detach keeps ${h.runtime} sessions running on ${h.name}. End stops them. Transfers are cancelled either way; the host's tabs close.` : `${h.name} uses plain SSH, so its sessions end when the tabs close. Transfers are cancelled.`}</p>
      </Dialog>
    );
  }
  return null;
}


export const AgentCmd = AGENT_CMD;

/** Sidebar footer overflow menu, anchored to its trigger. */
function SidebarMore() {
  const t = useTau(); const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return; menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (!menu.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }, [open]);
  return (
    <span className="td-side-more">
      <button ref={btn} className="td-icon-only" aria-label="More sidebar actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}><MoreHorizontal /></button>
      {open && <div ref={menu} className="td-menu td-side-menu anim-in" role="menu" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } }}>
        <button role="menuitem" className="td-launch-item" onClick={() => { setOpen(false); t.resetLayout(); btn.current?.focus(); }}><LayoutTemplate /><span>Reset layout</span><small>sizes only</small></button>
        <button role="menuitem" className="td-launch-item" onClick={() => { setOpen(false); t.setStartOpen(true); }}><LayoutTemplate /><span>Open start screen</span></button>
      </div>}
    </span>
  );
}

/** Session info with Explain status (spec 2.3) and the agent mode (spec 27). */
function SessionInfo({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const t = useTau(); const s = t.sessions.find((x) => x.id === sessionId);
  if (!s) return null;
  const h = t.hosts.find((x) => x.id === s.hostId); const p = t.projects.find((x) => x.id === s.projectId);
  const l = layers(s); const modes = h ? allowedModes(h) : { supervised: true as const, full: true };
  const pane = s.paneId ? t.findPane(s.paneId)?.pane : undefined; const mode = pane?.mode ?? (modes.full ? "full" : "supervised");
  const src = s.source;
  return (
    <Dialog size="sm" title={s.name} description={`${s.agent}, ${p?.name ?? ""} on ${h?.name ?? ""}`} onClose={onClose} footer={<button data-autofocus onClick={onClose}>Close</button>}>
      <dl className="td-kv">
        <dt>Activity</dt><dd>{l.activity === "needs-input" && s.inputKind ? `Needs input (${s.inputKind})` : STATUS[l.activity].label}</dd>
        <dt>Last result</dt><dd>{l.result ? STATUS[l.result].label : "None"}{s.unseen ? ", not opened yet" : ""}</dd>
        {s.cause && <><dt>Cause</dt><dd>{s.cause}</dd></>}
        <dt>Changed</dt><dd>{s.since || "Not recorded"}</dd>
        {h && <><dt>Host</dt><dd>{hostAxes(h).connDetail}, {hostAxes(h).freshness}</dd></>}
      </dl>
      <h4 className="td-set-h">Explain status</h4>
      {src ? <dl className="td-kv">
        <dt>Source</dt><dd>{STATUS_SOURCE_LABEL[src.kind]}</dd>
        <dt>Matched rule</dt><dd>{src.rule ?? "None"}</dd>
        <dt>Rule set version</dt><dd>{src.version ?? "None"}</dd>
      </dl> : <p className="td-muted">No status source recorded for this session. Status shows Unknown until one reports.</p>}
      {src && <pre className="td-evidence" aria-label="Evidence">{src.evidence}</pre>}
      <h4 className="td-set-h">Mode</h4>
      <fieldset className="td-mode" aria-label="Agent mode">
        <label><input type="radio" name={`mode-${s.id}`} checked={mode === "supervised"} onChange={() => pane && t.setPaneMode(pane.id, "supervised")} disabled={!pane} /> <span>Supervised<br /><small className="td-muted">Each tool call waits for approval.</small></span></label>
        <label className={modes.full ? undefined : "off"}><input type="radio" name={`mode-${s.id}`} checked={mode === "full"} disabled={!modes.full || !pane} aria-describedby={modes.full ? undefined : `why-${s.id}`} onChange={() => pane && t.setPaneMode(pane.id, "full")} /> <span>Full access<br /><small id={`why-${s.id}`} className="td-muted">{modes.full ? "Tool calls run without asking. Production commands still need typed confirmation." : modes.why}</small></span></label>
      </fieldset>
      {!pane && <p className="td-muted td-small">Attach the session to change its mode.</p>}
    </Dialog>
  );
}
