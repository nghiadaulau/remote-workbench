/** Host picker and folder browser for Add project and Change path. No native <select>: the list matches the app. */
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, ChevronRight, Folder, LockKeyhole, WifiOff } from "./icons";
import { useTau } from "./store";
import type { Host } from "./data";
import { absPath, crumbs, hostFolders, listFolders, parentPath } from "./projects-logic";
import { HostIcon } from "./parts";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
const reachable = (h: Host) => h.kind === "local" || h.status === "connected";
const stateText = (h: Host) => (h.kind === "local" ? "" : h.status === "connected" ? "Connected" : h.status === "attention" ? "Needs attention" : h.status[0]!.toUpperCase() + h.status.slice(1));

/** A listbox of hosts with their OS mark and connection state. Up, Down, Home, End move; Enter picks; Escape closes. */
export function HostPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const t = useTau(); const [open, setOpen] = useState(false); const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null); const list = useRef<HTMLUListElement>(null);
  const h = t.hosts.find((x) => x.id === value) ?? t.hosts[0]!;
  useEffect(() => {
    if (!open) return; setHi(Math.max(0, t.hosts.findIndex((x) => x.id === value))); list.current?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (!list.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    document.addEventListener("pointerdown", down); return () => document.removeEventListener("pointerdown", down);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (id: string) => { onChange(id); setOpen(false); btn.current?.focus(); };
  const keys = (e: React.KeyboardEvent) => {
    const n = t.hosts.length; const m: Record<string, number> = { ArrowDown: (hi + 1) % n, ArrowUp: (hi - 1 + n) % n, Home: 0, End: n - 1 };
    if (e.key in m) { e.preventDefault(); setHi(m[e.key]!); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(t.hosts[hi]!.id); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); btn.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
  };
  return (
    <div className="td-picker">
      <button ref={btn} type="button" className="td-picker-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`Host: ${h.name}`} onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); } }}>
        <HostIcon h={h} /><span className="td-trunc">{h.name}</span>{!reachable(h) && <small className="td-picker-state">{stateText(h)}</small>}<ChevronDown className="td-picker-chev" aria-hidden />
      </button>
      {open && <ul ref={list} className="td-picker-list anim-in" role="listbox" tabIndex={-1} aria-label="Hosts" aria-activedescendant={`host-opt-${t.hosts[hi]?.id}`} onKeyDown={keys}>
        {t.hosts.map((x, i) => (
          <li key={x.id} id={`host-opt-${x.id}`} role="option" aria-selected={x.id === value} className={cx("td-picker-opt", i === hi && "hi")} onMouseEnter={() => setHi(i)} onClick={() => pick(x.id)}>
            <HostIcon h={x} /><span className="td-trunc">{x.name}</span><small className="td-picker-state">{stateText(x)}</small>{x.id === value && <Check className="td-picker-check" aria-hidden />}
          </li>
        ))}
      </ul>}
    </div>
  );
}

/** Browse a host's folders. A click selects a folder, a double click or Enter opens it, Backspace goes up. */
export function FolderBrowser({ host, value, onChange, exceptProjectId }: { host: Host; value: string; onChange: (path: string) => void; exceptProjectId?: string | undefined }) {
  const t = useTau();
  const start = value ? (parentPath(host, value) ?? absPath(host, value)) : absPath(host, host.home);
  const [cwd, setCwd] = useState(start);
  useEffect(() => { setCwd(value ? (parentPath(host, value) ?? absPath(host, value)) : absPath(host, host.home)); }, [host.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const all = useMemo(() => hostFolders(host, t.projects), [host, t.projects]);
  const rows = useMemo(() => listFolders(host, cwd, t.projects.filter((p) => p.id !== exceptProjectId), all), [host, cwd, t.projects, all, exceptProjectId]);
  const sel = value ? absPath(host, value) : "";
  const go = (p: string) => { setCwd(p); onChange(p); };
  if (!reachable(host)) return <div className="td-fb td-fb-off" role="status"><WifiOff aria-hidden /><span>Cannot browse folders: {host.name} is {host.status}.</span>{host.status !== "disabled" && <button type="button" onClick={() => t.reconnect(host.id)}>Reconnect</button>}</div>;
  const up = parentPath(host, cwd);
  const keys = (e: React.KeyboardEvent, r: (typeof rows)[number]) => {
    if (e.key === "Enter") { e.preventDefault(); if (!r.denied) go(r.path); }
    else if (e.key === "Backspace" && up) { e.preventDefault(); go(up); }
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const sib = (e.currentTarget as HTMLElement)[e.key === "ArrowDown" ? "nextElementSibling" : "previousElementSibling"] as HTMLElement | null; sib?.focus(); }
  };
  return (
    <div className="td-fb">
      <div className="td-fb-head">
        <button type="button" className="td-fb-up" aria-label="Up one folder" disabled={!up} onClick={() => up && go(up)}><ArrowUp /></button>
        <nav className="td-fb-crumbs" aria-label="Folder path">
          {crumbs(host, cwd).map((c, i, a) => <span key={c.path} className="td-fb-crumb">{i > 0 && <ChevronRight aria-hidden />}<button type="button" className={cx(i === a.length - 1 && "here")} onClick={() => go(c.path)}>{c.name}</button></span>)}
        </nav>
      </div>
      <div className="td-fb-list" role="listbox" aria-label={`Folders in ${cwd}`}>
        <div role="option" tabIndex={0} aria-selected={sel === cwd} className={cx("td-fb-row td-fb-this", sel === cwd && "sel")} onClick={() => onChange(cwd)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onChange(cwd); } }}>
          <Folder aria-hidden /><span>This folder</span><small className="td-mono td-trunc">{cwd}</small>
        </div>
        {rows.map((r) => (
          <div key={r.path} role="option" tabIndex={0} aria-selected={sel === r.path} aria-disabled={!!r.denied || undefined} className={cx("td-fb-row", sel === r.path && "sel", r.denied && "denied")}
            onClick={() => !r.denied && onChange(r.path)} onDoubleClick={() => !r.denied && go(r.path)} onKeyDown={(e) => keys(e, r)}>
            {r.denied ? <LockKeyhole aria-hidden /> : <Folder aria-hidden />}<span className="td-trunc">{r.name}</span>
            {r.project ? <small>Project {r.project}</small> : r.denied ? <small>{r.denied}</small> : <button type="button" className="td-fb-open" aria-label={`Open ${r.name}`} tabIndex={-1} onClick={(e) => { e.stopPropagation(); go(r.path); }}><ChevronRight /></button>}
          </div>
        ))}
        {!rows.length && <p className="td-fb-empty">No folders inside. Choose This folder, or go up.</p>}
      </div>
    </div>
  );
}
