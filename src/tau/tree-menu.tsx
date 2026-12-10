/** Sidebar context menus (right-click, Shift+F10, the Menu key and the row's "…" button) and the project dialogs (spec 5). */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Copy, Folder, FolderPlus, FolderSync, GitPullRequest, Pencil, Plug, Plus, ScanSearch, Settings2, Terminal as TerminalIcon, Trash2, WifiOff } from "./icons";
import { useTau } from "./store";
import { Dialog } from "./dialog";
import { HOME_PROJECT, type Host, type Project } from "./data";
import { checkProjectPath, projectNameFrom } from "./projects-logic";
import { plural } from "./copy";
import { FolderBrowser, HostPicker } from "./folder-picker";

export interface MenuItem { label: string; icon?: ReactNode; run?: () => void; reason?: string; danger?: boolean; hint?: string }
export type MenuEntry = MenuItem | "sep";

/** A menu at a point. Arrow keys move, Escape closes and returns focus to the row that opened it. */
export function RowMenu({ x, y, label, items, onClose }: { x: number; y: number; label: string; items: MenuEntry[]; onClose: (refocus: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    setPos({ left: Math.max(8, Math.min(x, window.innerWidth - el.offsetWidth - 8)), top: Math.max(8, Math.min(y, window.innerHeight - el.offsetHeight - 8)) });
    el.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')?.focus();
  }, [x, y]);
  useEffect(() => {
    const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(false); };
    document.addEventListener("pointerdown", d); return () => document.removeEventListener("pointerdown", d);
  }, [onClose]);
  const keys = (e: React.KeyboardEvent) => {
    const els = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])') ?? []); const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(true); }
    else if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    else if (e.key === "Tab") onClose(false);
  };
  return createPortal(
    <div className="tm"><div ref={ref} className="td-menu td-tab-menu anim-in" role="menu" aria-label={label} style={{ left: pos.left, top: pos.top }} onKeyDown={keys}>
      {items.map((it, i) => it === "sep" ? <div key={`s${i}`} className="td-menu-sep" role="separator" /> : (
        <button key={it.label} role="menuitem" className={`td-launch-item${it.danger ? " td-menu-danger" : ""}`} disabled={!it.run} data-reason={it.reason} onClick={() => { onClose(false); it.run?.(); }}>
          {it.icon}<span>{it.label}</span>{(it.hint ?? (!it.run ? it.reason : undefined)) && <small>{it.hint ?? it.reason}</small>}
        </button>
      ))}
    </div></div>, document.body);
}

type Anchor = { x: number; y: number; opener: HTMLElement };
/** State and handlers for a row's menu: right-click opens at the pointer, the keyboard and the "…" button open under the row. */
export function useRowMenu() {
  const [at, setAt] = useState<Anchor | null>(null);
  const openAt = (el: HTMLElement, x?: number, y?: number) => { const r = el.getBoundingClientRect(); setAt({ x: x ?? r.left + 16, y: y ?? r.bottom + 2, opener: el }); };
  const rowProps = {
    onContextMenu: (e: React.MouseEvent<HTMLElement>) => { e.preventDefault(); e.stopPropagation(); openAt(e.currentTarget, e.clientX, e.clientY); },
    onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => { if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); e.stopPropagation(); openAt(e.currentTarget); } },
  };
  const close = (refocus: boolean) => { const o = at?.opener; setAt(null); if (refocus) o?.focus(); };
  return { at, openAt, rowProps, close };
}

const copy = (t: ReturnType<typeof useTau>, text: string, what: string) => { void navigator.clipboard?.writeText(text).catch(() => {}); t.toast(`Copied ${what}`); };

/** Actions on a host row. This computer has no connection actions and cannot be deleted. */
export function hostMenuItems(t: ReturnType<typeof useTau>, h: Host): MenuEntry[] {
  const local = h.kind === "local"; const up = local || h.status === "connected";
  const items: MenuEntry[] = [
    { label: "Add project…", icon: <FolderPlus />, run: () => t.setOverlay({ kind: "project", mode: "add", hostId: h.id }) },
    { label: "New terminal", icon: <TerminalIcon />, ...(up ? { run: () => { const p = t.projects.find((x) => x.hostId === h.id); if (p) { t.openProject(p.id); t.newShellTab(undefined, p.id); } else t.setOverlay({ kind: "project", mode: "add", hostId: h.id }); } } : { reason: `${h.name} is ${h.status}` }) },
  ];
  if (!local) {
    items.push("sep");
    items.push(h.status === "connected"
      ? { label: "Disconnect", icon: <WifiOff />, run: () => t.disconnect(h.id) }
      : { label: h.status === "attention" ? "Review and connect" : "Reconnect", icon: <Plug />, run: () => t.reconnect(h.id) });
    items.push({ label: "Rescan sessions", icon: <ScanSearch />, ...(h.status === "connected" && !t.scanning[h.id] ? { run: () => t.rescan(h.id) } : { reason: t.scanning[h.id] ? "Scan already running" : `${h.name} is ${h.status}` }) });
    items.push({ label: "Copy address", icon: <Copy />, run: () => copy(t, `${h.user}@${h.addr}`, `${h.user}@${h.addr}`) });
  }
  items.push("sep");
  items.push({ label: "Edit Tag…", icon: <Pencil />, run: () => t.openSettings("connections", h.id) });
  items.push({ label: local ? "Settings for This computer" : "Host settings", icon: <Settings2 />, run: () => t.openSettings("terminal", h.id) });
  if (!local) items.push({ label: "Delete host…", icon: <Trash2 />, danger: true, run: () => t.setOverlay({ kind: "delete-host", hostId: h.id }) });
  return items;
}

/** Actions on a project row. Home stays: it is where This computer's shells open. */
export function projectMenuItems(t: ReturnType<typeof useTau>, p: Project, onOpenView?: (v: "Files" | "Changes") => void): MenuEntry[] {
  const h = t.hosts.find((x) => x.id === p.hostId); const up = !h || h.kind === "local" || h.status === "connected";
  const view = (v: "Files" | "Changes") => { t.openProject(p.id); if (onOpenView) onOpenView(v); else { t.setInspectorOpen(true); t.setInspector(v); } };
  return [
    { label: "New terminal", icon: <TerminalIcon />, ...(up ? { run: () => { t.openProject(p.id); t.newShellTab(undefined, p.id); } } : { reason: `${h?.name} is ${h?.status}` }) },
    { label: "New tab…", icon: <Plus />, ...(up ? { run: () => { t.openProject(p.id); t.setLauncher(true); } } : { reason: `${h?.name} is ${h?.status}` }) },
    "sep",
    { label: "Files", icon: <Folder />, run: () => view("Files") },
    { label: "Changes", icon: <GitPullRequest />, ...(p.branch ? { run: () => view("Changes") } : { reason: "Not a Git repository" }) },
    { label: "Copy path", icon: <Copy />, run: () => copy(t, p.path, p.path) },
    "sep",
    { label: "Rename…", icon: <Pencil />, run: () => t.setOverlay({ kind: "project", mode: "rename", projectId: p.id }) },
    { label: "Change path…", icon: <FolderSync />, run: () => t.setOverlay({ kind: "project", mode: "path", projectId: p.id }) },
    { label: "Remove from workspace…", icon: <Trash2 />, danger: true, ...(p.id === HOME_PROJECT ? { reason: "Home holds This computer's shells" } : { run: () => t.setOverlay({ kind: "remove-project", projectId: p.id }) }) },
  ];
}

/** Add a project, rename it or change its path. The path is checked before it is saved. */
export function ProjectDialog({ mode, hostId, projectId, onClose }: { mode: "add" | "rename" | "path"; hostId?: string | undefined; projectId?: string | undefined; onClose: () => void }) {
  const t = useTau();
  const existing = projectId ? t.projects.find((p) => p.id === projectId) : undefined;
  const [host, setHost] = useState(existing?.hostId ?? hostId ?? t.host.id);
  const [path, setPath] = useState(existing?.path ?? "");
  const [name, setName] = useState(existing?.name ?? "");
  const [named, setNamed] = useState(!!existing);
  const h = t.hosts.find((x) => x.id === host)!;
  const check = mode === "rename" ? null : path ? checkProjectPath(h, path, t.projects, existing?.id) : null;
  const finalName = (named ? name : projectNameFrom(path)).trim();
  const canSave = mode === "rename" ? !!name.trim() : !!check?.ok && !!finalName;
  const save = () => {
    if (!canSave) return;
    if (mode === "add") t.addProject(host, path, finalName);
    else if (existing) { t.updateProject(existing.id, mode === "rename" ? { name } : { path }); t.toast(mode === "rename" ? `Renamed to ${name.trim()}` : `${existing.name} now opens ${path.trim()}`); }
    onClose();
  };
  const title = mode === "add" ? "Add project" : mode === "rename" ? `Rename ${existing?.name}` : `Change path of ${existing?.name}`;
  const desc = mode === "add" ? "A project is a folder on a host. Tauminus never creates or deletes the folder." : mode === "path" ? "Open tabs keep running in their current folder." : undefined;
  return (
    <Dialog size={mode === "rename" ? "sm" : "md"} title={title} {...(desc ? { description: desc } : {})} onClose={onClose}
      footer={<><button onClick={onClose}>Cancel</button><button className="td-primary" disabled={!canSave} onClick={save}>{mode === "add" ? "Add project" : "Save"}</button></>}>
      <form className="td-project-form" onSubmit={(e) => { e.preventDefault(); save(); }}>
        {mode === "add" && <div className="td-form-label"><span id="pd-host">Host</span><HostPicker value={host} onChange={(id) => { setHost(id); setPath(""); }} /></div>}
        {mode !== "rename" && <>
          <FolderBrowser host={h} value={path} onChange={setPath} exceptProjectId={existing?.id} />
          <label className="td-form-label">Folder
            <input className="td-mono" value={path} placeholder={h.kind === "local" ? "C:\\work\\app" : "/srv/app"} onChange={(e) => setPath(e.target.value)} spellCheck={false} />
            {check && (check.ok ? <small className="td-form-ok">{check.note}</small> : <small className="td-form-err" role="alert">{check.reason}{check.existing && <> <button type="button" className="td-link" onClick={() => { t.openProject(check.existing!); onClose(); }}>Open it</button></>}</small>)}
          </label>
        </>}
        {mode !== "path" && <label className="td-form-label">Name
          <input {...(mode === "rename" ? { "data-autofocus": true } : {})} value={named ? name : projectNameFrom(path)} placeholder="Folder name" onChange={(e) => { setNamed(true); setName(e.target.value); }} />
        </label>}
      </form>
    </Dialog>
  );
}

/** Remove a project from the workspace. Lists what closes; nothing on disk is touched. */
export function RemoveProjectDialog({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const t = useTau(); const p = t.projects.find((x) => x.id === projectId); if (!p) return null;
  const h = t.hosts.find((x) => x.id === p.hostId); const tabs = t.tabs[p.id] ?? [];
  const persistent = h && (h.runtime === "tmux" || h.runtime === "herdr");
  return (
    <Dialog size="sm" title={`Remove ${p.name} from the workspace?`} description={`${p.path} on ${h?.name ?? ""} is not deleted.`} onClose={onClose}
      footer={<><button data-autofocus onClick={onClose}>Cancel</button><button className="td-danger" onClick={() => { t.removeProject(p.id); onClose(); }}>Remove project</button></>}>
      <p>{tabs.length ? `${plural(tabs.length, "open tab")} close${tabs.length === 1 ? "s" : ""}: ${tabs.map((x) => x.name).join(", ")}.` : "No tabs are open in this project."}{tabs.length && persistent ? ` ${h!.runtime} sessions keep running on ${h!.name}.` : ""}</p>
    </Dialog>
  );
}
