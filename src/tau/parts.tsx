import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronsDownUp, ChevronsUpDown, LocateFixed, PanelLeftOpen, Pin, Wrench, LayoutTemplate, MoreHorizontal, ArrowLeft, MessageSquareDot, Power, CircleCheck, CircleSlash, ArrowRight, ArrowUpRight, Bot, Check, ChevronRight, Database, FileCode2, FileText, Folder, FolderOpen, GitBranch, GitPullRequest, Globe, Laptop, Layers, LockKeyhole, Maximize2, Minimize2, Plus, RefreshCw, RotateCw, Search, Server, Settings2, Share2, Sparkles, SquareTerminal, Terminal as TerminalIcon, WifiOff, X } from "lucide-react";
import { AGENTS, AGENT_CMD, LOCAL_ID, changes, fileContents, fileTrees, promptFor, shellLabel, shareParticipants, type Pane, type Tab } from "./data";
import { nodeKey, shortcutLabel, useTau, type InspectorTab, type Startup } from "./store";
import { Dialog } from "./dialog";
import { AgentIcon, AgentsList, StatusMark } from "./agents-ui";
import { SOURCE_LABEL, runtimeLabel, survivalText, matchProject } from "./discovery";
import { Boxes, Info, Radar, ScanSearch } from "lucide-react";
import { STATUS, offlineText, paneSession } from "./agents";

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");

/** The single "Needs input" marker, used everywhere that state appears. */
export function NeedsInput({ count }: { count?: number }) {
  const label = count && count > 1 ? `Needs input · ${count}` : "Needs input";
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
        const reason = el.hasAttribute("disabled") && el.dataset["reason"] ? ` · ${el.dataset["reason"]}` : "";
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
/** Needs-input count per host, derived from the panes in the store. */
export function hostNeeds(t: ReturnType<typeof useTau>, hostId: string) {
  return t.attention.filter((a) => a.kind === "input" && a.hostId === hostId).length;
}

function TreeChevron({ open, label, onToggle }: { open: boolean; label: string; onToggle: () => void }) {
  return <button className={cx("td-tree-chev", open && "open")} aria-expanded={open} aria-label={`${open ? "Collapse" : "Expand"} ${label}`} onClick={(e) => { e.stopPropagation(); onToggle(); }}><ChevronRight /></button>;
}

/** Project → tabs rows. Shared by the tree and the rail flyout so both look the same. */
export function ProjectRows({ projectId, onPick, forceOpen }: { projectId: string; onPick?: () => void; forceOpen?: boolean }) {
  const t = useTau(); const p = t.projects.find((x) => x.id === projectId)!;
  const ts = t.tabs[p.id] ?? []; const sel = t.project.id === p.id;
  const k = nodeKey("p", p.id); const open = forceOpen || t.isOpen(k);
  const need = ts.flatMap((x) => x.panes).filter((x) => x.question).length;
  return (
    <div className="td-project-group" role="treeitem" aria-expanded={open} aria-selected={sel}>
      <div className="td-project-row">
        <TreeChevron open={open} label={p.name} onToggle={() => t.toggleNode(k)} />
        <button className={cx("td-project", sel && "selected")} onClick={() => { t.openProject(p.id); t.toggleNode(k, true); onPick?.(); }} aria-current={sel ? "true" : undefined}>
          <Folder /><span className="td-project-title td-trunc" data-full={`${p.name} · ${p.path} · ${SOURCE_LABEL[p.source ?? "manual"]}`}>{p.name}</span>{p.source === "herdr" && <span className="td-src" role="img" aria-label={SOURCE_LABEL.herdr} data-tip={SOURCE_LABEL.herdr}><Radar /></span>}{need > 0 ? <NeedsInput count={need} /> : <span className="td-count" aria-label={`${ts.length} tabs`}>{ts.length}</span>}
        </button>
      </div>
      {open && <div className="td-tree-tabs" role="group">
        {ts.map((x) => {
          const active = sel && t.tab?.id === x.id;
          return (
            <div key={x.id} className="td-tree-tab-row">
              <button data-tab-id={x.id} className={cx("td-tree-tab", active && "active")} aria-current={active ? "page" : undefined} onClick={() => { t.openProject(p.id, x.id); onPick?.(); }}>
                <TabIcon tab={x} /><span className="td-trunc" data-full={x.name}>{x.name}</span><RuntimeMark tab={x} /><TabStatus tab={x} />
              </button>
              {x.type !== "preview" && x.type !== "settings" && <button className="td-row-info" aria-label={`Session info · ${x.name}`} onClick={() => t.setOverlay({ kind: "session-info", tabId: x.id })}><Info /></button>}
            </div>
          );
        })}
        {t.placements.filter((d) => !d.attached && d.place.kind === "project" && d.place.projectId === p.id).map((d) => (
          <div key={d.key} className="td-tree-tab td-proposed">
            <RuntimeIcon kind={d.session.runtime} /><span className="td-trunc" data-full={`${d.session.runtime} session ${d.session.name} · ${d.session.windows.length} window${d.session.windows.length === 1 ? "" : "s"} · matches ${p.path}`}>{d.session.name}</span>
            <small className="td-muted">{d.session.windows.length}w</small>
            <button className="td-host-action" aria-label={`Attach ${d.session.runtime} session ${d.session.name} to ${p.name}`} onClick={() => { t.attachDiscovered(d.key, p.id); onPick?.(); }}>Attach</button>
          </div>
        ))}
        {!ts.length && <button className="td-tree-tab td-muted" onClick={() => { t.openProject(p.id); t.newShellTab(undefined, p.id); onPick?.(); }}><Plus /><span>New terminal</span></button>}
      </div>}
    </div>
  );
}

function HostStatus({ h }: { h: ReturnType<typeof useTau>["host"] }) {
  const t = useTau();
  if (h.kind === "local") return null;
  if (h.status === "offline") return <button className="td-host-action" data-tip={offlineText(h)} onClick={(e) => { e.stopPropagation(); t.reconnect(h.id); }} aria-label={`Reconnect ${h.name} · ${offlineText(h)}`}><WifiOff />Reconnect</button>;
  return <span className={cx("td-dot", h.status === "reconnecting" && "amber")} role="img" aria-label={h.status} data-tip={h.status === "reconnecting" ? "Reconnecting" : "Connected"} />;
}

export function RuntimeIcon({ kind }: { kind: "tmux" | "herdr" }) { return kind === "herdr" ? <Boxes className="td-rt-ico" aria-hidden /> : <Layers className="td-rt-ico" aria-hidden />; }
/** Runtime marker on a tab row. Plain terminals show nothing; the info popover states it. */
function RuntimeMark({ tab }: { tab: Tab }) {
  const r = tab.runtime; if (!r || r.kind === "plain") return null;
  const l = runtimeLabel(r); return <span className="td-src" role="img" aria-label={l} data-tip={l}><RuntimeIcon kind={r.kind} /></span>;
}

/** Discovery state under a host: scan progress, read errors with Retry, and unassigned sessions. */
function HostDiscovery({ hostId }: { hostId: string }) {
  const t = useTau(); const inv = t.inventory[hostId];
  const un = t.placements.filter((d) => d.session.hostId === hostId && !d.attached && d.place.kind === "unassigned");
  return (<>
    {t.scanning[hostId] && <div className="td-tree-note" role="status"><ScanSearch />Scanning sessions…</div>}
    {!t.scanning[hostId] && inv?.error && <div className="td-tree-note td-err" role="alert"><span className="td-trunc" data-full={inv.error}>{inv.error}</span><button className="td-host-action" onClick={() => t.rescan(hostId)}>Retry</button></div>}
    {un.length > 0 && <div className="td-discovered" role="group" aria-label="Discovered sessions">
      <div className="td-discovered-head">Discovered sessions <span className="td-count">{un.length}</span></div>
      {un.map((d) => (
        <div key={d.key} className="td-tree-tab td-proposed">
          <RuntimeIcon kind={d.session.runtime} /><span className="td-trunc" data-full={`${d.session.name} · ${d.place.kind === "unassigned" ? d.place.reason : ""}`}>{d.session.name}</span>
          <small className="td-muted">{d.session.windows.length}w</small>
          <button className="td-host-action" aria-label={`Assign ${d.session.runtime} session ${d.session.name} to a project`} onClick={() => t.setOverlay({ kind: "assign", key: d.key })}>Assign…</button>
        </div>
      ))}
    </div>}
  </>);
}

function HostRowMenu({ hostId }: { hostId: string }) {
  const t = useTau(); const h = t.hosts.find((x) => x.id === hostId)!; const [open, setOpen] = useState(false); const btn = useRef<HTMLButtonElement>(null); const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return; menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (!menu.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }, [open]);
  const inv = t.inventory[hostId];
  return (
    <span className="td-region-menu td-host-menu">
      <button ref={btn} aria-label={`More actions for ${h.name}`} aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}><MoreHorizontal /></button>
      {open && <div ref={menu} className="td-menu td-side-menu down anim-in" role="menu" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); btn.current?.focus(); } }}>
        <button role="menuitem" className="td-launch-item" disabled={h.status !== "connected" || !!t.scanning[hostId]} data-reason={t.scanning[hostId] ? "Scan already running" : `${h.name} is ${h.status}`} onClick={() => { setOpen(false); t.rescan(hostId); btn.current?.focus(); }}><ScanSearch /><span>Rescan sessions</span><small>{inv ? `last ${inv.scannedAt}` : ""}</small></button>
      </div>}
    </span>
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

export function Sidebar({ onPick }: { onPick?: () => void }) {
  const t = useTau();
  const [q, setQ] = useState("");
  const tree = useRef<HTMLDivElement>(null);
  const groups = t.hosts.filter((h) => t.projects.some((p) => p.hostId === h.id));
  const regionOpen = t.isOpen("r:hosts");
  useEffect(() => {
    if (!t.reveal) return;
    const id = requestAnimationFrame(() => tree.current?.querySelector(`[data-tab-id="${t.reveal!.tabId}"]`)?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(id);
  }, [t.reveal]);
  return (<div className="td-side-col">
    <div className="td-side-top">
      <div className="td-search"><Search /><input data-find aria-label="Search hosts and projects" placeholder="Find host or project…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <button className={cx("td-attention", t.needsInput > 0 && "has")} onClick={() => t.setOverlay({ kind: "attention" })}><MessageSquareDot /><span>Needs input</span><span className={cx("td-count", t.needsInput > 0 && "td-amber")}>{t.needsInput}</span></button>
    </div>
    <section className={cx("td-region", regionOpen && "open")} aria-label="Hosts">
      <div className="td-region-head">
        <button className="td-region-toggle" aria-expanded={regionOpen} onClick={() => t.toggleNode("r:hosts")}><ChevronRight className={cx("td-region-chev", regionOpen && "open")} />Hosts<span className="td-count">{groups.length}</span></button>
        <button aria-label="Collapse all hosts and projects" onClick={t.collapseAll}><ChevronsDownUp /></button>
        <HostsMenu />
      </div>
      {regionOpen && <div className="td-nav-tree" role="tree" aria-label="Hosts and projects" ref={tree}>
        {groups.map((h) => {
          const ps = t.projects.filter((p) => p.hostId === h.id && `${p.name} ${h.name}`.toLowerCase().includes(q.toLowerCase()));
          if (!ps.length) return null;
          const k = nodeKey("h", h.id); const open = !!q || t.isOpen(k); const need = hostNeeds(t, h.id);
          return (
            <div key={h.id} className={cx("td-host", t.host.id === h.id && "current")} role="treeitem" aria-expanded={open}>
              <div className="td-host-row">
                <TreeChevron open={open} label={h.name} onToggle={() => t.toggleNode(k)} />
                {h.kind === "local" ? <Laptop /> : <Server />}<span className="td-host-name td-trunc" data-full={h.kind === "local" ? h.name : `${h.name} · ${h.user}@${h.addr}`}>{h.name}</span>
                {h.env === "production" && <span className="td-small td-prod-label">prod</span>}
                {!open && need > 0 && <NeedsInput count={need} />}
                <HostStatus h={h} />
                {h.kind !== "local" && <HostRowMenu hostId={h.id} />}
              </div>
              {open && <div role="group">{ps.map((p) => <ProjectRows key={p.id} projectId={p.id} {...(onPick ? { onPick } : {})} forceOpen={!!q} />)}<HostDiscovery hostId={h.id} /></div>}
            </div>
          );
        })}
      </div>}
    </section>
    <section className={cx("td-region td-region-agents", t.isOpen("r:agents") && "open")} aria-label="Agents">
      <div className="td-region-head">
        <button className="td-region-toggle" aria-expanded={t.isOpen("r:agents")} onClick={() => t.toggleNode("r:agents")}><ChevronRight className={cx("td-region-chev", t.isOpen("r:agents") && "open")} />Agents<span className="td-count">{t.sessions.length}</span>{t.needsInput > 0 && <NeedsInput count={t.needsInput} />}</button>
      </div>
      {t.isOpen("r:agents") && <div className="td-region-scroll">{<AgentsList {...(onPick ? { onPick } : {})} />}</div>}
    </section>
    <div className="td-sidebar-bottom">
      <button onClick={() => { t.setTools("Hosts"); onPick?.(); }}><Wrench /> Host tools</button>
      <button data-tip={`Host settings for ${t.host.name}`} onClick={() => { t.openRouteTab("settings"); onPick?.(); }}><Settings2 /><span className="td-trunc">Host settings</span></button>
      <button onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /> Add host</button>
      <SidebarMore />
    </div>
  </div>);
}

/** Collapsed sidebar: icon rail. The host list scrolls; the bottom group is pinned. */
export function Rail({ onExpand, expandLabel }: { onExpand: () => void; expandLabel: string }) {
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
    <div className="td-rail" role="navigation" aria-label="Hosts (collapsed)">
      <button aria-label={expandLabel} data-kbd={shortcutLabel("nav", t.platform)} onClick={onExpand}><PanelLeftOpen /></button>
      <button aria-label="Find host, project or tab" onClick={() => t.openPalette("projects")}><Search /></button>
      <div className="td-rail-sep" />
      <div className="td-rail-hosts">
        {hs.map((h) => {
          const need = hostNeeds(t, h.id); const on = t.host.id === h.id;
          const label = `${h.name} · ${h.kind === "local" ? "local" : `${h.user}@${h.addr}`} · ${h.status}${h.env ? " · production" : ""}${need ? ` · ${need} need${need === 1 ? "s" : ""} input` : ""}`;
          return (
            <button key={h.id} className={cx("td-rail-host", on && "active", fly?.hostId === h.id && "open", h.env && "prod")} aria-label={label} aria-current={on ? "true" : undefined} aria-haspopup="dialog" aria-expanded={fly?.hostId === h.id} onClick={(e) => openFly(e, h.id)}>
              <span className="td-rail-ico">{h.kind === "local" ? <Laptop /> : <Server />}{h.kind !== "local" && <span className={cx("td-rail-dot", h.status)} aria-hidden />}</span>
              <span className="td-rail-name" aria-hidden>{h.name}</span>
              {need > 0 && <span className="td-rail-badge" aria-hidden>{need}</span>}
            </button>
          );
        })}
      </div>
      <div className="td-rail-sep" />
      <button className={cx("td-rail-host", agentsFly !== null && "open")} aria-label={`Agents · ${total} need input`} aria-haspopup="dialog" aria-expanded={agentsFly !== null} onClick={(e) => {
        setFly(null); if (agentsFly !== null) { setAgentsFly(null); return; }
        opener.current = e.currentTarget; const base = e.currentTarget.closest(".td-body")!.getBoundingClientRect(); setAgentsFly(e.currentTarget.getBoundingClientRect().top - base.top);
      }}><span className="td-rail-ico"><Bot /></span><span className="td-rail-name" aria-hidden>Agents</span>{total > 0 && <span className="td-rail-badge" aria-hidden>{total}</span>}</button>
      <div className="td-rail-bottom">
        <button aria-label="Host tools" onClick={() => t.setTools("Hosts")}><Wrench /></button>
        <button aria-label={`Host settings · ${t.host.name}`} onClick={() => t.openRouteTab("settings")}><Settings2 /></button>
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
        {h.kind === "local" ? <Laptop /> : <Server />}<strong className="td-trunc" data-full={h.name}>{h.name}</strong>
        {h.env === "production" && <span className="td-small td-prod-label">prod</span>}<HostStatus h={h} />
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
    el.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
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
  if (tab.type === "preview") return <Globe />;
  if (tab.type === "settings") return <Settings2 />;
  if (tab.type === "agent") { const a = tab.panes.find((p) => p.kind === "agent"); return a?.agent ? <AgentIcon agent={a.agent} /> : <Bot />; }
  return <SquareTerminal />;
}

/* ---------- New tab launcher: an anchored menu, not a palette ---------- */
export function LaunchContent({ onDone }: { onDone?: () => void }) {
  const t = useTau(); const h = t.host;
  const done = () => onDone?.();
  const down = h.status !== "connected";
  const missing = AGENTS.filter((a) => !h.agents.includes(a));
  const [showMissing, setShowMissing] = useState(false);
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
        <button key={a} role="menuitem" className="td-launch-item" disabled={down} data-reason={`${h.name} is ${h.status}`} onClick={() => { if (t.newAgentTab(a)) done(); }}><Bot /><span>{a}</span><small className="td-mono">{AGENT_CMD[a]}</small></button>
      ))}
      {missing.length > 0 && <button role="menuitem" className="td-launch-item td-launch-more" aria-expanded={showMissing} onClick={() => setShowMissing((v) => !v)}><ChevronRight className={showMissing ? "rot" : undefined} /><span>{missing.length} more agent{missing.length === 1 ? "" : "s"} not installed on {h.name}</span></button>}
      {showMissing && missing.map((a) => <div key={a} className="td-launch-item is-missing"><Bot /><span>{a}</span><small>Not installed</small><button role="menuitem" className="td-link" onClick={() => { t.openRouteTab("settings"); done(); }} aria-label={`Setup instructions for ${a} on ${h.name}`}>Setup</button></div>)}
      <div className="td-launch-label" role="presentation">Preview &amp; settings</div>
      <button role="menuitem" className="td-launch-item" onClick={() => { t.openRouteTab("preview"); done(); }}><Globe /><span>Web preview</span><small>{t.project.name}</small></button>
      <button role="menuitem" className="td-launch-item" onClick={() => { t.openRouteTab("settings"); done(); }}><Settings2 /><span>Host settings</span><small>{h.name}</small></button>
    </div>
  );
}

/* ---------- Terminal pane ---------- */
export function PaneBody({ pane, mobile }: { pane: Pane; mobile?: boolean }) {
  const t = useTau();
  const [val, setVal] = useState("");
  const [hist, setHist] = useState<string[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const found = t.findPane(pane.id);
  const p = found ? t.projects.find((x) => x.id === found.tab.projectId)! : t.project;
  const h = t.hosts.find((x) => x.id === p.hostId)!;
  const down = h.status !== "connected";
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [pane.lines.length, pane.question]);
  const draft = t.drafts[pane.id];
  useEffect(() => { if (draft !== undefined) { setVal(draft); t.setDrafts((d) => { const { [pane.id]: _x, ...r } = d; return r; }); } }, [draft]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = () => {
    if (pane.kind === "agent") { t.sendToAgent(pane.id, val); setVal(""); return; }
    const r = t.runCommand(pane.id, val);
    if (r === "ok") { if (val.trim()) setHist((x) => [...x, val]); setVal(""); }
  };
  return (
    <div className="td-terminal" onClick={(e) => { if ((e.target as HTMLElement).closest("button")) return; (e.currentTarget.querySelector("input") as HTMLInputElement | null)?.focus(); }}>
      {pane.lines.map((l, i) => {
        if (l.k === "rule") return <div key={i} className="td-rule" />;
        if (l.k === "title") return <div key={i} className="td-cli-title">{l.t}</div>;
        if (l.k === "user") return <p key={i} className="td-prompt" style={{ fontFamily: "var(--font-sans)" }}>{l.t}</p>;
        if (l.k === "prompt") return <span key={i} className="td-line"><span className="td-green">{l.t.split(" ")[0]}</span>{" " + l.t.split(" ").slice(1).join(" ")}</span>;
        if (l.k === "out" && l.t.includes("\n")) return <p key={i} style={{ fontFamily: "var(--font-sans)", whiteSpace: "pre-line" }}>{l.t}</p>;
        if (l.k === "ok") return <span key={i} className="td-line"><span className="td-green">{l.t.slice(0, 1)}</span>{l.t.slice(1)}</span>;
        return <span key={i} className={cx("td-line", l.k)}>{l.t}</span>;
      })}
      {pane.question && (<>
        <div className="td-cli-question">{pane.question.text}</div>
        {pane.question.options.map((o, i) => <button key={o} className="td-command-option" onClick={() => t.answer(pane.id, i)}>{i === 0 ? "❯ " : "  "}{i + 1}. {o}</button>)}
        <div className="td-terminal-muted td-small" style={{ marginTop: 12 }}>Waiting for your input</div>
      </>)}
      {down ? (
        <div className="td-terminal-muted" style={{ marginTop: 14, display: "flex", gap: 8, alignItems: "center" }}><WifiOff />{h.status === "reconnecting" ? "Reconnecting… the session is still running on the host." : offlineText(h)}</div>
      ) : !pane.question && !mobile && (<>
        {pane.kind === "shell" && promptFor(h.id, p.path, pane.shell ?? "bash", h).includes("\n") && <div className="td-terminal-muted">{promptFor(h.id, p.path, pane.shell ?? "bash", h).split("\n")[0]}</div>}
        <div className="td-terminal-input">
          <span className={cx("td-target")} title={`Commands run on ${h.name}`}>{h.kind === "local" ? <Laptop /> : <Server />}{h.name}</span>
          <span className="td-prompt">{pane.kind === "agent" ? "❯" : (promptFor(h.id, p.path, pane.shell ?? "bash", h).split("\n").pop() ?? "").split(" ").slice(-1)[0]}</span>
          <input className="td-trunc" data-full={pane.kind === "agent" ? `Ask ${pane.title} on ${h.name}…` : `Type a command for ${h.name}…`} aria-label={`Input for ${pane.title}`} placeholder={pane.kind === "agent" ? `Ask ${pane.title} on ${h.name}…` : `Type a command for ${h.name}…`} value={val} onChange={(e) => setVal(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") submit(); if (e.key === "ArrowUp" && hist.length) { e.preventDefault(); setVal(hist[hist.length - 1]!); } if (e.key === "c" && e.ctrlKey) { setVal(""); } }} />
        </div>
      </>)}
      <div ref={end} />
    </div>
  );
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

/** Status and share for a single-pane tab, shown in the tab row instead of an empty pane header. */
export function PaneStatusInline({ pane }: { pane: Pane }) {
  const t = useTau(); const s = paneStatus(pane);
  const fail = pane.lines.some((l) => l.k === "err") && pane.status !== "passed";
  const st = t.host.status !== "connected" ? { text: t.host.status === "reconnecting" ? "Reconnecting" : "Disconnected", cls: "td-amber" } : pane.question ? { text: "Needs input", cls: "td-amber" } : fail && pane.kind === "shell" ? { text: "Exited 1", cls: "td-red" } : s;
  return (<span className="td-tab-status"><span className={st.cls}>{st.text}</span><button onClick={() => t.setOverlay({ kind: "share" })} aria-label={`Share ${pane.title} session`}><Share2 /></button></span>);
}

export function PaneHead({ tab, pane, canMax, canClose }: { tab: Tab; pane: Pane; canMax?: boolean; canClose?: boolean }) {
  const t = useTau(); const s = paneStatus(pane);
  const fail = pane.lines.some((l) => l.k === "err") && pane.status !== "passed";
  const st = fail && pane.kind === "shell" ? { text: "Exited 1", cls: "td-red" } : s;
  const isMax = t.maximized === tab.id;
  return (
    <div className="td-pane-head">
      {pane.kind === "agent" ? <AgentIcon agent={pane.agent ?? pane.title} /> : <SquareTerminal />}{canMax ? <strong>{pane.title}</strong> : <span className="sr-only">{pane.title}</span>}
      <span className="td-pane-end">
        {pane.question ? <span className="td-amber" style={{ display: "inline-flex", alignItems: "center", gap: 4 }}><NeedsInput />Needs input</span> : <span className={st.cls}>{t.host.status !== "connected" ? <span className="td-amber">{t.host.status === "reconnecting" ? "Reconnecting" : "Disconnected"}</span> : st.text}</span>}
        <button onClick={() => t.setOverlay({ kind: "share" })} aria-label={`Share ${pane.title} session`}><Share2 /></button>
        {canMax && <button onClick={() => { t.focusPane(tab.id, pane.id); t.setMaximized(isMax ? null : tab.id); }} aria-label={isMax ? "Restore panes" : `Maximize ${pane.title} pane`}>{isMax ? <Minimize2 /> : <Maximize2 />}</button>}
        {canClose && <button onClick={() => t.closePane(pane.id)} aria-label={`Close ${pane.title} pane`}><X /></button>}
      </span>
    </div>
  );
}

/* ---------- Inspector content ---------- */
export function FilesList({ mobile, onOpen }: { mobile?: boolean | undefined; onOpen: (f: string) => void }) {
  const t = useTau(); const p = t.project;
  const tree = fileTrees[p.id];
  return (<>
    <div className="td-inspector-title"><span>{p.name}</span><span>{p.branch ?? (p.hostId === LOCAL_ID ? "not a repository" : "")}</span></div>
    {!tree ? <div className="td-empty"><strong>No project files indexed</strong>{p.path} · open a terminal to browse with ls.</div> :
      tree.map((f, i) => (
        <button key={i} className={cx("td-file", f.depth > 0 && "indent")} style={mobile ? undefined : undefined} onClick={() => (f.dir ? t.toast(`${f.name}/ · folder expanded`) : onOpen(f.name))}>
          {f.dir ? (i < tree.length - 1 && tree[i + 1]!.depth > f.depth ? <FolderOpen /> : <Folder />) : f.name.endsWith(".md") ? <FileText /> : <FileCode2 />}<span>{f.name}</span>
          <em className={f.status === "A" ? "added" : undefined} style={f.status === "D" ? { color: "var(--tm-red)" } : undefined}>{f.status ?? ""}</em>
        </button>
      ))}
  </>);
}

export function ChangesList({ onOpen, onReview, active }: { onOpen: (f: string) => void; onReview: () => void; active?: string | undefined }) {
  const t = useTau(); const ch = changes[t.project.id] ?? [];
  if (!t.project.branch) return <div className="td-empty"><strong>Not a Git repository</strong>{t.project.path} works as a plain folder.</div>;
  const add = ch.reduce((a, c) => a + c.add, 0), del = ch.reduce((a, c) => a + c.del, 0);
  return (<>
    <div className="td-inspector-title"><span>Working changes</span><GitBranch /></div>
    {!ch.length ? <div className="td-empty"><strong>Working tree clean</strong>No changes on {t.project.branch}.</div> : (<>
      <div className="td-change-summary"><span>{ch.length} file{ch.length === 1 ? "" : "s"}</span><span className="td-green">+{add}</span><span className="td-red">−{del}</span></div>
      {ch.map((c, i) => (
        <button key={c.file} className={cx("td-file", (active ? active === c.file : i === 0) && "active")} onClick={() => onOpen(c.file)}>
          <FileCode2 /><span>{c.file}</span><em className={c.status === "A" ? "added" : undefined} style={c.status === "D" ? { color: "var(--tm-red)" } : undefined}>{c.status}</em>
        </button>
      ))}
      <button className="td-review-button" onClick={onReview}>Open review <ArrowUpRight /></button>
    </>)}
  </>);
}

export function PortsList({ onPreview }: { onPreview: () => void }) {
  const t = useTau(); const ps = t.ports.filter((p) => p.projectId === t.project.id);
  return (<>
    <div className="td-inspector-title"><span>Project services</span><span>{ps.length} forward{ps.length === 1 ? "" : "s"}</span></div>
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
  if (kind === "Files") return <FilesList mobile={mobile} onOpen={(f) => (mobile ? (t.setDoc({ mode: "file", file: f }), t.setMobileView("Changes")) : t.setDoc({ mode: "file", file: f }))} />;
  if (kind === "Changes") return <ChangesList active={t.doc?.file} onOpen={(f) => { t.setDoc({ mode: "diff", file: f }); if (mobile) t.setMobileView("Changes"); }} onReview={() => { t.setDoc({ mode: "diff", file: (changes[t.project.id] ?? [])[0]?.file ?? "" }); if (mobile) t.setMobileView("Changes"); }} />;
  return <PortsList onPreview={preview} />;
}

export function DiffView({ file }: { file: string }) {
  const t = useTau(); const c = (changes[t.project.id] ?? []).find((x) => x.file === file);
  if (!c) return <div className="td-diff"><div className="td-code-line"><span className="td-muted">No changes in {file}.</span></div></div>;
  return <div className="td-diff">{c.diff.map((l, i) => <div key={i} className={cx("td-code-line", l.k)}>{l.k !== "hunk" && <i>{l.n}</i>}<span>{l.t}</span></div>)}</div>;
}

/** File/diff open contextually over the terminal — never as a document tab (spec §6, §10, §11). */
export function DocumentView() {
  const t = useTau();
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState<Record<string, string>>({});
  const [draft, setDraft] = useState("");
  if (!t.doc) return null;
  const { mode, file } = t.doc;
  const content = saved[file] ?? fileContents[file] ?? `// ${file}\n// Preview not available for this file in the prototype.`;
  const hi = (s: string) => s.split(/(\b(?:export|async|function|if|return|import|from|let|const|def|for|in|pub|fn|self)\b)/g).map((x, i) => (i % 2 ? <span key={i} className="kw">{x}</span> : x));
  const close = () => { setEditing(false); t.setDoc(null); };
  return (
    <section className="td-document" aria-label={mode === "file" ? "File editor" : "Diff review"} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div className="td-pane-head">{mode === "file" ? <FileCode2 /> : <GitPullRequest />}<strong>{file}</strong>
        <span className="td-pane-end">
          {mode === "file" ? (<><span>{editing ? "Editing" : "Saved"}</span>
            {editing ? <button onClick={() => { setSaved((s) => ({ ...s, [file]: draft })); setEditing(false); t.toast(`File saved · ${t.host.name}`); }}>Save</button> : <button onClick={() => { setDraft(content); setEditing(true); }}>Edit</button>}</>) : <span>Working tree ↔ HEAD</span>}
          <button onClick={close} aria-label="Back to terminal"><X /></button>
        </span>
      </div>
      {mode === "file" ? (editing ? <textarea className="td-editor-content" aria-label="File contents" spellCheck={false} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus /> : <pre className="td-editor-content">{hi(content)}</pre>) : <DiffView file={file} />}
      <div className="td-diff-bottom">
        <button onClick={close}><ArrowLeft /> Back to terminal</button>
        {mode === "file" ? <button onClick={() => { setEditing(false); t.setDoc({ mode: "diff", file }); }}>View diff</button> : <button onClick={() => { const ag = t.projectTabs.flatMap((x) => x.panes).find((x) => x.kind === "agent"); t.toast(ag ? `Diff added to ${ag.title} context` : "No agent in this project · start one from New tab"); }}>Send to agent</button>}
      </div>
    </section>
  );
}

/* ---------- Preview ---------- */
export function PreviewView() {
  const t = useTau(); const p = t.project;
  const port = t.ports.find((x) => x.projectId === p.id && x.preview);
  const [url, setUrl] = useState(port ? (port.local.startsWith("this device") ? `localhost:${port.local.split(":")[1]}` : port.remote) : "");
  const [n, setN] = useState(0);
  if (!port) return <div className="td-preview-state"><Globe /><strong>No web service for {p.name}</strong><span>Declare a service or forward a port to open a preview.</span><button className="td-primary" onClick={() => t.setTools("Tunnels")}>Add forward</button></div>;
  if (!port.on) return <div className="td-preview-state"><Globe /><strong>Tunnel not running</strong><span>{port.remote} → {port.local} is stopped. The dev server may still be running on {t.host.name}.</span><button className="td-primary" onClick={() => t.togglePort(port.id)}>Start forward</button></div>;
  if (p.preview === "building") return <div className="td-preview-state"><RefreshCw className="live" /><strong>Building…</strong><span>Vite is compiling on {t.host.name}. Reload when the build finishes.</span><button onClick={() => { setN(n + 1); t.toast("Still building · last check just now"); }} style={{ border: "1px solid var(--tm-line)" }}>Reload</button></div>;
  if (p.preview === "failed") return <div className="td-preview-state"><X /><strong>Service not responding</strong><span>The tunnel is up but {port.remote} returned no response. The build failed in the terminal.</span><pre>error TS2345 · src/runbooks/index.ts:41:18</pre></div>;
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
export function HostSettings() {
  const t = useTau(); const h = t.host;
  return (
    <div className="td-host-settings">
      <h3>Host &amp; terminal settings</h3><p className="td-muted">{h.name} · {h.os}</p>
      <label className="td-shell-label">Default terminal<select value={t.shells[h.id]} onChange={(e) => { t.setShell(h.id, e.target.value); t.toast(`Default terminal saved for ${h.name}`); }}>{h.shells.map((s) => <option key={s} value={s}>{s}{s === "pwsh" ? " · PowerShell" : ""}</option>)}</select></label>
      <p className="td-small td-muted">Used for new terminals on this host. Existing sessions keep their shell.</p>
      <h4>Detected coding agents</h4>
      {AGENTS.map((a) => <div key={a} className="td-detected-row"><span>{a}</span><small className={h.agents.includes(a) ? "td-green" : "td-muted"}>{h.agents.includes(a) ? "Available" : <>Not installed · install the <code>{AGENT_CMD[a]}</code> CLI on {h.name}, then run preflight again</>}</small></div>)}
      <button className="td-primary" style={{ marginTop: 16 }} onClick={() => t.toast(`Preflight refreshed · shells and agents checked on ${h.name}`)}><RefreshCw /> Run preflight again</button>
      {h.kind !== "local" && <button style={{ marginTop: 16, marginLeft: 8, border: "1px solid var(--tm-line)" }} onClick={() => (h.status === "connected" ? t.disconnect(h.id) : t.reconnect(h.id))}>{h.status === "connected" ? "Disconnect" : "Reconnect"}</button>}
      <h4>App</h4>
      <label className="td-shell-label">On launch<select value={t.settings.startup} onChange={(e) => { t.setSettings({ startup: e.target.value as Startup }); t.toast("Launch preference saved"); }}>
        <option value="restore">Restore last terminal workspace</option><option value="new">New local terminal</option><option value="tools">Host tools</option></select></label>
      <p className="td-small td-muted">Without a saved workspace, Tauminus opens {shellLabel(t.shells[LOCAL_ID] ?? "pwsh")} in your home folder on this computer.</p>
    </div>
  );
}

/* ---------- Overlays ---------- */
export function AttentionItems({ onGo }: { onGo?: () => void }) {
  const t = useTau();
  if (!t.attention.length) return <p className="td-muted" style={{ fontSize: 12 }}>No session is waiting for a reply.</p>;
  return <>{t.attention.map((a) => (
    <button key={a.id} className="td-agent-result" onClick={() => { t.setOverlay(null); t.openProject(a.projectId, a.tabId, a.paneId); onGo?.(); }}>
      <span className="td-needs" aria-hidden><MessageSquareDot /></span><span>{a.text}<small>{a.sub}</small></span>
    </button>
  ))}</>;
}

export function Overlays() {
  const t = useTau(); const o = t.overlay;
  const [addr, setAddr] = useState("");
  const [typed, setTyped] = useState("");
  const [shareState, setShareState] = useState<{ control: string; sharing: boolean }>({ control: "You", sharing: true });
  if (!o) return null;
  const close = () => { t.setOverlay(null); setTyped(""); };
  if (o.kind === "attention") return <Dialog size="md" title="Needs input" description={`${t.needsInput} waiting for a reply across all hosts`} onClose={close}><AttentionItems /></Dialog>;
  if (o.kind === "addhost") {
    const go = () => { if (!addr.trim()) return; t.setOverlay(null); t.setOnboarding({ address: addr.trim() }); setAddr(""); };
    return (
      <Dialog size="md" title="Add host" description="Tauminus connects over SSH and runs a preflight to find shells, agents and tmux or Herdr." onClose={() => { close(); setAddr(""); }} dirty={!!addr.trim()}
        footer={<><button onClick={() => { close(); setAddr(""); }}>Cancel</button><button className="td-primary" disabled={!addr.trim()} data-reason="Enter an SSH address" onClick={go}>Connect and run preflight</button></>}>
        <label className="td-field">SSH address<input aria-label="SSH address" placeholder="user@hostname" value={addr} onChange={(e) => setAddr(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") go(); }} /></label>
        <p className="td-small td-muted">Found in ~/.ssh/config: <button className="td-link" onClick={() => setAddr("vinh@build-01.internal")}>build-01</button> <button className="td-link" onClick={() => setAddr("ci@timeout.example")}>ci-runner</button></p>
      </Dialog>
    );
  }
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
          <li><CircleSlash className="td-red" /><span>{localTabs.length} local terminal and agent tab{localTabs.length === 1 ? "" : "s"}</span></li>
          {forwards > 0 && <li><CircleSlash className="td-red" /><span>{forwards} active port forward{forwards === 1 ? "" : "s"}</span></li>}
          {running > 0 && <li><CircleSlash className="td-red" /><span>{running} running SFTP transfer{running === 1 ? "" : "s"}</span></li>}
          {lost.map((h) => <li key={h.id}><CircleSlash className="td-red" /><span>Plain SSH sessions on {h.name}</span></li>)}
        </ul>
        <div className="td-quit-h">On remote hosts</div>
        <ul className="td-quit-list">
          {keep.map((h) => <li key={h.id}><CircleCheck className="td-green" /><span>{h.name} · {h.runtime} session keeps running</span></li>)}
          {unknown.map((h) => <li key={h.id}><WifiOff className="td-muted" /><span>{h.name} · {offlineText(h)}</span></li>)}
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
        footer={<><button onClick={close}>Cancel</button><button className="td-danger" disabled={typed !== name} data-reason={`Type ${name} to confirm`} onClick={() => { t.runCommand(o.paneId, o.cmd, true); setTyped(""); }}>Run on {name}</button></>}>
        <p><code style={{ color: "var(--tm-text)" }}>{o.cmd}</code> will run on <strong style={{ color: "var(--tm-text)" }}>{name}</strong> ({p?.path}). This can stop or remove live data.</p>
        <label className="td-field">Type <strong>{name}</strong> to confirm<input aria-label="Type the host name to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
      </Dialog>
    );
  }
  if (o.kind === "session-info") return <SessionInfo tabId={o.tabId} onClose={close} />;
  if (o.kind === "assign") return <AssignSession sessKey={o.key} onClose={close} />;
  if (o.kind === "close-tab") {
    const tab = Object.values(t.tabs).flat().find((x) => x.id === o.tabId);
    if (!tab) return null;
    const h = t.hosts.find((x) => x.id === t.projects.find((p) => p.id === tab.projectId)?.hostId);
    const persistent = h && (h.runtime === "tmux" || h.runtime === "herdr");
    return (
      <Dialog size="sm" title={`Close ${tab.name}?`} description={h ? `${h.name} · ${t.projects.find((p) => p.id === tab.projectId)?.path ?? ""}` : undefined} onClose={close}
        footer={<><button data-autofocus={persistent ? undefined : true} onClick={close}>Cancel</button><button className={persistent ? undefined : "td-danger"} onClick={() => t.closeTab(tab.id, "end")}>End process</button>{persistent && <button className="td-primary" data-autofocus onClick={() => t.closeTab(tab.id, "detach")}>Detach</button>}</>}>
        <p>{persistent ? `Detach keeps the ${h!.runtime} session running on ${h!.name}; you can reattach later. End stops the process.` : h?.kind === "local" ? "This is a local shell. Closing the tab ends its process." : "This is a plain SSH session. Closing ends the remote process."}</p>
      </Dialog>
    );
  }
  if (o.kind === "share") {
    const pane = t.tab?.panes.find((x) => x.id === t.focusedPaneId) ?? t.tab?.panes[0];
    return (
      <Dialog size="md" title="Share session" description={`${pane?.title ?? "Terminal"} · ${t.project.name} · ${t.host.name}`} onClose={close} className="td-collaboration"
        footer={<><small className="td-muted td-foot-note">{shareState.control === "You" ? "You can type" : `${shareState.control} is typing`}</small>{shareState.sharing ? <button className="td-primary" onClick={() => setShareState({ control: "You", sharing: false })}>Stop sharing</button> : <button className="td-primary" onClick={() => setShareState({ control: "You", sharing: true })}>Share again</button>}</>}>
          <div className="td-share-summary">{shareState.sharing ? <>Session sharing is active.<br />One person holds input control at a time.</> : "Sharing stopped. Participants were disconnected."}</div>
          {shareState.sharing && (<>
            <div className="td-share-person"><span className="td-avatar">V</span><span>You<small>Session owner</small></span><span className="td-share-role">{shareState.control === "You" ? "Input control" : <button onClick={() => setShareState((s) => ({ ...s, control: "You" }))}>Take back control</button>}</span></div>
            {shareParticipants.map((sp) => (
              <div key={sp.name} className="td-share-person"><span className="td-avatar">{sp.initial}</span><span>{sp.name}<small>Connected · {shareState.control === sp.name ? "typing" : "viewing"}</small></span>
                <span className="td-share-role">{sp.role === "view-only" ? "View only" : shareState.control === sp.name ? "Input control" : <button onClick={() => setShareState((s) => ({ ...s, control: sp.name }))}>Give control</button>}</span></div>
            ))}
            <div className="td-feature-actions" style={{ borderBottom: "1px solid var(--tm-line)", paddingBottom: 15 }}><button onClick={() => t.toast("Demo invite copied · view-only · expires in 1 hour")}>Copy view-only invite</button><span className="td-small td-muted">Expires in 1 hour</span></div>
          </>)}
      </Dialog>
    );
  }
  return null;
}

/* ---------- SSH onboarding ---------- */
export function Onboarding() {
  const t = useTau(); const ob = t.onboarding;
  const [step, setStep] = useState<"connecting" | "fingerprint" | "failed" | "password" | "environment" | "sessions" | "installing" | "ready">("connecting");
  const [shell, setShell] = useState("bash");
  const [runtime, setRuntime] = useState<"tmux" | "herdr" | "ssh">("tmux");
  const [pw, setPw] = useState("");
  const addr = ob?.address ?? "";
  const user = addr.includes("@") ? addr.split("@")[0]! : "vinh";
  const hostPart = addr.includes("@") ? addr.split("@")[1]! : addr;
  const name = hostPart.split(".")[0] || "new-host";
  const herdr = /herdr/.test(addr), neither = /bare|fresh/.test(addr);
  useEffect(() => {
    if (!ob) return; setStep("connecting");
    const id = setTimeout(() => setStep(/timeout|fail/.test(addr) ? "failed" : /pass/.test(addr) ? "password" : "fingerprint"), 900);
    setRuntime(herdr ? "herdr" : neither ? "ssh" : "tmux");
    return () => clearTimeout(id);
  }, [ob]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ob) return null;
  const close = () => t.setOnboarding(null);
  const stepLabel = step === "sessions" || step === "installing" ? "Sessions" : step === "ready" ? "Ready" : step === "environment" ? "Environment" : step === "failed" ? "Connection failed" : step === "password" ? "Authenticate" : step === "fingerprint" ? "Verify host" : "Connecting";
  const connected = ["environment", "sessions", "installing", "ready"].includes(step);
  return (
    <div className="td-overlay td-setup-overlay" onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <div className="td-onboard anim-in" role="dialog" aria-label="Host onboarding">
        <div className="td-onboard-header"><Server /> Add host <small>{name} · {user}@{hostPart}</small><button onClick={close} aria-label="Close onboarding" style={{ marginLeft: 8 }}><X /></button></div>
        <div className="td-steps">{connected ? <span className="td-green">✓ Connected</span> : <span>SSH</span>}<ChevronRight /><b>{stepLabel}</b></div>
        {step === "connecting" && <><h3>Connecting to {hostPart}…</h3><p>Using your SSH agent and ~/.ssh/config.</p><div className="td-check"><RefreshCw className="live" /> Resolving host and negotiating keys</div></>}
        {step === "failed" && (<>
          <h3>Couldn't reach {hostPart}.</h3><p>Connection timed out after 10 s. The host may be behind a bastion, or port 22 is filtered.</p>
          <div className="td-check" style={{ color: "var(--tm-red)" }}><X /> Network timeout · no response on {hostPart}:22<small>Not an authentication error</small></div>
          <div className="td-runtime-options"><label className="td-runtime-option"><input type="radio" name="fix" defaultChecked /><span><strong>Retry through bastion (ProxyJump)</strong><small>Uses the Development group's jump host.</small></span></label></div>
          <div className="td-onboard-footer"><button onClick={close}><ArrowLeft /> Edit address</button><button className="td-primary" onClick={() => { setStep("connecting"); setTimeout(() => setStep("fingerprint"), 900); }}>Retry via bastion</button></div>
        </>)}
        {step === "password" && (<>
          <h3>Password required.</h3><p>No key in your agent was accepted by {hostPart}. You can use a password once and install a key afterwards.</p>
          <label className="td-shell-label">Password for {user}<input type="password" className="td-host-input" aria-label="Password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
          <div className="td-onboard-footer"><small>Never written to history or logs.</small><button className="td-primary" disabled={!pw} onClick={() => setStep("fingerprint")}>Sign in</button></div>
        </>)}
        {step === "fingerprint" && (<>
          <h3>Verify this host.</h3><p>First connection to {hostPart}. Compare the fingerprint with your server before trusting it.</p>
          <div className="td-command-code" style={{ font: "12px/1.9 'JetBrains Mono',monospace", padding: 12, background: "var(--tm-bg)", border: "1px solid var(--tm-line)", borderRadius: 6, margin: "0 0 18px" }}>ED25519  SHA256:q3Vt9r0kX1mLw2Hc8YpZf4oJ7nB6sA5dE0uT2gRiK9s</div>
          <div className="td-onboard-footer"><button onClick={close}>Cancel</button><button className="td-primary" onClick={() => setStep("environment")}>Trust and connect</button></div>
        </>)}
        {step === "environment" && (<>
          <h3>Your host is ready to configure.</h3><p>Preflight found these shells and coding agents on {name}.</p>
          <div className="td-check"><Check /> Ubuntu · SSH connected<small>Checked just now</small></div>
          <label className="td-shell-label">Default terminal<select value={shell} onChange={(e) => setShell(e.target.value)}><option value="bash">bash</option><option value="zsh">zsh</option><option value="pwsh">pwsh · PowerShell</option></select></label>
          <p className="td-small td-muted">bash, zsh and PowerShell detected. Used for new terminals on this host.</p>
          <h4 className="td-setup-agent-heading">Coding agents</h4>
          <div className="td-setup-agents">{AGENTS.map((a, i) => <div key={a} className="td-detected-row"><span>{a}</span><small className={i < 5 ? "td-green" : "td-muted"}>{i < 5 ? "Detected" : "Not installed"}</small></div>)}</div>
          <div className="td-onboard-footer" style={{ marginTop: 18 }}><small>Available directly from New tab.</small><button className="td-primary" onClick={() => setStep("sessions")}>Continue <ArrowRight /></button></div>
        </>)}
        {(step === "sessions" || step === "installing") && (<>
          <h3>Keep your work running.</h3><p>Default terminal: <strong>{shell}</strong> · {name}</p>
          <div className="td-check">{herdr || neither ? <span className="td-muted">–</span> : <Check />} {herdr || neither ? "tmux not installed" : "tmux detected"}<small>{herdr || neither ? "" : "3 running sessions"}</small></div>
          <div className="td-check">{herdr ? <Check /> : <span className="td-muted">–</span>} {herdr ? "Herdr Core detected" : "Herdr Core not installed"}<small>{herdr ? "2 sessions · compatible" : "Compatible"}</small></div>
          <div className="td-runtime-options">
            {([...(herdr ? [["herdr", "Use existing Herdr", "Attach existing Herdr sessions. No installation needed."]] : neither ? [] : [["tmux", "Use existing tmux", "Attach existing sessions. No installation needed."]]), ...(herdr ? [] : [["herdr", "Install Herdr Core", "Install automatically after you continue. Existing tmux sessions stay available."]]), ["ssh", "Continue with SSH only", "Terminal, files and forwarding without persistent sessions."]] as [string, string, string][]).map(([v, title, d]) => (
              <label key={v} className="td-runtime-option"><input type="radio" name="td-runtime" value={v} checked={runtime === v} onChange={() => setRuntime(v as typeof runtime)} /><span><strong>{title}</strong><small>{d}</small></span></label>
            ))}
          </div>
          <div className="td-onboard-footer"><button onClick={() => setStep("environment")}><ArrowLeft /> Environment</button>
            <button className="td-primary" disabled={step === "installing"} onClick={() => { if (runtime === "herdr" && !herdr) { setStep("installing"); setTimeout(() => setStep("ready"), 1500); } else setStep("ready"); }}>{step === "installing" ? "Installing…" : runtime === "herdr" ? (herdr ? "Use Herdr" : "Install and verify") : runtime === "tmux" ? "Use tmux" : "Continue"}</button></div>
        </>)}
        {step === "ready" && (<>
          <h3>Your host is ready.</h3><p>{name} · {shell} by default</p>
          <div className="td-install-result">
            <div className="td-check"><Check /> {runtime === "herdr" ? (herdr ? "Existing Herdr sessions available" : "Herdr Core installed and verified") : runtime === "tmux" ? "Existing tmux sessions available" : "SSH connection verified"}</div>
            <div className="td-check"><Check /> Shell preference saved for this host</div>
            <div className="td-check"><Check /> Coding agents available in New tab</div>
            <div className="td-check"><Check /> Existing sessions preserved</div>
          </div>
          <div className="td-onboard-footer"><button onClick={() => setStep("environment")}><ArrowLeft /> Environment</button><button className="td-primary" onClick={() => { t.addHost({ name, user, addr: hostPart, runtime, shell }); t.toast(`Host ready · default terminal ${shell}`); }}>Open host</button></div>
        </>)}
      </div>
    </div>
  );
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
      </div>}
    </span>
  );
}

/** Full source/runtime facts for one tab. */
function SessionInfo({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const t = useTau(); const tab = Object.values(t.tabs).flat().find((x) => x.id === tabId);
  if (!tab) return <Dialog size="sm" title="Session info" onClose={onClose}><p className="td-muted">This tab is closed.</p></Dialog>;
  const p = t.projects.find((x) => x.id === tab.projectId)!; const h = t.hosts.find((x) => x.id === p.hostId)!; const r = tab.runtime;
  const attach = h.status !== "connected" ? (r && r.kind !== "plain" ? `Detached · ${h.name} ${h.status}` : "Ended with the connection") : "Attached";
  const rows: [string, string][] = [
    ["Host", h.name], ["Project", `${p.name} · ${p.path}`], ["Project source", SOURCE_LABEL[p.source ?? "manual"]],
    ["Runtime", `${r?.kind === "herdr" ? "Herdr Core" : r?.kind === "tmux" ? "tmux" : "Plain terminal"}${r?.version ? ` ${r.version}` : ""}`],
    ...(r?.session ? [["Session", `${r.session}${r.sessionId ? ` (id ${r.sessionId})` : ""}${r.window ? ` · window ${r.window}` : ""}`] as [string, string]] : []),
    ["Attach state", attach], ["If the connection drops", survivalText(r)],
  ];
  return (
    <Dialog size="md" title="Session info" description={`${tab.name} on ${h.name}`} onClose={onClose}>
      <dl className="td-info-list">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <h4 className="td-info-h">Working directory per pane</h4>
      <dl className="td-info-list">{tab.panes.map((pn) => <div key={pn.id}><dt>{pn.title}</dt><dd className="td-mono">{pn.cwd ?? (r?.kind === "plain" || !r ? p.path : "Unknown")}</dd></div>)}</dl>
    </Dialog>
  );
}

/** Assign an unassigned discovered session: existing project on the same host, or a new one from a reviewed path. */
function AssignSession({ sessKey, onClose }: { sessKey: string; onClose: () => void }) {
  const t = useTau(); const d = t.placements.find((x) => x.key === sessKey);
  const [choice, setChoice] = useState<string>("");
  const [name, setName] = useState("");
  if (!d) return <Dialog size="sm" title="Assign session" onClose={onClose}><p className="td-muted">This session is no longer listed. Rescan the host.</p></Dialog>;
  const s = d.session; const h = t.hosts.find((x) => x.id === s.hostId)!;
  const ps = t.projects.filter((x) => x.hostId === s.hostId);
  const suggested = new Set(s.windows.map((w) => matchProject(w.cwd, s.hostId, t.projects, t.hosts)?.projectId).filter(Boolean));
  const paths = [...new Set(s.windows.map((w) => w.cwd).filter((c): c is string => !!c && !matchProject(c, s.hostId, t.projects, t.hosts)))];
  const isNew = choice.startsWith("new:"); const newPath = isNew ? choice.slice(4) : "";
  const ok = choice && (!isNew || name.trim());
  return (
    <Dialog size="md" title={`Assign ${s.runtime} session ${s.name}`} description={`${h.name} · ${d.place.kind === "unassigned" ? d.place.reason : ""}`} onClose={onClose}
      footer={<><button onClick={onClose}>Cancel</button><button className="td-primary" disabled={!ok} onClick={() => { if (isNew) t.createProjectFrom(sessKey, newPath, name.trim()); else t.attachDiscovered(sessKey, choice); }}>{isNew ? "Create project and attach" : "Attach to project"}</button></>}>
      <h4 className="td-info-h">Windows</h4>
      <dl className="td-info-list">{s.windows.map((w) => <div key={w.index}><dt>{w.index}: {w.name}</dt><dd className="td-mono">{w.cwd ?? "Unknown working directory"}</dd></div>)}</dl>
      <h4 className="td-info-h">Project on {h.name}</h4>
      <div className="td-choice-list" role="radiogroup" aria-label="Project">
        {ps.map((x) => <label key={x.id} className="td-choice"><input type="radio" name="assign" checked={choice === x.id} onChange={() => setChoice(x.id)} /><span>{x.name}<small className="td-mono">{x.path}</small></span>{suggested.has(x.id) && <small className="td-muted">matches a window</small>}</label>)}
        {paths.map((pth) => <label key={pth} className="td-choice"><input type="radio" name="assign" checked={choice === `new:${pth}`} onChange={() => { setChoice(`new:${pth}`); setName(pth.split("/").filter(Boolean).pop() ?? ""); }} /><span>New project from discovered path<small className="td-mono">{pth}</small></span></label>)}
      </div>
      {isNew && <label className="td-field">Project name<input value={name} onChange={(e) => setName(e.target.value)} /></label>}
      <p className="td-muted td-small">The mapping is kept: a later cd in this session never moves the tab.</p>
    </Dialog>
  );
}
