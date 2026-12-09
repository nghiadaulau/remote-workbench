import { plural } from "./copy";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Copy, Download, KeyRound, TerminalIcon, AlertTriangle, ChevronRight, Eye, EyeOff, File, FileArchive, FileCode2, FileCog, FileJson, FileKey2, FileText, FoldVertical, Folder, FolderOpen, FolderTree, GitBranch, LocateFixed, FileDiff, CircleCheck, MoreHorizontal, RefreshCw, Search, Undo2, UnfoldVertical, X } from "./icons";
import { LOCAL_ID, type Tab } from "./data";
import { docPath, hostFilePath } from "./tabs-logic";
import { fileChanges, gitMarks, lastCommitMessage, saveDenied, textOf, type FileChange } from "./files-data";
import { anyChangeOpen, binaryKind, expandablePaths, folderError, saveErrorCause, VCS_STATUS, VCS_WORD, addNode, baseName, changeGroups, changeRows, changesKey, checkState, closeGuard, commitCheck, defaultIncluded, find, flatten, folderStatus, includable, isDirty, listAt, nameError, nodeKeys, pushCheck, renameNode, revealPath, rollbackCheck, setIncluded, sideBySide, toggleOpen, treeKey, trySave, withRoot, type ChangeRow, type DLine, type FNode, type GitMark, type Row, type VcsStatus } from "./files-logic";
import { matchShortcut, shortcutLabel, useTau } from "./store";
import { Dialog } from "./dialog";
import { value as prefValue } from "./settings-logic";
import { enterIndent, highlightLine, languageOf, rulesFor } from "./highlight";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
const ext = (n: string) => (n.startsWith(".env") ? "env" : n.includes(".") ? n.split(".").pop()!.toLowerCase() : "");
/** File type icon, tinted by language the way code browsers do (TypeScript blue, JSON amber, Rust orange). */
export function FileIcon({ name }: { name: string }) {
  const e = ext(name);
  const lang = ({ ts: "ts", tsx: "ts", js: "js", jsx: "js", mjs: "js", rs: "rs", py: "py", go: "go", sh: "sh", json: "json", md: "md", yaml: "cfg", yml: "cfg", toml: "cfg" } as Record<string, string>)[e] ?? "";
  const c = `td-fi${lang ? ` fi-${lang}` : ""}`;
  if (/^id_|\.pem$|\.key$/.test(name) && !name.endsWith(".pub")) return <FileKey2 className="td-fi fi-key" />;
  if (["ts", "tsx", "js", "jsx", "mjs", "rs", "py", "sh", "go"].includes(e)) return <FileCode2 className={c} />;
  if (e === "json") return <FileJson className={c} />;
  if (["md", "txt", "log", "pdf"].includes(e)) return <FileText className={c} />;
  if (["yaml", "yml", "toml", "conf", "env", "gitconfig", "gitignore", "lock"].includes(e) || name === "config" || name === "Makefile" || name === "known_hosts") return <FileCog className={`td-fi fi-cfg`} />;
  if (["gz", "tar", "zip", "exe"].includes(e)) return <FileArchive className="td-fi" />;
  return <File className="td-fi" />;
}

/** Project Git marks minus files committed or rolled back in this session. */
export function useMarks(pid: string): Record<string, GitMark> {
  const t = useTau(); const done = t.committed[pid]; const back = t.reverted[pid];
  return useMemo(() => { const gone = new Set([...(done ?? []), ...(back ?? [])]); return Object.fromEntries(Object.entries(gitMarks[pid] ?? {}).filter(([k]) => !gone.has(k))); }, [pid, done, back]);
}
export const docKey = (pid: string, path: string) => `${pid}:${path}`;
/** Colour class for a tree or change row name. */
const vcsClass = (s: VcsStatus | null | undefined) => (s ? `vcs-${s}` : undefined);

/* ---------- File tree ---------- */
/** Indent per tree level in px; guides sit under the parent's arrow. */
const STEP = 16;
const PAD = 6;
type Menu = { path: string; x: number; y: number } | null;
type Inline = { kind: "new-file" | "new-folder" | "rename"; dir: string; path?: string; value: string } | null;
/** `onOpen(path, keep)`: a single click opens a preview tab; double click, Enter and the menu keep the tab. */
export function FileTree({ onOpen }: { onOpen: (path: string, keep?: boolean) => void }) {
  const t = useTau(); const p = t.project; const h = t.hosts.find((x) => x.id === p.hostId)!;
  const root = t.projTrees[p.id]; const open = t.treeOpen[p.id] ?? []; const marks = useMarks(p.id);
  const [q, setQ] = useState(""); const [sel, setSel] = useState<string | null>(null); const [menu, setMenu] = useState<Menu>(null);
  const [inline, setInline] = useState<Inline>(null); const [listed, setListed] = useState(""); const [listing, setListing] = useState(false);
  const [rootOpen, setRootOpen] = useState(true);
  const list = useRef<HTMLDivElement>(null);
  const win = h.os.toLowerCase().includes("windows");
  const rows = useMemo(() => (root ? withRoot(flatten(root, open, { showHidden: t.showHidden, filter: q, marks }), p.name, rootOpen || !!q, marks) : []), [root, open, t.showHidden, q, marks, p.name, rootOpen]);
  // "Open files with": a single click opens a preview tab, or only selects when files open on double click.
  const singleClick = prefValue<string>(t.prefs, "files.open") !== "double";
  // The selected tab's file is marked strongly; files open in other tabs of this project lightly.
  const openPath = (t.tab && docPath(t.tab)) ?? null;
  const tabbed = useMemo(() => new Set((t.tabs[p.id] ?? []).filter((x) => x.type === "file" && x.filePath).map((x) => x.filePath!)), [t.tabs, p.id]);
  // The tree's selection follows the selected tab's file.
  useEffect(() => { if (openPath) setSel(openPath); }, [openPath]);
  const setOpen = (fn: (o: string[]) => string[]) => t.setTreeOpen((m) => ({ ...m, [p.id]: fn(m[p.id] ?? []) }));
  const fsKey = (path: string) => `${p.id}:${path}`;
  const reveal = (path: string) => { setQ(""); setRootOpen(true); setOpen((o) => revealPath(o, path)); setSel(path); setTimeout(() => list.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)?.scrollIntoView?.({ block: "nearest" }), 30); };
  const toggle = (r: Row) => {
    if (!r.node.dir) return;
    if (!r.path) { setRootOpen((o) => !o); return; }
    if (!r.open && r.node.load && t.folderState[fsKey(r.path)] !== "ok") { t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "loading" })); setTimeout(() => t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "ok" })), 700); }
    setOpen((o) => toggleOpen(o, r.path));
  };
  // Reveal in tree: requested by the editor.
  useEffect(() => {
    const on = (e: Event) => reveal((e as CustomEvent<string>).detail);
    window.addEventListener("tau:reveal-file", on); return () => window.removeEventListener("tau:reveal-file", on);
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusRow = (i: number) => { const el = list.current?.querySelectorAll<HTMLElement>(".td-tree-row")[i]; el?.focus(); if (rows[i]) setSel(rows[i]!.path); };
  const key = (e: React.KeyboardEvent, i: number) => {
    const r = rows[i]!; const a = treeKey(rows, i, e.key);
    if (a) { e.preventDefault(); if (a.kind === "focus") focusRow(a.i); else if (a.kind === "toggle") toggle(rows[a.i]!); else onOpen(rows[a.i]!.path, true); }
    else if ([ "ArrowRight", "ArrowLeft"].includes(e.key)) e.preventDefault();
    else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); setMenu({ path: r.path, x: b.left + 24, y: b.bottom }); }
    else if (e.key === "F2" && r.path) { e.preventDefault(); setInline({ kind: "rename", dir: r.path.split("/").slice(0, -1).join("/"), path: r.path, value: r.name }); }
  };
  const down = h.status !== "connected";
  const bar = (
    <div className="td-ft-bar">
      <label className="td-search td-ft-filter"><Search /><input aria-label={`Filter files in ${p.name}`} placeholder="Filter files" value={q} disabled={down} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); } }} /></label>
      <span className="td-ft-tools" role="toolbar" aria-label="File tree actions">
        <button aria-label="Refresh" data-tip="Refresh listing" disabled={down} data-reason={`${h.name} is not connected`} onClick={() => { setListing(true); setListed("Listing…"); setTimeout(() => { setListing(false); setListed(`Listed just now, ${rows.length} visible`); }, 500); }}><RefreshCw className={cx(listing && "td-spin")} /></button>
        {(() => { const folded = !rootOpen || open.length === 0; const all = root ? expandablePaths(root, { showHidden: t.showHidden, listed: (x) => t.folderState[fsKey(x)] === "ok" }) : [];
          return folded
            ? <button aria-label="Expand all folders" data-tip="Expand all" disabled={down || !all.length} data-reason={down ? `${h.name} is not connected` : "No folders to expand"} onClick={() => { setRootOpen(true); setOpen(() => all); }}><UnfoldVertical /></button>
            : <button aria-label="Collapse all folders" data-tip="Collapse all" disabled={down} data-reason={`${h.name} is not connected`} onClick={() => setOpen(() => [])}><FoldVertical /></button>; })()}
        <button aria-label={t.showHidden ? "Hide hidden files" : "Show hidden files"} aria-pressed={t.showHidden} data-tip={t.showHidden ? "Hide hidden files" : "Show hidden files"} onClick={() => t.setShowHidden(!t.showHidden)}>{t.showHidden ? <Eye /> : <EyeOff />}</button>
        <button aria-label="Locate opened file" data-tip="Locate opened file" disabled={!openPath || down} data-reason={down ? `${h.name} is not connected` : "No file is open"} onClick={() => openPath && reveal(openPath)}><LocateFixed /></button>
      </span>
      <span className="sr-only" role="status">{listed}</span>
    </div>);
  if (down) return (<div className="td-tree-wrap td-ft">{bar}<div className="td-empty"><strong>{h.name} is {h.status === "offline" ? "offline" : "reconnecting"}</strong>File listing needs a connection; nothing was cached for {p.path}.<button className="td-empty-btn" onClick={() => t.reconnect(h.id)}>Reconnect</button></div></div>);
  if (!root) return <div className="td-empty"><strong>No folder</strong></div>;
  const commitInline = () => {
    if (!inline) return;
    const sibs = listAt(root, inline.dir).filter((n) => inline.kind !== "rename" || n.name !== baseName(inline.path!));
    const err = nameError(sibs, inline.value.trim()); if (err) return;
    const name = inline.value.trim();
    t.setProjTrees((m) => ({ ...m, [p.id]: inline.kind === "rename" ? renameNode(m[p.id]!, inline.path!, name) : addNode(m[p.id]!, inline.dir, inline.kind === "new-folder" ? { name, dir: true, children: [] } : { name }) }));
    const np = inline.dir ? `${inline.dir}/${name}` : name;
    if (inline.dir) setOpen((o) => revealPath(o, np));
    setSel(np); setInline(null);
    t.toast(inline.kind === "rename" ? `Renamed to ${name} on ${h.name}` : `${inline.kind === "new-folder" ? "Folder" : "File"} ${name} created on ${h.name}`);
  };
  const inlineErr = inline ? nameError(listAt(root, inline.dir).filter((n) => inline.kind !== "rename" || n.name !== baseName(inline.path!)), inline.value.trim()) : null;
  const indent = (depth: number) => PAD + depth * STEP;
  const inlineRow = (depth: number) => inline && (
    <div className="td-tree-inline" style={{ paddingLeft: indent(depth) + 18 }}>
      {inline.kind === "new-folder" ? <Folder /> : <FileIcon name={inline.value} />}
      <input autoFocus aria-label={inline.kind === "rename" ? "New name" : inline.kind === "new-folder" ? "Folder name" : "File name"} aria-invalid={!!inlineErr && !!inline.value} value={inline.value} onChange={(e) => setInline({ ...inline, value: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter") commitInline(); if (e.key === "Escape") { e.stopPropagation(); setInline(null); } }} onBlur={() => { if (!inline.value.trim()) setInline(null); }} />
      {inlineErr && inline.value && <span className="td-field-err">{inlineErr}</span>}
    </div>);
  const note = (depth: number) => ({ paddingLeft: indent(depth) + 18 });
  return (<div className="td-tree-wrap td-ft">
    {bar}
    <div ref={list} className="td-tree" role="tree" aria-label={`Files in ${p.name}`}>
      {rows.map((r, i) => {
        const isRoot = !r.path;
        const st = t.folderState[fsKey(r.path)]; const mark = marks[r.path]; const dirty = !isRoot && isDirty(t.edits[docKey(p.id, r.path)], t.savedText[docKey(p.id, r.path)] ?? textOf(r.path) ?? "");
        const status: VcsStatus | null = r.ignored ? null : mark ? VCS_STATUS[mark] : r.node.dir ? folderStatus(r.path, marks) : null;
        const word = r.ignored ? "Ignored" : status ? (r.node.dir ? (status === "unversioned" ? "Unversioned" : `${plural(r.agg, "change")} inside`) : VCS_WORD[status]) : "";
        const guides = Array.from({ length: r.depth }, (_, k) => <span key={k} className="td-tg" style={{ left: indent(k) + 7 }} aria-hidden />);
        const isRename = inline?.kind === "rename" && inline.path === r.path;
        return (<div key={r.path || "/"} className="td-tree-item">
          {isRename ? inlineRow(r.depth) : <div role="treeitem" aria-level={r.depth + 1} aria-expanded={r.node.dir ? r.open : undefined} aria-selected={sel === r.path} data-path={r.path} tabIndex={(sel !== null ? sel === r.path : i === 0) ? 0 : -1}
            aria-label={word ? `${r.name}, ${word}` : r.name}
            className={cx("td-tree-row", isRoot && "td-ft-root", sel === r.path && "selected", openPath === r.path && "is-open", !r.node.dir && openPath !== r.path && tabbed.has(r.path) && "is-tabbed", r.node.hidden && "hidden-file", r.ignored && "vcs-ignored")} style={{ paddingLeft: indent(r.depth) }} title={isRoot ? p.path : r.name}
            onClick={() => { setSel(r.path); if (r.node.dir) toggle(r); else if (singleClick) onOpen(r.path); }} onDoubleClick={() => { if (!r.node.dir) onOpen(r.path, true); }} onKeyDown={(e) => key(e, i)}
            onContextMenu={(e) => { e.preventDefault(); setSel(r.path); setMenu({ path: r.path, x: e.clientX, y: e.clientY }); }}>
            {guides}
            <span className="td-tree-chev" aria-hidden>{r.node.dir ? <ChevronRight className={cx(r.open && "open")} /> : null}</span>
            {r.node.dir ? (r.open ? <FolderOpen className="td-folder open" /> : <Folder className="td-folder" />) : <FileIcon name={r.name} />}
            <span className={cx("td-tree-name", vcsClass(status))}>{r.name}</span>
            {isRoot && <span className="td-ft-path">{p.path}</span>}
            {dirty && <span className="td-unsaved" aria-label="Unsaved changes" data-tip="Unsaved changes" />}
            <button className="td-tree-more" tabIndex={-1} aria-label={`More actions for ${r.name}`} onClick={(e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); setMenu({ path: r.path, x: b.left, y: b.bottom }); }}><MoreHorizontal /></button>
          </div>}
          {isRoot && inline && !inline.dir && inline.kind !== "rename" && r.open && inlineRow(1)}
          {isRoot && r.open && rows.length === 1 && <div className="td-tree-note" style={note(1)}>{q ? `No file matches “${q}”.` : "Empty folder. Create a file from the menu."}</div>}
          {!isRoot && r.node.dir && r.open && !q && (st === "loading" ? <div className="td-tree-note" style={note(r.depth + 1)} role="status">Loading…</div>
            : r.node.load === "denied" ? <div className="td-tree-note td-err-row" style={note(r.depth + 1)} role="alert" data-full={r.node.error}><AlertTriangle className="td-err-icon" aria-hidden /><span className="td-err-msg">{folderError(r.node.error ?? "").detail || folderError(r.node.error ?? "").title}</span><button className="td-err-retry" onClick={() => { t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "loading" })); setTimeout(() => { t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "ok" })); t.toast(`Still denied: ${r.name}. Check permissions on ${h.name}.`); }, 700); }}>Retry</button></div>
            : !(r.node.children ?? []).filter((c) => t.showHidden || !c.hidden).length && !(inline && inline.dir === r.path) ? <div className="td-tree-note" style={note(r.depth + 1)}>Empty folder</div> : null)}
          {!isRoot && inline && inline.kind !== "rename" && inline.dir === r.path && r.open && inlineRow(r.depth + 1)}
        </div>);
      })}
    </div>
    {menu && <TreeMenu menu={menu} root={root} win={win} onClose={() => setMenu(null)} onOpen={(x) => onOpen(x, true)}
      onNew={(kind) => { const n = menu.path ? find(root, menu.path) : null; const dir = !menu.path || n?.dir ? menu.path : menu.path.split("/").slice(0, -1).join("/"); setRootOpen(true); if (dir) setOpen((o) => revealPath([...o, dir], `${dir}/x`)); setInline({ kind, dir, value: "" }); }}
      onRename={() => setInline({ kind: "rename", dir: menu.path.split("/").slice(0, -1).join("/"), path: menu.path, value: baseName(menu.path) })} {...(marks[menu.path] ? { onDiff: () => { t.openDiff(menu.path); } } : {})} />}
  </div>);
}

function TreeMenu({ menu, root, win, onClose, onOpen, onNew, onRename, onDiff }: { menu: NonNullable<Menu>; root: FNode[]; win: boolean; onClose: () => void; onOpen: (p: string) => void; onNew: (k: "new-file" | "new-folder") => void; onRename: () => void; onDiff?: () => void }) {
  const t = useTau(); const p = t.project; const n = menu.path ? find(root, menu.path) : { name: p.name, dir: true }; const ref = useRef<HTMLDivElement>(null);
  const local = p.hostId === LOCAL_ID;
  useLayoutEffect(() => { ref.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus(); }, []);
  useEffect(() => { const d = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); }; window.addEventListener("mousedown", d); return () => window.removeEventListener("mousedown", d); }, [onClose]);
  const full = hostFilePath(p.path, menu.path, win);
  const items: [string, (() => void) | null, string?][] = [
    ...(n?.dir ? [] : [["Open", () => onOpen(menu.path)] as [string, () => void]]),
    ...(n?.dir || !onDiff ? [] : [["Open diff", onDiff] as [string, () => void]]),
    ["Copy path", () => { navigator.clipboard?.writeText(full).then(() => t.toast(`Copied ${full}`), () => t.toast("Copy blocked by the browser")); }],
    ["Reveal in File Explorer", null, local ? "Needs the desktop app; the browser prototype cannot open File Explorer" : "Remote file. Use Copy path."],
    ["New file", () => onNew("new-file")], ["New folder", () => onNew("new-folder")],
    ...(menu.path ? [["Rename", onRename] as [string, () => void]] : []),
  ];
  const keys = (e: React.KeyboardEvent) => {
    const els = Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []); const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); onClose(); (document.querySelector(`[data-path="${CSS.escape(menu.path)}"]`) as HTMLElement | null)?.focus(); }
  };
  return createPortal(<div className="tm td-menu-layer"><div ref={ref} className="td-ctx-menu" role="menu" aria-label={`Actions for ${menu.path ? baseName(menu.path) : p.name}`} style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.min(menu.y, window.innerHeight - 260) }} onKeyDown={keys}>
    {items.map(([l, fn, why]) => <button key={l} role="menuitem" disabled={!fn} data-reason={why} onClick={() => { fn?.(); onClose(); }}>{l}{why && <small>{why}</small>}</button>)}
  </div></div>, document.querySelector(".tm.td-app, .tm.td-mobile-page") ?? document.body);
}

/* ---------- Changes: commit panel ---------- */
export function useChanges(pid: string): FileChange[] {
  const t = useTau(); const gone = new Set([...(t.committed[pid] ?? []), ...(t.reverted[pid] ?? [])]);
  return (fileChanges[pid] ?? []).filter((c) => !gone.has(c.path));
}
/** One panel per project, so list state, selection and the message never leak across projects. */
export function ChangesPanel({ onOpen }: { onOpen: (path: string) => void }) {
  const t = useTau();
  return <CommitPanel key={t.project.id} onOpen={onOpen} />;
}
function CommitPanel({ onOpen }: { onOpen: (path: string) => void }) {
  const t = useTau(); const p = t.project; const h = t.hosts.find((x) => x.id === p.hostId)!; const ch = useChanges(p.id);
  const [msg, setMsg] = useState(""); const [amend, setAmend] = useState(false); const [byDir, setByDir] = useState(false);
  const [shut, setShut] = useState<Record<string, boolean>>({}); const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState<"refresh" | "push" | null>(null); const [ask, setAsk] = useState<string[] | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => changeGroups(ch), [ch]);
  const rows = useMemo(() => changeRows(groups, { byDir, shut }), [groups, byDir, shut]);
  if (!p.branch) return <div className="td-empty"><strong>Not a Git repository</strong>{p.path} works as a plain folder. Files are in the Files tab.</div>;
  const branch = p.branch; const ahead = t.ahead[p.id] ?? 0;
  const live = new Set(ch.map((c) => c.path));
  const included = (t.staged[p.id] ?? defaultIncluded(ch)).filter((x) => live.has(x));
  const setInc = (paths: string[], on: boolean) => t.setStaged((m) => ({ ...m, [p.id]: setIncluded((m[p.id] ?? defaultIncluded(ch)).filter((x) => live.has(x)), paths, on) }));
  const eligible = (r: ChangeRow<FileChange>) => ch.filter((c) => r.paths.includes(c.path) && includable(c)).map((c) => c.path);
  const current = rows.find((r) => r.key === sel);
  const selFile = current?.kind === "file" ? current.change! : null;
  const rb = rollbackCheck(current, ch);
  const err = commitCheck(included, msg); const pushErr = pushCheck(included, msg, amend, ahead);
  const active = t.tab?.type === "diff" ? t.tab.diffFile ?? null : null;
  const prefill = t.lastCommit[p.id] ?? lastCommitMessage[p.id] ?? "";

  const focusRow = (i: number) => { list.current?.querySelectorAll<HTMLElement>(".td-vcs-row")[i]?.focus(); if (rows[i]) setSel(rows[i]!.key); };
  const toggleNode = (r: ChangeRow<FileChange>) => setShut((m) => ({ ...m, [r.key]: r.open }));
  const check = (r: ChangeRow<FileChange>) => { const e = eligible(r); if (e.length) setInc(e, checkState(e, included) !== "on"); };
  const key = (e: React.KeyboardEvent, i: number) => {
    const a = changesKey(rows, i, e.key); if (!a) return;
    e.preventDefault(); const r = rows[a.i]!;
    if (a.kind === "focus") focusRow(a.i); else if (a.kind === "toggle") toggleNode(r); else if (a.kind === "open") onOpen(r.change!.path); else check(r);
  };
  const setAll = (closed: boolean) => setShut(Object.fromEntries(nodeKeys(groups).map((k) => [k, closed])));
  const refresh = () => { setBusy("refresh"); setTimeout(() => { setBusy(null); t.toast(`Refreshed changes on ${branch}`); }, 500); };

  const bar = (
    <div className="td-vcs-bar">
      <span className="td-vcs-tools" role="toolbar" aria-label="Changes actions">
        <button aria-label="Refresh" data-tip="Refresh" disabled={!!busy} data-reason="Already running" onClick={refresh}><RefreshCw className={cx(busy === "refresh" && "td-spin")} /></button>
        <button aria-label="Roll back" data-tip="Roll back" disabled={!!rb.reason} data-reason={rb.reason ?? undefined} aria-describedby="td-vcs-rb-why" onClick={() => setAsk(rb.paths)}><Undo2 /></button>
        <button aria-label="Show diff" data-tip="Show diff" disabled={!selFile} data-reason="Select a file to show its diff" onClick={() => selFile && onOpen(selFile.path)}><FileDiff /></button>
        <span className="td-vcs-sep" aria-hidden />
        {anyChangeOpen(groups, shut, byDir)
          ? <button aria-label="Collapse all" data-tip="Collapse all" disabled={!ch.length} data-reason="No changes" onClick={() => setAll(true)}><FoldVertical /></button>
          : <button aria-label="Expand all" data-tip="Expand all" disabled={!ch.length} data-reason="No changes" onClick={() => setAll(false)}><UnfoldVertical /></button>}
        <button aria-label="Group by directory" data-tip="Group by directory" aria-pressed={byDir} onClick={() => setByDir(!byDir)}><FolderTree /></button>
      </span>
      <span className="td-vcs-branch" title={`${branch}${ahead ? `, ${plural(ahead, "commit")} ahead of origin/${branch}` : ""}`}>
        <GitBranch aria-hidden /><span className="td-vcs-bname">{branch}</span>
        {ahead > 0 && <span className="td-vcs-ahead" aria-label={`${plural(ahead, "commit")} ahead of origin/${branch}`}>↑{ahead}</span>}
      </span>
      <span id="td-vcs-rb-why" className="sr-only">{rb.reason ?? ""}</span>
    </div>);
  if (!ch.length) return (<div className="td-vcs">{bar}<div className="td-empty"><strong>Working tree clean</strong>No changes on {branch}{(t.committed[p.id] ?? []).length ? " since your last commit" : ""}.{ahead > 0 && <button className="td-empty-btn" disabled={busy === "push"} onClick={() => push(ahead)}>Push {plural(ahead, "commit")}</button>}</div></div>);

  return (<div className="td-vcs">
    {bar}
    <div ref={list} className="td-vcs-tree" role="tree" aria-label={`Changes in ${p.name}`}>
      {rows.map((r, i) => {
        const e = r.kind === "file" ? (includable(r.change!) ? [r.change!.path] : []) : eligible(r);
        const state = checkState(e, included); const c = r.change;
        const status = c ? VCS_STATUS[c.status] : null;
        const dir = c ? c.path.split("/").slice(0, -1).join("/") : "";
        const label = r.kind === "group" ? `${r.label}, ${plural(r.paths.length, "file")}`
          : r.kind === "dir" ? `${r.label}, ${plural(r.paths.length, "file")}`
          : `${r.label}, ${c!.from ? `Renamed from ${c!.from}` : VCS_WORD[status!]}${!byDir && dir ? `, in ${dir}` : ""}`;
        const why = e.length ? undefined : "Resolve the conflict markers first";
        return (<div key={r.key} role="treeitem" aria-level={r.depth + 1} aria-expanded={r.kind === "file" ? undefined : r.open} aria-selected={sel === r.key}
          aria-checked={state === "mixed" ? "mixed" : state === "on"} aria-label={label} tabIndex={(sel !== null && rows.some((x) => x.key === sel) ? sel === r.key : i === 0) ? 0 : -1}
          className={cx("td-vcs-row", `k-${r.kind}`, sel === r.key && "selected", c && active === c.path && "is-open")} style={{ paddingLeft: 4 + r.depth * 18 }}
          title={c ? (c.from ? `${c.from} → ${c.path}` : c.path) : undefined}
          onClick={() => { setSel(r.key); if (c && t.device === "mobile") onOpen(c.path); }}
          onDoubleClick={() => { if (c) onOpen(c.path); else toggleNode(r); }} onKeyDown={(ev) => key(ev, i)}>
          {r.kind === "file" ? <span className="td-vcs-chev" aria-hidden /> : <span className="td-vcs-chev" aria-hidden onClick={(ev) => { ev.stopPropagation(); setSel(r.key); toggleNode(r); }}><ChevronRight className={cx(r.open && "open")} /></span>}
          <input type="checkbox" tabIndex={-1} checked={state === "on"} disabled={!e.length} data-reason={why} title={why}
            ref={(el) => { if (el) el.indeterminate = state === "mixed"; }} aria-label={`Include ${r.kind === "file" ? r.label : r.label} in the commit`}
            onMouseDown={(ev) => ev.preventDefault()} onClick={(ev) => ev.stopPropagation()} onChange={() => { setSel(r.key); check(r); }} />
          {r.kind === "group" ? <><span className={cx("td-vcs-gname", `vg-${r.group}`)}>{r.label}</span><span className="td-vcs-meta">{plural(r.paths.length, "file")}</span></>
            : r.kind === "dir" ? <><Folder className="td-folder" /><span className="td-vcs-name td-vcs-dirname">{r.label}</span><span className="td-vcs-meta">{plural(r.paths.length, "file")}</span></>
            : <><FileIcon name={r.label} /><span className={cx("td-vcs-name", vcsClass(status))}>{r.label}</span>{!byDir && dir && <span className="td-vcs-meta">{dir}</span>}</>}
        </div>);
      })}
    </div>
    <div className="td-vcs-commit">
      <div className="td-vcs-opts">
        <label className="td-vcs-amend"><input type="checkbox" checked={amend} onChange={() => { const on = !amend; setAmend(on); if (on && !msg.trim()) setMsg(prefill); if (!on && msg === prefill) setMsg(""); }} />Amend</label>
        <span className="td-vcs-count" aria-live="polite">{included.length ? `${plural(included.length, "file")} included` : "No files included"}</span>
      </div>
      <textarea className="td-vcs-msg" aria-label={`Commit message for ${branch}`} placeholder="Commit message" rows={4} spellCheck value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !err) { e.preventDefault(); commit(false); } }} />
      <div className="td-vcs-actions">
        <button className="td-primary" disabled={!!err || busy === "push"} data-reason={err ?? undefined} aria-describedby={err ? "td-vcs-why" : undefined} aria-keyshortcuts="Control+Enter" data-kbd="Ctrl+Enter" data-tip={amend ? "Amend the last commit" : "Commit"} onClick={() => commit(false)}>Commit</button>
        <button className="td-vcs-secondary" disabled={!!pushErr || busy === "push"} data-reason={pushErr ?? undefined} aria-describedby={pushErr ? "td-vcs-push-why" : undefined} data-tip={amend ? "Amend, then push" : "Commit, then push"} onClick={() => commit(true)}>Commit and Push…</button>
      </div>
      <span id="td-vcs-why" className="sr-only">{err ?? ""}</span><span id="td-vcs-push-why" className="sr-only">{pushErr ?? ""}</span>
      {busy === "push" && <div className="td-vcs-status" role="status"><RefreshCw className="td-spin" aria-hidden />Pushing to origin/{branch}…</div>}
    </div>
    {ask && createPortal(<Dialog size="sm" title={`Roll back ${plural(ask.length, "file")}?`} description={`${h.kind === "local" ? "This computer" : h.name}: ${p.path}`} onClose={() => setAsk(null)}
      footer={<><button data-autofocus onClick={() => setAsk(null)}>Cancel</button><button className="td-danger" onClick={() => rollback(ask)}>Roll back</button></>}>
      <p>Local changes in these files are lost. They return to the version in HEAD on {branch}.</p>
      <ul className="td-vcs-ask">{ask.map((x) => { const c = ch.find((y) => y.path === x); return <li key={x}><FileIcon name={baseName(x)} /><span className={vcsClass(c ? VCS_STATUS[c.status] : null)}>{baseName(x)}</span><span className="td-vcs-meta">{x.split("/").slice(0, -1).join("/")}</span></li>; })}</ul>
    </Dialog>, document.querySelector(".tm.td-app, .tm.td-mobile-page") ?? document.body)}
  </div>);

  function rollback(paths: string[]) {
    t.setReverted((m) => ({ ...m, [p.id]: [...new Set([...(m[p.id] ?? []), ...paths])] })); setInc(paths, false); setAsk(null); setSel(null);
    t.toast(`Rolled back ${plural(paths.length, "file")} on ${branch}`);
  }
  function push(n: number) {
    setBusy("push");
    setTimeout(() => { setBusy(null); t.setAhead((m) => ({ ...m, [p.id]: 0 })); t.toast(`Pushed ${plural(n, "commit")} to origin/${branch}`); }, 900);
  }
  function commit(andPush: boolean) {
    if (andPush ? pushErr : err) return;
    const n = included.length; const first = msg.trim().split("\n")[0]; const next = amend ? Math.max(ahead, 1) : ahead + 1;
    t.setCommitted((m) => ({ ...m, [p.id]: [...(m[p.id] ?? []), ...included] }));
    t.setStaged((m) => { const { [p.id]: _x, ...rest } = m; return rest; });
    t.setLastCommit((m) => ({ ...m, [p.id]: msg.trim() })); t.setAhead((m) => ({ ...m, [p.id]: next }));
    setMsg(""); setAmend(false); setSel(null);
    if (andPush) push(next);
    else t.toast(amend ? `Amended the last commit on ${branch} with ${plural(n, "file")}: “${first}”` : `Committed ${plural(n, "file")} to ${branch}: “${first}”`);
  }
}

/* ---------- Diff tab: one per file, opened from Changes or the tree ---------- */
export function DiffTab({ file }: { file: string }) {
  const t = useTau(); const p = t.project; const h = t.hosts.find((x) => x.id === p.hostId)!;
  const ch = useChanges(p.id).find((c) => c.path === file); const node = t.projTrees[p.id] ? find(t.projTrees[p.id]!, file) : null; const crumbs = file.split("/");
  return (<section className="td-document td-diff-tab" aria-label={`Diff: ${file}`}>
    <div className="td-doc-head">
      <nav className="td-doc-crumbs" aria-label="File location"><span>{h.kind === "local" ? "This computer" : h.name}</span><ChevronRight /><span>{p.name}</span>{crumbs.map((c, i) => <span key={i} className={cx(i === crumbs.length - 1 && "cur")}><ChevronRight />{c}</span>)}</nav>
      <span className="td-doc-state"><span className="td-dim">Working tree ↔ HEAD</span>{ch && <> <span className="td-green">+{ch.add}</span> <span className="td-red">−{ch.del}</span></>}</span>
      <span className="td-doc-acts">{node && !node.dir && <button onClick={() => t.openFile(file, { keep: true })}>Open file</button>}</span>
    </div>
    <div className="td-doc-body"><DiffView file={file} /></div>
  </section>);
}

/* ---------- Diff ---------- */
function Code({ text, e }: { text: string; e: string }) { const rules = rulesFor(e === "Makefile" ? "Makefile" : `f.${e}`); return <>{highlightLine(text, rules).map((k, i) => (k.k === "txt" ? k.t : <span key={i} className={`s-${k.k}`}>{k.t}</span>))}</>; }
export function DiffView({ file }: { file: string }) {
  const t = useTau(); const c = useChanges(t.project.id).find((x) => x.path === file);
  const ref = useRef<HTMLDivElement>(null); const [wide, setWide] = useState(true);
  useLayoutEffect(() => { const n = ref.current; if (!n) return; const f = () => setWide(n.clientWidth >= 760); f(); const ro = new ResizeObserver(f); ro.observe(n); return () => ro.disconnect(); }, []);
  const e = ext(baseName(file));
  if (!c) return <div ref={ref} className="td-diff"><div className="td-empty"><strong>No changes in {baseName(file)}</strong>It matches HEAD{(t.committed[t.project.id] ?? []).includes(file) ? " after your commit" : (t.reverted[t.project.id] ?? []).includes(file) ? " after roll back" : ""}.</div></div>;
  const sign = (l?: DLine) => (l?.k === "add" ? "+" : l?.k === "del" ? "−" : " ");
  return (<div ref={ref} className={cx("td-diff2", wide ? "side" : "inline")} aria-label={`Diff of ${file}, ${wide ? "side by side" : "inline"}`}>
    {c.status === "U" && <div className="td-diff-note td-red" role="alert"><AlertTriangle /> Conflict: both branches changed this file. Edit it to remove the markers, then stage.</div>}
    {wide ? sideBySide(c.diff).map((r, i) => r.hunk ? <div key={i} className="td-dl hunk">{r.hunk}</div> : (
      <div key={i} className="td-dl2">
        <div className={cx("td-dl", r.l?.k === "del" && "del", !r.l && "blank")}><i>{r.l?.o ?? ""}</i><b>{r.l ? sign(r.l.k === "ctx" ? undefined : r.l) : ""}</b><span>{r.l ? <Code text={r.l.t} e={e} /> : null}</span></div>
        <div className={cx("td-dl", r.r?.k === "add" && "add", !r.r && "blank")}><i>{r.r?.n ?? ""}</i><b>{r.r ? sign(r.r.k === "ctx" ? undefined : r.r) : ""}</b><span>{r.r ? <Code text={r.r.t} e={e} /> : null}</span></div>
      </div>))
      : c.diff.map((l, i) => l.k === "hunk" ? <div key={i} className="td-dl hunk">{l.t}</div> : <div key={i} className={cx("td-dl", l.k)}><i>{l.o ?? ""}</i><i>{l.n ?? ""}</i><b>{sign(l)}</b><span><Code text={l.t} e={e} /></span></div>)}
  </div>);
}

/* ---------- Editor: the body of a file tab ---------- */
type Tau = ReturnType<typeof useTau>;
const hostLabel = (h: Tau["host"]) => (h.kind === "local" ? "This computer" : h.name);
/** Writes a file's edits through the mock host. Returns true when the file saved; a failed save keeps the edits with the error. */
function saveFile(t: Tau, pid: string, file: string, quiet = false): boolean {
  const key = docKey(pid, file); const edit = t.edits[key];
  const h = t.hosts.find((x) => x.id === t.projects.find((y) => y.id === pid)?.hostId) ?? t.host;
  const node = find(t.projTrees[pid] ?? [], file);
  if (!edit || node?.readonly) return false;
  const r = trySave(edit, saveDenied[key]);
  t.setEdits((m) => ({ ...m, [key]: r.edit }));
  if (r.saved === undefined) return false;
  t.setSavedText((m) => ({ ...m, [key]: r.saved! })); t.setEdits((m) => { const { [key]: _x, ...rest } = m; return rest; });
  if (!quiet) t.toast(`Saved ${baseName(file)} on ${hostLabel(h)}`);
  return true;
}

/** The editor inside a file tab: breadcrumbs, save state, Reveal in tree, View diff and Save. The tab closes it. */
export function FileView({ tab }: { tab: Tab }) {
  const t = useTau(); const p = t.projects.find((x) => x.id === tab.projectId) ?? t.project; const h = t.hosts.find((x) => x.id === p.hostId) ?? t.host;
  const file = tab.filePath ?? ""; const key = docKey(p.id, file);
  const root = t.projTrees[p.id] ?? []; const node = find(root, file);
  const saved = t.savedText[key] ?? textOf(file) ?? "";
  const edit = t.edits[key]; const text = edit?.text ?? saved; const dirty = isDirty(edit, saved);
  const ro = node?.readonly; const unknown = textOf(file) === null && !(key in t.savedText);
  const [saveAs, setSaveAs] = useState<string | null>(null);
  const pre = useRef<HTMLPreElement>(null); const gut = useRef<HTMLDivElement>(null);
  const marks = useMarks(p.id); const changed = !!marks[file];
  // Auto save after a pause in typing. Never on production hosts or read-only files, and it stops after a failed save.
  const auto = prefValue<string>(t.prefs, "files.autoSave") !== "off" && !ro && h.env !== "production";
  const [savedAt, setSavedAt] = useState<string | null>(null); const [caret, setCaret] = useState({ ln: 1, col: 1 });
  const save = (quiet = false) => { const ok = saveFile(t, p.id, file, quiet); if (ok) setSavedAt(new Date().toTimeString().slice(0, 5)); return ok; };
  const saveRef = useRef(save); saveRef.current = save;
  useEffect(() => {
    if (!auto || !dirty || edit?.error) return;
    const id = setTimeout(() => saveRef.current(true), 900); return () => clearTimeout(id);
  }, [auto, dirty, edit?.text, edit?.error]);
  // Switching to another tab before the pause ends still auto saves, so a background tab never holds edits by accident.
  const pending = useRef(false); pending.current = auto && dirty && !edit?.error;
  useEffect(() => () => { if (pending.current) saveRef.current(true); }, []);
  const e = ext(baseName(file)); const lines = text.split("\n");
  /** Typing keeps a preview tab. */
  const setText = (next: string, keepError = false) => { if (tab.transient) t.keepTab(tab.id); t.setEdits((m) => ({ ...m, [key]: { text: next, ...(keepError && m[key]?.error ? { error: m[key]!.error } : {}) } })); };
  const doSaveAs = () => {
    if (saveAs === null || !edit) return;
    const dir = file.split("/").slice(0, -1).join("/"); const err = nameError(listAt(root, dir), saveAs.trim()); if (err) return;
    const np = dir ? `${dir}/${saveAs.trim()}` : saveAs.trim(); const nk = docKey(p.id, np);
    t.setProjTrees((m) => ({ ...m, [p.id]: addNode(m[p.id]!, dir, { name: saveAs.trim() }) }));
    t.setSavedText((m) => ({ ...m, [nk]: edit.text })); t.setEdits((m) => { const { [key]: _x, ...rest } = m; return rest; });
    t.retargetFile(tab.id, np); setSaveAs(null); t.toast(`Saved as ${saveAs.trim()} on ${h.name}`);
  };
  const onKey = (ev: React.KeyboardEvent) => {
    if (matchShortcut(ev, t.platform) === "save") { ev.preventDefault(); ev.stopPropagation(); save(); }
  };
  const crumbs = file.split("/");
  const saveErr = edit?.error; const saveAsErr = saveAs !== null ? nameError(listAt(root, file.split("/").slice(0, -1).join("/")), saveAs.trim()) : null;
  return (
    <section className="td-document" aria-label={`Editor: ${file}`} onKeyDown={onKey}>
      <div className="td-doc-head">
        <nav className="td-doc-crumbs" aria-label="File location"><span>{hostLabel(h)}</span><ChevronRight /><span>{p.name}</span>{crumbs.map((c, i) => <span key={i} className={cx(i === crumbs.length - 1 && "cur")}><ChevronRight />{c}</span>)}</nav>
        <span className="td-doc-state">{unknown && !ro ? null
          : ro ? <span className="td-pill">Read-only</span>
          : saveErr ? <span className="td-pill err"><AlertTriangle />Not saved</span>
          : dirty ? (auto ? <span className="td-pill busy"><RefreshCw className="td-spin" />Saving</span> : <span className="td-pill warn"><span className="td-unsaved" aria-hidden />Unsaved</span>)
          : <span className="td-pill ok" data-tip={auto ? "Auto save is on" : undefined}><CircleCheck />{savedAt ? `Saved ${savedAt}` : "Saved"}</span>}
          {!ro && h.env === "production" && <span className="td-pill prod" data-tip="Production hosts never auto save">Manual save</span>}</span>
        <span className="td-doc-acts">
          <button aria-label="Reveal in tree" data-tip="Reveal in tree" onClick={() => { t.setInspector("Files"); t.setInspectorOpen(true); setTimeout(() => window.dispatchEvent(new CustomEvent("tau:reveal-file", { detail: file })), 30); }}><LocateFixed /></button>
          {changed && <button className="td-doc-diff" onClick={() => t.openDiff(file, p.id)}><FileDiff />View diff</button>}
          {!ro && !unknown && !auto && <button className="td-primary" disabled={!dirty} data-reason="No unsaved changes" onClick={() => save()}>Save <kbd>{shortcutLabel("save", t.platform)}</kbd></button>}
        </span>
      </div>
      {ro && <div className="td-doc-banner" role="note"><AlertTriangle />{ro}</div>}
      {saveErr && <div className="td-doc-banner err td-doc-err" role="alert" data-full={saveErr}><AlertTriangle className="td-err-icon" aria-hidden /><span className="td-err-text"><span className="td-err-title">Couldn&apos;t save {baseName(file)}</span><span className="td-err-detail">{saveErrorCause(saveErr)}. Your edits are kept.</span></span>
        {saveAs === null ? <><button className="td-err-retry" onClick={() => save()}>Retry</button><button className="td-err-quiet" onClick={() => setSaveAs(`${baseName(file)}.vinh`)}>Save as…</button></>
          : <><input aria-label="Save as name" autoFocus value={saveAs} onChange={(ev) => setSaveAs(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") doSaveAs(); if (ev.key === "Escape") { ev.stopPropagation(); setSaveAs(null); } }} />{saveAsErr && <span className="td-field-err">{saveAsErr}</span>}<button className="td-primary" disabled={!!saveAsErr} onClick={doSaveAs}>Save</button><button onClick={() => setSaveAs(null)}>Cancel</button></>}
      </div>}
      {unknown && !ro ? <NoPreview icon={/\.(gz|tgz|zip|tar|7z|jar)$/i.test(file) ? <FileArchive /> : <File />} name={baseName(file)} kind={binaryKind(baseName(file))}
            text={`Tauminus shows text files only. Open a terminal on ${hostLabel(h)} to work with it.`} path={`${p.path}/${file}`} onTerminal={() => t.newShellTab(undefined, p.id)} onDownload={h.kind === "local" ? undefined : () => t.toast(`Downloading ${baseName(file)} from ${h.name} to Downloads`)} />
        : ro && /^id_/.test(baseName(file)) ? <NoPreview icon={<KeyRound />} name={baseName(file)} kind="Private key" text="Private key contents are never shown." path={`${p.path}/${file}`} />
        : (<div className="td-code">
          <div ref={gut} className="td-code-gutter" aria-hidden>{lines.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
          <div className="td-code-area">
            <pre ref={pre} aria-hidden className="td-code-hl">{lines.map((l, i) => <div key={i}><Code text={l || " "} e={e} /></div>)}</pre>
            {!ro && <textarea className="td-code-input" aria-label={`Edit ${file}`} spellCheck={false} value={text}
              onChange={(ev) => setText(ev.target.value, true)}
              onKeyDown={(ev) => {
                const el = ev.currentTarget; const unit = " ".repeat(Number(prefValue<string>(t.prefs, "files.tabSize") ?? "2") || 2);
                const put = (ins: string, caretAt: number, from = el.selectionStart, to = el.selectionEnd) => { const next = el.value.slice(0, from) + ins + el.value.slice(to); setText(next); requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = from + caretAt; }); };
                if (ev.key === "Enter" && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); const r = enterIndent(el.value, el.selectionStart, unit, languageOf(file)); put(r.insert, r.caret); }
                else if (ev.key === "Tab" && !ev.shiftKey && el.selectionStart === el.selectionEnd) { ev.preventDefault(); put(unit, unit.length); }
                else if (ev.key === "Tab" && ev.shiftKey) { ev.preventDefault(); const ls = el.value.lastIndexOf("\n", el.selectionStart - 1) + 1; const lead = /^ */.exec(el.value.slice(ls))![0].length; const n = Math.min(lead, unit.length); if (n) { const cur = el.selectionStart; put("", 0, ls, ls + n); requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = Math.max(ls, cur - n); }); } }
              }}
              onSelect={(ev) => { const el = ev.currentTarget; const before = el.value.slice(0, el.selectionStart); const ln = before.split("\n").length; setCaret({ ln, col: el.selectionStart - before.lastIndexOf("\n") }); }}
              onScroll={(ev) => { if (pre.current) { pre.current.scrollTop = ev.currentTarget.scrollTop; pre.current.scrollLeft = ev.currentTarget.scrollLeft; } if (gut.current) gut.current.scrollTop = ev.currentTarget.scrollTop; }} />}
          </div>
        </div>)}
      {!unknown && <div className="td-doc-status" aria-label="Editor status"><span>{languageOf(file)}</span><span>Ln {caret.ln}, Col {caret.col}</span><span>{lines.length} lines</span><span>Spaces: {prefValue<string>(t.prefs, "files.tabSize") ?? "2"}</span><span>UTF-8</span><span>LF</span>{auto && <span className="td-doc-status-auto">Auto save</span>}</div>}
    </section>
  );
}

/** Closing a file tab with unsaved edits: Save, Don't save or Cancel. A failed save keeps the tab open with the text. */
export function CloseFileDialog({ tabId, onClose }: { tabId: string; onClose: () => void }) {
  const t = useTau();
  const tab = Object.values(t.tabs).flat().find((x) => x.id === tabId);
  if (!tab || tab.type !== "file" || !tab.filePath) return null;
  const file = tab.filePath; const p = t.projects.find((x) => x.id === tab.projectId); const h = p && t.hosts.find((x) => x.id === p.hostId);
  const key = docKey(tab.projectId, file);
  const drop = () => { t.setEdits((m) => { const { [key]: _x, ...rest } = m; return rest; }); t.closeTab(tab.id, "end"); };
  const saveClose = () => { if (saveFile(t, tab.projectId, file)) t.closeTab(tab.id, "end"); else { onClose(); t.selectTab(tab.id); } };
  return (
    <Dialog size="sm" title={`Unsaved changes in ${baseName(file)}`} description={h ? `${hostLabel(h)}: ${file}` : file} onClose={onClose}
      footer={<><button data-autofocus onClick={onClose}>Cancel</button><button className="td-danger" onClick={drop}>Don&apos;t save</button><button className="td-primary" onClick={saveClose}>Save</button></>}>
      <p>Closing without saving drops your edits. If saving fails, the tab stays open with your text.</p>
    </Dialog>
  );
}

/** A file the editor cannot show: centred icon, name, kind, one line of why, and what to do instead. */
function NoPreview({ icon, name, kind, text, path, onTerminal, onDownload }: { icon: React.ReactNode; name: string; kind: string; text: string; path: string; onTerminal?: (() => void) | undefined; onDownload?: (() => void) | undefined }) {
  const t = useTau();
  return (<div className="td-doc-body td-nopreview-wrap"><div className="td-nopreview" role="note" aria-label={`${name}, ${kind}. ${text}`}>
    <span className="td-nopreview-icon" aria-hidden>{icon}</span>
    <strong>{name}</strong><span className="td-nopreview-kind">{kind}</span>
    <p>{text}</p>
    <span className="td-center-actions">
      {onTerminal && <button className="td-primary" onClick={onTerminal}><TerminalIcon /> Open in terminal</button>}
      {onDownload && <button onClick={onDownload}><Download /> Download</button>}
      <button onClick={() => (navigator.clipboard?.writeText(path) ?? Promise.reject()).then(() => t.toast("Copied path"), () => t.toast("Copy blocked by the browser"))}><Copy /> Copy path</button>
    </span>
  </div></div>);
}
