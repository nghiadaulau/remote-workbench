import { plural } from "./copy";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowLeft, ChevronRight, ChevronsDownUp, Eye, EyeOff, File, FileArchive, FileCode2, FileCog, FileJson, FileKey2, FileText, Folder, FolderOpen, GitBranch, GitCommitHorizontal, LocateFixed, Minus, FileDiff, CircleCheck, MoreHorizontal, Plus, RefreshCw, Search, X } from "./icons";
import { LOCAL_ID } from "./data";
import { fileChanges, gitMarks, saveDenied, textOf, type FileChange } from "./files-data";
import { GIT_WORD, addNode, changeGroups, baseName, closeGuard, commitCheck, find, flatten, isDirty, listAt, nameError, renameNode, revealPath, rootCrumbs, treeKey, sideBySide, toggleOpen, tokenize, trySave, type DLine, type FNode, type GitMark, type Row } from "./files-logic";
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

/** Project Git marks minus files committed in this session. */
export function useMarks(pid: string): Record<string, GitMark> {
  const t = useTau(); const done = t.committed[pid] ?? [];
  return useMemo(() => Object.fromEntries(Object.entries(gitMarks[pid] ?? {}).filter(([k]) => !done.includes(k))), [pid, done]);
}
export const docKey = (pid: string, path: string) => `${pid}:${path}`;
const hostPath = (root: string, path: string, win: boolean) => (win ? `${root}\\${path.replaceAll("/", "\\")}` : `${root.replace(/\/$/, "")}/${path}`);

export function GitBadge({ m }: { m: GitMark }) {
  return <em className={cx("td-git", `g-${m}`)} data-tip={GIT_WORD[m]} aria-label={GIT_WORD[m]}>{m}</em>;
}

/* ---------- File tree ---------- */
type Menu = { path: string; x: number; y: number } | null;
type Inline = { kind: "new-file" | "new-folder" | "rename"; dir: string; path?: string; value: string } | null;
export function FileTree({ onOpen }: { onOpen: (path: string) => void }) {
  const t = useTau(); const p = t.project; const h = t.hosts.find((x) => x.id === p.hostId)!;
  const root = t.projTrees[p.id]; const open = t.treeOpen[p.id] ?? []; const marks = useMarks(p.id);
  const [q, setQ] = useState(""); const [sel, setSel] = useState<string | null>(null); const [menu, setMenu] = useState<Menu>(null);
  const [inline, setInline] = useState<Inline>(null); const [listed, setListed] = useState("");
  const list = useRef<HTMLDivElement>(null);
  const win = h.os.toLowerCase().includes("windows");
  const rows = useMemo(() => (root ? flatten(root, open, { showHidden: t.showHidden, filter: q, marks }) : []), [root, open, t.showHidden, q, marks]);
  const openPath = t.doc?.mode === "file" ? t.doc.file : null;
  const setOpen = (fn: (o: string[]) => string[]) => t.setTreeOpen((m) => ({ ...m, [p.id]: fn(m[p.id] ?? []) }));
  const fsKey = (path: string) => `${p.id}:${path}`;
  const toggle = (r: Row) => {
    if (!r.node.dir) return;
    if (!r.open && r.node.load && t.folderState[fsKey(r.path)] !== "ok") { t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "loading" })); setTimeout(() => t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "ok" })), 700); }
    setOpen((o) => toggleOpen(o, r.path));
  };
  // Reveal in tree: requested by the editor.
  useEffect(() => {
    const on = (e: Event) => { const path = (e as CustomEvent<string>).detail; setQ(""); setOpen((o) => revealPath(o, path)); setSel(path); setTimeout(() => list.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)?.scrollIntoView({ block: "nearest" }), 30); };
    window.addEventListener("tau:reveal-file", on); return () => window.removeEventListener("tau:reveal-file", on);
  }, [p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const focusRow = (i: number) => { const el = list.current?.querySelectorAll<HTMLElement>(".td-tree-row")[i]; el?.focus(); if (rows[i]) setSel(rows[i]!.path); };
  const key = (e: React.KeyboardEvent, i: number) => {
    const r = rows[i]!; const a = treeKey(rows, i, e.key);
    if (a) { e.preventDefault(); if (a.kind === "focus") focusRow(a.i); else if (a.kind === "toggle") toggle(rows[a.i]!); else onOpen(rows[a.i]!.path); }
    else if ([ "ArrowRight", "ArrowLeft"].includes(e.key)) e.preventDefault();
    else if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) { e.preventDefault(); const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); setMenu({ path: r.path, x: b.left + 24, y: b.bottom }); }
    else if (e.key === "F2") { e.preventDefault(); setInline({ kind: "rename", dir: r.path.split("/").slice(0, -1).join("/"), path: r.path, value: r.name }); }
  };
  if (h.status !== "connected") return (<><TreeHead listed={listed} /><div className="td-empty"><strong>{h.name} is {h.status === "offline" ? "offline" : "reconnecting"}</strong>File listing needs a connection; nothing was cached for {p.path}.<button className="td-empty-btn" onClick={() => t.reconnect(h.id)}>Reconnect</button></div></>);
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
  const inlineRow = (depth: number) => inline && (
    <div className="td-tree-inline" style={{ paddingLeft: 8 + depth * 14 + 18 }}>
      {inline.kind === "new-folder" ? <Folder /> : <FileIcon name={inline.value} />}
      <input autoFocus aria-label={inline.kind === "rename" ? "New name" : inline.kind === "new-folder" ? "Folder name" : "File name"} aria-invalid={!!inlineErr && !!inline.value} value={inline.value} onChange={(e) => setInline({ ...inline, value: e.target.value })}
        onKeyDown={(e) => { if (e.key === "Enter") commitInline(); if (e.key === "Escape") { e.stopPropagation(); setInline(null); } }} onBlur={() => { if (!inline.value.trim()) setInline(null); }} />
      {inlineErr && inline.value && <span className="td-field-err">{inlineErr}</span>}
    </div>);
  return (<div className="td-tree-wrap">
    <TreeHead listed={listed} tools={<>
      <button aria-label="Refresh" data-tip="Refresh listing" onClick={() => { setListed("Listing…"); setTimeout(() => setListed(`Listed just now, ${rows.length} visible`), 500); }}><RefreshCw /></button>
      <button aria-label="Collapse all folders" data-tip="Collapse all" onClick={() => setOpen(() => [])}><ChevronsDownUp /></button>
      <button aria-label={t.showHidden ? "Hide hidden files" : "Show hidden files"} aria-pressed={t.showHidden} data-tip={t.showHidden ? "Hide hidden files" : "Show hidden files"} onClick={() => t.setShowHidden(!t.showHidden)}>{t.showHidden ? <Eye /> : <EyeOff />}</button>
    </>} />
    <div className="td-tree-tools">
      <label className="td-search"><Search /><input aria-label={`Filter files in ${p.name}`} placeholder="Filter files" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape" && q) { e.stopPropagation(); setQ(""); } }} /></label>
    </div>
    <div ref={list} className="td-tree" role="tree" aria-label={`Files in ${p.name}`}>
      {inline && !inline.dir && inline.kind !== "rename" && inlineRow(0)}
      {!rows.length && <div className="td-tree-note">{q ? `No file matches “${q}”.` : "Empty folder. Create a file from the menu."}</div>}
      {rows.map((r, i) => {
        const st = t.folderState[fsKey(r.path)]; const mark = marks[r.path]; const dirty = isDirty(t.edits[docKey(p.id, r.path)], t.savedText[docKey(p.id, r.path)] ?? textOf(r.path) ?? "");
        const guides = Array.from({ length: r.depth }, (_, k) => <span key={k} className="td-tg" style={{ left: 14 + k * 14 }} aria-hidden />);
        const isRename = inline?.kind === "rename" && inline.path === r.path;
        return (<div key={r.path} className="td-tree-item">
          {isRename ? inlineRow(r.depth) : <div role="treeitem" aria-level={r.depth + 1} aria-expanded={r.node.dir ? r.open : undefined} aria-selected={sel === r.path} data-path={r.path} tabIndex={(sel ? sel === r.path : i === 0) ? 0 : -1}
            className={cx("td-tree-row", sel === r.path && "selected", openPath === r.path && "is-open", r.node.hidden && "hidden-file")} style={{ paddingLeft: 8 + r.depth * 14 }} title={r.name}
            onClick={() => { setSel(r.path); if (r.node.dir) toggle(r); else onOpen(r.path); }} onKeyDown={(e) => key(e, i)}
            onContextMenu={(e) => { e.preventDefault(); setSel(r.path); setMenu({ path: r.path, x: e.clientX, y: e.clientY }); }}>
            {guides}
            <span className="td-tree-chev" aria-hidden>{r.node.dir ? <ChevronRight className={cx(r.open && "open")} /> : null}</span>
            {r.node.dir ? (r.open ? <FolderOpen className="td-folder open" /> : <Folder className="td-folder" />) : <FileIcon name={r.name} />}
            <span className={cx("td-tree-name", mark && `n-${mark}`, !mark && r.node.dir && r.agg > 0 && "n-dir")}>{r.name}</span>
            {dirty && <span className="td-unsaved" aria-label="Unsaved changes" data-tip="Unsaved changes" />}
            {mark ? <GitBadge m={mark} /> : r.node.dir && r.agg > 0 ? <span className="td-git-agg" data-tip={`${plural(r.agg, "changed file")} inside`} aria-label={`${r.agg} changed files inside`}>{r.agg}</span> : null}
            <button className="td-tree-more" tabIndex={-1} aria-label={`More actions for ${r.name}`} onClick={(e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); setMenu({ path: r.path, x: b.left, y: b.bottom }); }}><MoreHorizontal /></button>
          </div>}
          {r.node.dir && r.open && !q && (st === "loading" ? <div className="td-tree-note" style={{ paddingLeft: 8 + (r.depth + 1) * 14 + 18 }} role="status">Loading…</div>
            : r.node.load === "denied" ? <div className="td-tree-note err" style={{ paddingLeft: 8 + (r.depth + 1) * 14 + 18 }} role="alert"><AlertTriangle /><span>{r.node.error}</span><button onClick={() => { t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "loading" })); setTimeout(() => { t.setFolderState((m) => ({ ...m, [fsKey(r.path)]: "ok" })); t.toast(`Still denied: ${r.name}. Check permissions on ${h.name}.`); }, 700); }}>Retry</button></div>
            : !(r.node.children ?? []).filter((c) => t.showHidden || !c.hidden).length && !(inline && inline.dir === r.path) ? <div className="td-tree-note" style={{ paddingLeft: 8 + (r.depth + 1) * 14 + 18 }}>Empty folder</div> : null)}
          {inline && inline.kind !== "rename" && inline.dir === r.path && r.open && inlineRow(r.depth + 1)}
        </div>);
      })}
    </div>
    {menu && <TreeMenu menu={menu} root={root} win={win} onClose={() => setMenu(null)} onOpen={onOpen}
      onNew={(kind) => { const n = find(root, menu.path); const dir = n?.dir ? menu.path : menu.path.split("/").slice(0, -1).join("/"); if (dir) setOpen((o) => revealPath([...o, dir], `${dir}/x`)); setInline({ kind, dir, value: "" }); }}
      onRename={() => setInline({ kind: "rename", dir: menu.path.split("/").slice(0, -1).join("/"), path: menu.path, value: baseName(menu.path) })} {...(marks[menu.path] ? { onDiff: () => { t.openDiff(menu.path); } } : {})} />}
  </div>);
}

function TreeHead({ listed, tools }: { listed: string; tools?: React.ReactNode }) {
  const t = useTau(); const p = t.project;
  const h = t.hosts.find((x) => x.id === p.hostId); const segs = rootCrumbs(p.path);
  return (<div className="td-tree-head td-fh">
    <div className="td-fh-row">
      <nav className="td-tree-crumbs td-fh-path" aria-label="Current folder" title={`${h?.kind === "local" ? "This computer" : h?.name}: ${p.path}`}><span>{h?.kind === "local" ? "This computer" : h?.name}</span>{segs.map((c, i) => <span key={i} className={cx(i === segs.length - 1 && "cur")}><ChevronRight aria-hidden />{c}</span>)}</nav>
      {tools && <span className="td-fh-acts">{tools}</span>}
    </div>
    <div className="td-fh-meta">{p.branch ? <span className="td-fh-branch" title={p.branch}><GitBranch aria-hidden />{p.branch}</span> : <span>Not a repository</span>}{listed && <span role="status">{listed}</span>}</div>
  </div>);
}

function TreeMenu({ menu, root, win, onClose, onOpen, onNew, onRename, onDiff }: { menu: NonNullable<Menu>; root: FNode[]; win: boolean; onClose: () => void; onOpen: (p: string) => void; onNew: (k: "new-file" | "new-folder") => void; onRename: () => void; onDiff?: () => void }) {
  const t = useTau(); const p = t.project; const n = find(root, menu.path); const ref = useRef<HTMLDivElement>(null);
  const local = p.hostId === LOCAL_ID;
  useLayoutEffect(() => { ref.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus(); }, []);
  useEffect(() => { const d = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); }; window.addEventListener("mousedown", d); return () => window.removeEventListener("mousedown", d); }, [onClose]);
  const full = hostPath(p.path, menu.path, win);
  const items: [string, (() => void) | null, string?][] = [
    ...(n?.dir ? [] : [["Open", () => onOpen(menu.path)] as [string, () => void]]),
    ...(n?.dir || !onDiff ? [] : [["Open diff", onDiff] as [string, () => void]]),
    ["Copy path", () => { navigator.clipboard?.writeText(full).then(() => t.toast(`Copied ${full}`), () => t.toast("Copy blocked by the browser")); }],
    ["Reveal in File Explorer", null, local ? "Needs the desktop app; the browser prototype cannot open File Explorer" : "Remote file. Use Copy path."],
    ["New file", () => onNew("new-file")], ["New folder", () => onNew("new-folder")],
    ["Rename", onRename],
  ];
  const keys = (e: React.KeyboardEvent) => {
    const els = Array.from(ref.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []); const i = els.indexOf(document.activeElement as HTMLElement);
    if (e.key === "ArrowDown") { e.preventDefault(); els[(i + 1) % els.length]?.focus(); }
    if (e.key === "ArrowUp") { e.preventDefault(); els[(i - 1 + els.length) % els.length]?.focus(); }
    if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); onClose(); (document.querySelector(`[data-path="${CSS.escape(menu.path)}"]`) as HTMLElement | null)?.focus(); }
  };
  return createPortal(<div className="tm td-menu-layer"><div ref={ref} className="td-ctx-menu" role="menu" aria-label={`Actions for ${baseName(menu.path)}`} style={{ left: Math.min(menu.x, window.innerWidth - 230), top: Math.min(menu.y, window.innerHeight - 260) }} onKeyDown={keys}>
    {items.map(([l, fn, why]) => <button key={l} role="menuitem" disabled={!fn} data-reason={why} onClick={() => { fn?.(); onClose(); }}>{l}{why && <small>{why}</small>}</button>)}
  </div></div>, document.querySelector(".tm.td-app, .tm.td-mobile-page") ?? document.body);
}

/* ---------- Changes ---------- */
export function useChanges(pid: string): FileChange[] { const t = useTau(); const done = t.committed[pid] ?? []; return (fileChanges[pid] ?? []).filter((c) => !done.includes(c.path)); }
export function ChangesPanel({ onOpen }: { onOpen: (path: string) => void }) {
  const t = useTau(); const p = t.project; const ch = useChanges(p.id); const staged = t.staged[p.id] ?? [];
  const [msg, setMsg] = useState(""); const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  if (!p.branch) return <div className="td-empty"><strong>Not a Git repository</strong>{p.path} works as a plain folder. Files are in the Files tab.</div>;
  if (!ch.length) return <div className="td-empty"><strong>Working tree clean</strong>No changes on {p.branch}{(t.committed[p.id] ?? []).length ? " since your last commit" : ""}.</div>;
  const setSt = (fn: (s: string[]) => string[]) => t.setStaged((m) => ({ ...m, [p.id]: fn(m[p.id] ?? []) }));
  const err = commitCheck(staged, msg); const add = ch.reduce((a, c) => a + c.add, 0), del = ch.reduce((a, c) => a + c.del, 0);
  const active = t.tab?.type === "diff" ? t.tab.diffFile ?? null : null;
  const groups = changeGroups(ch, staged);
  const stageable = (c: FileChange) => c.status !== "U";
  const setMany = (paths: string[], on: boolean) => setSt((s) => (on ? [...new Set([...s, ...paths])] : s.filter((x) => !paths.includes(x))));
  return (<div className="td-changes td-ch">
    <div className="td-ch-head">
      <strong>Changes</strong>
      <span className="td-ch-tools">
        <button aria-label="Stage all" data-tip="Stage all" disabled={ch.filter(stageable).every((c) => staged.includes(c.path))} onClick={() => setMany(ch.filter(stageable).map((c) => c.path), true)}><Plus /></button>
        <button aria-label="Unstage all" data-tip="Unstage all" disabled={!staged.length} onClick={() => setSt(() => [])}><Minus /></button>
        <button aria-label="Refresh" data-tip="Refresh" onClick={() => t.toast(`Refreshed changes on ${p.branch}`)}><RefreshCw /></button>
      </span>
    </div>
    <div className="td-ch-sum"><span className="td-tree-branch"><GitBranch />{p.branch}</span><span>{plural(ch.length, "file")} changed</span><span className="td-ch-n"><span className="td-green">+{add}</span><span className="td-red">−{del}</span></span></div>
    <div className="td-changes-list td-ch-list">
      {groups.map((g) => {
        const k = `${p.id}:${g.id}`; const shut = !!collapsed[k];
        const can = g.items.filter(stageable); const on = can.filter((c) => staged.includes(c.path)).length;
        return (<section key={g.id} className={cx("td-ch-group", `cg-${g.id}`)} aria-label={`${g.label}, ${g.items.length}`}>
          <div className="td-ch-ghead">
            <button className="td-ch-gtoggle" aria-expanded={!shut} onClick={() => setCollapsed((m) => ({ ...m, [k]: !shut }))}><ChevronRight className={cx(!shut && "open")} /><span>{g.label}</span><span className="td-ch-count">{g.items.length}</span></button>
            {g.id !== "conflicts" && <input type="checkbox" aria-label={on === can.length ? `Unstage all ${g.label}` : `Stage all ${g.label}`} checked={can.length > 0 && on === can.length} ref={(el) => { if (el) el.indeterminate = on > 0 && on < can.length; }} onChange={() => setMany(can.map((c) => c.path), on !== can.length)} />}
            <span className="td-ch-n">{g.add > 0 && <span className="td-green">+{g.add}</span>}{g.del > 0 && <span className="td-red">−{g.del}</span>}</span>
          </div>
          {!shut && g.items.map((c) => { const st = staged.includes(c.path); const dir = c.path.split("/").slice(0, -1).join("/");
            return (<div key={c.path} className={cx("td-change-row", "td-ch-row", active === c.path && "selected")}>
              <button className="td-change-open" onClick={() => onOpen(c.path)} title={c.from ? `${c.from} → ${c.path}` : c.path}>
                <FileIcon name={baseName(c.path)} /><span className={cx("td-ch-name", `n-${g.id === "unversioned" ? "new" : c.status}`)}>{baseName(c.path)}</span><small className="td-ch-dir">{c.from ? `from ${baseName(c.from)} ` : ""}{dir}</small>
                <span className="td-ch-n">{c.add > 0 && <span className="td-green">+{c.add}</span>}{c.del > 0 && <span className="td-red">−{c.del}</span>}</span>
                {g.id === "unversioned" ? <em className="td-git g-new" data-tip="Unversioned" aria-label="Unversioned">?</em> : <GitBadge m={c.status} />}
              </button>
              {stageable(c) ? <input type="checkbox" checked={st} aria-label={st ? `Unstage ${c.path}` : `Stage ${c.path}`} title={st ? "Unstage" : "Stage"} onChange={() => setMany([c.path], !st)} /> : <span className="td-ch-hint" data-tip="Resolve the conflict markers, then stage">Resolve</span>}
            </div>); })}
        </section>);
      })}
    </div>
    <div className="td-commit td-ch-commit">
      <textarea aria-label={`Commit message for ${p.branch}`} placeholder="Message" rows={2} value={msg} onChange={(e) => setMsg(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !err) commit(); }} />
      <button className="td-primary td-ch-commit-btn" disabled={!!err} data-reason={err ?? undefined} aria-keyshortcuts="Control+Enter" data-tip="Ctrl+Enter" onClick={commit}><GitCommitHorizontal />Commit{staged.length > 0 && <span className="td-ch-commit-n" aria-label={`${plural(staged.length, "staged file")}`}>{staged.length}</span>}</button>
    </div>
  </div>);
  function commit() {
    if (err) return;
    t.setCommitted((m) => ({ ...m, [p.id]: [...(m[p.id] ?? []), ...staged] })); setSt(() => []); setMsg("");
    t.toast(`Committed ${plural(staged.length, "file")} to ${p.branch}: “${msg.trim().split("\n")[0]}”`);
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
      <span className="td-doc-acts">{node && !node.dir && <button onClick={() => t.setDoc({ mode: "file", file })}>Open file</button>}</span>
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
  if (!c) return <div ref={ref} className="td-diff"><div className="td-empty"><strong>No changes in {baseName(file)}</strong>It matches HEAD{(t.committed[t.project.id] ?? []).includes(file) ? " after your commit" : ""}.</div></div>;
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

/* ---------- Editor and review (contextual view over the work area; never a tab) ---------- */
export function DocumentView() {
  const t = useTau(); const p = t.project; const h = t.host;
  const doc = t.doc; const file = doc?.file ?? ""; const key = docKey(p.id, file);
  const root = t.projTrees[p.id] ?? []; const node = find(root, file);
  const saved = t.savedText[key] ?? textOf(file) ?? "";
  const edit = t.edits[key]; const text = edit?.text ?? saved; const dirty = isDirty(edit, saved);
  const ro = node?.readonly; const unknown = textOf(file) === null && !(key in t.savedText);
  const [ask, setAsk] = useState(false); const [saveAs, setSaveAs] = useState<string | null>(null);
  const pre = useRef<HTMLPreElement>(null); const gut = useRef<HTMLDivElement>(null);
  const marks = useMarks(p.id); const changed = !!marks[file];
  // Auto save after a pause in typing. Never on production hosts or read-only files, and it stops after a failed save.
  const auto = prefValue<string>(t.prefs, "files.autoSave") !== "off" && !ro && h.env !== "production" && doc?.mode === "file";
  const [savedAt, setSavedAt] = useState<string | null>(null); const [caret, setCaret] = useState({ ln: 1, col: 1 });
  const saveRef = useRef<(quiet?: boolean) => boolean>(() => false);
  useEffect(() => {
    if (!auto || !dirty || edit?.error) return;
    const id = setTimeout(() => saveRef.current(true), 900); return () => clearTimeout(id);
  }, [auto, dirty, edit?.text, edit?.error]);
  if (!doc) return null;
  const e = ext(baseName(file)); const lines = text.split("\n");
  const leave = () => { t.setDoc(null); setTimeout(() => (document.querySelector(".td-pane.focused .td-terminal-input input, .td-terminal-input input") as HTMLInputElement | null)?.focus(), 30); };
  const close = () => (doc.mode === "file" && closeGuard(edit, saved) === "ask" ? setAsk(true) : leave());
  const save = (quiet = false) => {
    if (!edit || ro) return false;
    const r = trySave(edit, saveDenied[key]);
    t.setEdits((m) => ({ ...m, [key]: r.edit }));
    if (r.saved !== undefined) { t.setSavedText((m) => ({ ...m, [key]: r.saved! })); t.setEdits((m) => { const { [key]: _x, ...rest } = m; return rest; }); setSavedAt(new Date().toTimeString().slice(0, 5)); if (!quiet) t.toast(`Saved ${baseName(file)} on ${h.kind === "local" ? "This computer" : h.name}`); return true; }
    return false;
  };
  saveRef.current = save;
  const doSaveAs = () => {
    if (saveAs === null || !edit) return;
    const dir = file.split("/").slice(0, -1).join("/"); const err = nameError(listAt(root, dir), saveAs.trim()); if (err) return;
    const np = dir ? `${dir}/${saveAs.trim()}` : saveAs.trim(); const nk = docKey(p.id, np);
    t.setProjTrees((m) => ({ ...m, [p.id]: addNode(m[p.id]!, dir, { name: saveAs.trim() }) }));
    t.setSavedText((m) => ({ ...m, [nk]: edit.text })); t.setEdits((m) => { const { [key]: _x, ...rest } = m; return rest; });
    t.setDoc({ mode: "file", file: np }); setSaveAs(null); t.toast(`Saved as ${saveAs.trim()} on ${h.name}`);
  };
  const onKey = (ev: React.KeyboardEvent) => {
    if (matchShortcut(ev, t.platform) === "save") { ev.preventDefault(); ev.stopPropagation(); save(); }
    if (ev.key === "Escape" && !ask) { ev.stopPropagation(); close(); }
  };
  const crumbs = file.split("/");
  const saveErr = edit?.error; const saveAsErr = saveAs !== null ? nameError(listAt(root, file.split("/").slice(0, -1).join("/")), saveAs.trim()) : null;
  return (
    <section className="td-document" aria-label={doc.mode === "file" ? `Editor: ${file}` : `Review: ${file}`} onKeyDown={onKey}>
      <div className="td-doc-head">
        <button className="td-doc-back" onClick={close} aria-label="Back to terminal" data-tip="Back to terminal"><ArrowLeft /></button>
        <nav className="td-doc-crumbs" aria-label="File location"><span>{h.kind === "local" ? "This computer" : h.name}</span><ChevronRight /><span>{p.name}</span>{crumbs.map((c, i) => <span key={i} className={cx(i === crumbs.length - 1 && "cur")}><ChevronRight />{c}</span>)}</nav>
        <span className="td-doc-state">{doc.mode === "diff" ? <span className="td-dim">Working tree ↔ HEAD</span>
          : ro ? <span className="td-pill">Read-only</span>
          : saveErr ? <span className="td-pill err"><AlertTriangle />Not saved</span>
          : dirty ? (auto ? <span className="td-pill busy"><RefreshCw className="td-spin" />Saving</span> : <span className="td-pill warn"><span className="td-unsaved" aria-hidden />Unsaved</span>)
          : <span className="td-pill ok" data-tip={auto ? "Auto save is on" : undefined}><CircleCheck />{savedAt ? `Saved ${savedAt}` : "Saved"}</span>}
          {doc.mode === "file" && !ro && h.env === "production" && <span className="td-pill prod" data-tip="Production hosts never auto save">Manual save</span>}</span>
        <span className="td-doc-acts">
          <button aria-label="Reveal in tree" data-tip="Reveal in tree" onClick={() => { t.setInspector("Files"); t.setInspectorOpen(true); setTimeout(() => window.dispatchEvent(new CustomEvent("tau:reveal-file", { detail: file })), 30); }}><LocateFixed /></button>
          {doc.mode === "file" ? (changed && <button className="td-doc-diff" onClick={() => t.openDiff(file)}><FileDiff />View diff</button>) : node && <button className="td-doc-diff" onClick={() => t.setDoc({ mode: "file", file })}>Open file</button>}
          {doc.mode === "file" && !ro && !auto && <button className="td-primary" disabled={!dirty} data-reason="No unsaved changes" onClick={() => save()}>Save <kbd>{shortcutLabel("save", t.platform)}</kbd></button>}
          <button aria-label="Close" data-tip="Close and return to the terminal" onClick={close}><X /></button>
        </span>
      </div>
      {doc.mode === "file" && ro && <div className="td-doc-banner" role="note"><AlertTriangle />{ro}</div>}
      {doc.mode === "file" && saveErr && <div className="td-doc-banner err" role="alert"><AlertTriangle /><span>{saveErr}. Your edits are kept.</span>
        {saveAs === null ? <><button onClick={() => save()}>Retry</button><button onClick={() => setSaveAs(`${baseName(file)}.vinh`)}>Save as…</button></>
          : <><input aria-label="Save as name" autoFocus value={saveAs} onChange={(ev) => setSaveAs(ev.target.value)} onKeyDown={(ev) => { if (ev.key === "Enter") doSaveAs(); if (ev.key === "Escape") { ev.stopPropagation(); setSaveAs(null); } }} />{saveAsErr && <span className="td-field-err">{saveAsErr}</span>}<button className="td-primary" disabled={!!saveAsErr} onClick={doSaveAs}>Save</button><button onClick={() => setSaveAs(null)}>Cancel</button></>}
      </div>}
      {doc.mode === "diff" ? <div className="td-doc-body"><DiffView file={file} /></div>
        : unknown && !ro ? <div className="td-doc-body"><div className="td-empty"><strong>{baseName(file)}</strong>Binary or large file. Open it in a terminal on {h.kind === "local" ? "This computer" : h.name}.</div></div>
        : ro && /^id_/.test(baseName(file)) ? <div className="td-doc-body"><div className="td-empty"><strong>{baseName(file)}</strong>Private key contents are never shown.</div></div>
        : (<div className="td-code">
          <div ref={gut} className="td-code-gutter" aria-hidden>{lines.map((_, i) => <span key={i}>{i + 1}</span>)}</div>
          <div className="td-code-area">
            <pre ref={pre} aria-hidden className="td-code-hl">{lines.map((l, i) => <div key={i}><Code text={l || " "} e={e} /></div>)}</pre>
            {!ro && <textarea className="td-code-input" aria-label={`Edit ${file}`} spellCheck={false} value={text}
              onChange={(ev) => t.setEdits((m) => ({ ...m, [key]: { text: ev.target.value, ...(m[key]?.error ? { error: m[key]!.error } : {}) } }))}
              onKeyDown={(ev) => {
                const el = ev.currentTarget; const unit = " ".repeat(Number(prefValue<string>(t.prefs, "files.tabSize") ?? "2") || 2);
                const put = (ins: string, caretAt: number, from = el.selectionStart, to = el.selectionEnd) => { const next = el.value.slice(0, from) + ins + el.value.slice(to); t.setEdits((m) => ({ ...m, [key]: { text: next } })); requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = from + caretAt; }); };
                if (ev.key === "Enter" && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey && !ev.altKey) { ev.preventDefault(); const r = enterIndent(el.value, el.selectionStart, unit, languageOf(file)); put(r.insert, r.caret); }
                else if (ev.key === "Tab" && !ev.shiftKey && el.selectionStart === el.selectionEnd) { ev.preventDefault(); put(unit, unit.length); }
                else if (ev.key === "Tab" && ev.shiftKey) { ev.preventDefault(); const ls = el.value.lastIndexOf("\n", el.selectionStart - 1) + 1; const lead = /^ */.exec(el.value.slice(ls))![0].length; const n = Math.min(lead, unit.length); if (n) { const cur = el.selectionStart; put("", 0, ls, ls + n); requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = Math.max(ls, cur - n); }); } }
              }}
              onSelect={(ev) => { const el = ev.currentTarget; const before = el.value.slice(0, el.selectionStart); const ln = before.split("\n").length; setCaret({ ln, col: el.selectionStart - before.lastIndexOf("\n") }); }}
              onScroll={(ev) => { if (pre.current) { pre.current.scrollTop = ev.currentTarget.scrollTop; pre.current.scrollLeft = ev.currentTarget.scrollLeft; } if (gut.current) gut.current.scrollTop = ev.currentTarget.scrollTop; }} />}
          </div>
        </div>)}
      {doc.mode === "file" && !unknown && <div className="td-doc-status" aria-label="Editor status"><span>{languageOf(file)}</span><span>Ln {caret.ln}, Col {caret.col}</span><span>{lines.length} lines</span><span>Spaces: {prefValue<string>(t.prefs, "files.tabSize") ?? "2"}</span><span>UTF-8</span><span>LF</span>{auto && <span className="td-doc-status-auto">Auto save</span>}</div>}
      {ask && createPortal(<Dialog size="sm" title={`Unsaved changes in ${baseName(file)}`} description={`${h.kind === "local" ? "This computer" : h.name}: ${file}`} onClose={() => setAsk(false)}
        footer={<><button data-autofocus onClick={() => setAsk(false)}>Keep editing</button><button className="td-danger" onClick={() => { t.setEdits((m) => { const { [key]: _x, ...rest } = m; return rest; }); setAsk(false); leave(); }}>Discard</button><button className="td-primary" onClick={() => { const ok = save(); setAsk(false); if (ok) leave(); }}>Save and close</button></>}>
        <p>Closing without saving drops your edits. If saving fails, the editor stays open with your text.</p>
      </Dialog>, document.querySelector(".tm.td-app, .tm.td-mobile-page") ?? document.body)}
    </section>
  );
}
