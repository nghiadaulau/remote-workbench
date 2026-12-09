/** File tree, light editor and diff logic. Pure and tested. Paths are project-relative with "/" separators. */

/** Working-tree marks as `git status --porcelain` writes them; "U" is an unmerged (conflicted) path, "?" an untracked one. */
export type GitMark = "M" | "A" | "D" | "R" | "U" | "?";
/** Status names the UI colours and announces. Colour classes are `vcs-<status>`, words go to aria-labels. */
export type VcsStatus = "modified" | "added" | "deleted" | "renamed" | "unversioned" | "conflicted";
export const VCS_STATUS: Record<GitMark, VcsStatus> = { M: "modified", A: "added", D: "deleted", R: "renamed", "?": "unversioned", U: "conflicted" };
export const VCS_WORD: Record<VcsStatus, string> = { modified: "Modified", added: "Added", deleted: "Deleted", renamed: "Renamed", unversioned: "Unversioned", conflicted: "Conflicted" };
export interface FNode {
  name: string; dir?: boolean; children?: FNode[]; hidden?: boolean;
  /** Folder states: loads on first open, permission denied with the real error. */
  load?: "slow" | "denied"; error?: string;
  /** File cannot be written, with the reason. */
  readonly?: string;
  /** Matched by .gitignore: shown muted, never coloured by status. */
  ignored?: boolean;
}
export interface Row { path: string; name: string; depth: number; node: FNode; open: boolean; agg: number;
  /** The node or a folder above it is ignored by Git. */
  ignored?: boolean }

export const join = (a: string, b: string) => (a ? `${a}/${b}` : b);
export const parents = (path: string) => { const p = path.split("/"); return p.slice(0, -1).map((_, i) => p.slice(0, i + 1).join("/")); };
export const baseName = (path: string) => path.split("/").pop() ?? path;

/** Changed files under a folder (or the file itself). Folders show this as a quiet aggregate marker. */
export function aggregate(path: string, marks: Record<string, GitMark>): number {
  if (!path) return Object.keys(marks).length;
  return Object.keys(marks).filter((k) => k === path || k.startsWith(`${path}/`)).length;
}

/**
 * Colour for a folder (or the project root, path ""): unversioned when everything below is untracked, modified when
 * any tracked change sits below, null when clean. O(m) in the number of marks.
 */
export function folderStatus(path: string, marks: Record<string, GitMark>): VcsStatus | null {
  const below = Object.entries(marks).filter(([k]) => !path || k.startsWith(`${path}/`));
  if (!below.length) return null;
  return below.every(([, m]) => m === "?") ? "unversioned" : "modified";
}

/** The project root as the first tree row (path ""); its children shift one level deeper and hide when it is closed. */
export function withRoot(rows: Row[], name: string, open: boolean, marks: Record<string, GitMark> = {}): Row[] {
  const root: Row = { path: "", name, depth: 0, node: { name, dir: true }, open, agg: aggregate("", marks) };
  return [root, ...(open ? rows.map((r) => ({ ...r, depth: r.depth + 1 })) : [])];
}

export function find(root: FNode[], path: string): FNode | null {
  let list = root; let n: FNode | undefined;
  for (const part of path.split("/")) { n = list.find((x) => x.name === part); if (!n) return null; list = n.children ?? []; }
  return n ?? null;
}

const sortNodes = (a: FNode, b: FNode) => (a.dir === b.dir ? a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) : a.dir ? -1 : 1);

/** Visible rows: open folders expand; hidden entries only when asked; a filter shows matches and the folders leading to them. */
export function flatten(root: FNode[], open: string[], opts: { showHidden?: boolean; filter?: string; marks?: Record<string, GitMark> } = {}): Row[] {
  const out: Row[] = []; const q = (opts.filter ?? "").trim().toLowerCase(); const marks = opts.marks ?? {};
  const matches = (n: FNode, p: string): boolean => n.name.toLowerCase().includes(q) || (!!n.children && n.children.some((c) => (opts.showHidden || !c.hidden) && matches(c, join(p, c.name))));
  const walk = (list: FNode[], base: string, depth: number, ignoredAbove: boolean) => {
    for (const n of [...list].sort(sortNodes)) {
      if (n.hidden && !opts.showHidden) continue;
      const path = join(base, n.name);
      if (q && !matches(n, path)) continue;
      const isOpen = !!n.dir && (q ? true : open.includes(path));
      const ignored = ignoredAbove || !!n.ignored;
      out.push({ path, name: n.name, depth, node: n, open: isOpen, agg: n.dir ? aggregate(path, marks) : 0, ...(ignored ? { ignored } : {}) });
      if (isOpen && n.children && n.load !== "denied") walk(n.children, path, depth + 1, ignored);
    }
  };
  walk(root, "", 0, false); return out;
}

export const toggleOpen = (open: string[], path: string) => (open.includes(path) ? open.filter((p) => p !== path && !p.startsWith(`${path}/`)) : [...open, path]);
/** Open exactly the folders needed to show a path. */
export const revealPath = (open: string[], path: string) => [...new Set([...open, ...parents(path)])];

/* ---------- Editor ---------- */
export interface Edit { text: string; error?: string }
export const isDirty = (edit: Edit | undefined, saved: string) => !!edit && edit.text !== saved;
/** Closing with unsaved text must ask; a clean file closes directly. */
export const closeGuard = (edit: Edit | undefined, saved: string): "close" | "ask" => (isDirty(edit, saved) ? "ask" : "close");
/** Save: writable → saved text becomes the edit; failure keeps the edit and records the error. */
export function trySave(edit: Edit, deny: string | undefined): { saved?: string; edit: Edit } {
  if (deny) return { edit: { text: edit.text, error: deny } };
  return { saved: edit.text, edit: { text: edit.text } };
}

/* ---------- Diff ---------- */
export interface DLine { k: "ctx" | "add" | "del" | "hunk"; t: string; o?: number; n?: number }
/** Side-by-side pairs: deletions on the left, additions on the right, context on both. */
export function sideBySide(lines: DLine[]): { l?: DLine; r?: DLine; hunk?: string }[] {
  const out: { l?: DLine; r?: DLine; hunk?: string }[] = []; let dels: DLine[] = [], adds: DLine[] = [];
  const flush = () => { const m = Math.max(dels.length, adds.length); for (let i = 0; i < m; i++) { const r: { l?: DLine; r?: DLine } = {}; if (dels[i]) r.l = dels[i]!; if (adds[i]) r.r = adds[i]!; out.push(r); } dels = []; adds = []; };
  for (const l of lines) {
    if (l.k === "del") dels.push(l); else if (l.k === "add") adds.push(l);
    else { flush(); out.push(l.k === "hunk" ? { hunk: l.t } : { l, r: l }); }
  }
  flush(); return out;
}


/* ---------- Highlighting (tokens only; rendering stays in the view) ---------- */
export type Tok = { k: "kw" | "str" | "com" | "num" | "txt"; t: string };
const KW = /\b(?:import|export|from|const|let|var|function|async|await|return|if|else|for|while|in|of|new|throw|try|catch|class|interface|type|def|pub|fn|mut|impl|use|struct|match|self|true|false|null|undefined|None|True|False)\b/;
export function tokenize(line: string, ext: string): Tok[] {
  const com = ext === "py" || ext === "yaml" || ext === "yml" || ext === "toml" || ext.startsWith("env") || ext === "sh" ? "#" : "//";
  const re = new RegExp(`(${com === "#" ? "#.*$" : "\\/\\/.*$"})|("(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|\`[^\`]*\`)|(\\b\\d+(?:\\.\\d+)?(?:e-?\\d+)?\\b)|(${KW.source})`, "g");
  const out: Tok[] = []; let last = 0; let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > last) out.push({ k: "txt", t: line.slice(last, m.index) });
    out.push({ k: m[1] ? "com" : m[2] ? "str" : m[3] ? "num" : "kw", t: m[0] });
    last = m.index + m[0].length; if (!m[0].length) re.lastIndex++;
  }
  if (last < line.length) out.push({ k: "txt", t: line.slice(last) });
  return out;
}

/* ---------- Tree edits (new / rename; the tree never deletes) ---------- */
function mapAt(root: FNode[], dirPath: string, fn: (list: FNode[]) => FNode[]): FNode[] {
  if (!dirPath) return fn(root);
  const [head, ...rest] = dirPath.split("/");
  return root.map((n) => (n.name === head && n.dir ? { ...n, children: mapAt(n.children ?? [], rest.join("/"), fn) } : n));
}
const dirOf = (path: string) => path.split("/").slice(0, -1).join("/");
export function nameError(list: FNode[], name: string): string | null {
  if (!name.trim()) return "Name is required";
  if (/[\\/:*?"<>|]/.test(name)) return "Name cannot contain \\ / : * ? \" < > |";
  if (list.some((n) => n.name === name)) return `${name} already exists here`;
  return null;
}
export const listAt = (root: FNode[], dirPath: string) => (dirPath ? find(root, dirPath)?.children ?? [] : root);
export const addNode = (root: FNode[], dirPath: string, node: FNode) => mapAt(root, dirPath, (l) => [...l, node]);
export const renameNode = (root: FNode[], path: string, name: string) => mapAt(root, dirOf(path), (l) => l.map((n) => (n.name === baseName(path) ? { ...n, name } : n)));

/* ---------- Tree keyboard (explorer style) ---------- */
export type TreeAction = { kind: "focus" | "toggle" | "open"; i: number } | null;
/** Up/Down move; Right expands a closed folder or enters an open one; Left collapses an open folder or goes to the parent; Enter opens a file or toggles a folder. */
export function treeKey(rows: Row[], i: number, key: string): TreeAction {
  const r = rows[i]; if (!r) return null;
  if (key === "ArrowDown") return { kind: "focus", i: Math.min(rows.length - 1, i + 1) };
  if (key === "ArrowUp") return { kind: "focus", i: Math.max(0, i - 1) };
  if (key === "Home") return { kind: "focus", i: 0 };
  if (key === "End") return { kind: "focus", i: rows.length - 1 };
  if (key === "ArrowRight") { if (!r.node.dir) return null; if (!r.open) return { kind: "toggle", i }; const next = rows[i + 1]; return next && next.depth > r.depth ? { kind: "focus", i: i + 1 } : null; }
  if (key === "ArrowLeft") {
    if (r.node.dir && r.open) return { kind: "toggle", i };
    const par = r.path.split("/").slice(0, -1).join("/"); const j = rows.findIndex((x) => x.path === par); return j >= 0 ? { kind: "focus", i: j } : null;
  }
  if (key === "Enter") return { kind: r.node.dir ? "toggle" : "open", i };
  return null;
}
/** Breadcrumb segments for a project root as the host writes it: C:\work\x → C:, work, x; ~/NLP → ~, NLP. */
export const rootCrumbs = (root: string) => root.split(/[\\/]/).filter(Boolean);

/* ---------- Commit panel: change lists, inclusion checkboxes, keyboard, commit checks ---------- */
export type ChangeGroupId = "conflicts" | "changes" | "unversioned";
export interface ChangeLike { path: string; status: GitMark; add: number; del: number }
export interface ChangeGroup<C extends ChangeLike> { id: ChangeGroupId; label: string; items: C[]; add: number; del: number }
const GROUP_LABEL: Record<ChangeGroupId, string> = { conflicts: "Merge Conflicts", changes: "Changes", unversioned: "Unversioned Files" };

/**
 * Splits working-tree changes into Merge Conflicts, Changes (tracked files) and Unversioned Files (untracked). Staging
 * is shown as inclusion in the commit, so a checked file stays in its list. Empty groups are dropped; each group
 * carries its own +/- totals; items sort by path. O(n log n).
 */
export function changeGroups<C extends ChangeLike>(changes: C[]): ChangeGroup<C>[] {
  const pick = (c: C): ChangeGroupId => (c.status === "U" ? "conflicts" : c.status === "?" ? "unversioned" : "changes");
  const order: ChangeGroupId[] = ["conflicts", "changes", "unversioned"];
  return order.map((id) => {
    const items = changes.filter((c) => pick(c) === id).sort((a, b) => a.path.localeCompare(b.path));
    return { id, label: GROUP_LABEL[id], items, add: items.reduce((n, c) => n + c.add, 0), del: items.reduce((n, c) => n + c.del, 0) };
  }).filter((g) => g.items.length);
}

/** A conflicted file cannot go into a commit until its markers are resolved. */
export const includable = (c: ChangeLike) => c.status !== "U";
/** What a fresh commit includes: every tracked change; untracked and conflicted files stay out until checked. */
export const defaultIncluded = (changes: ChangeLike[]) => changes.filter((c) => c.status !== "U" && c.status !== "?").map((c) => c.path);
/** Tri-state for a list or folder checkbox over the paths it can include. */
export function checkState(paths: string[], included: string[]): "on" | "off" | "mixed" {
  if (!paths.length) return "off";
  const on = new Set(included); const n = paths.filter((p) => on.has(p)).length;
  return n === 0 ? "off" : n === paths.length ? "on" : "mixed";
}
/** Adds or removes paths from the inclusion list, keeping order and no duplicates. O(n + k). */
export function setIncluded(included: string[], paths: string[], on: boolean): string[] {
  if (on) return [...new Set([...included, ...paths])];
  const drop = new Set(paths); return included.filter((p) => !drop.has(p));
}

/** Parent folder of each change, root files first, then folders by name. O(n log n). */
export function byDirectory<C extends ChangeLike>(items: C[]): { dir: string; items: C[] }[] {
  const m = new Map<string, C[]>();
  for (const c of items) { const d = c.path.split("/").slice(0, -1).join("/"); m.set(d, [...(m.get(d) ?? []), c]); }
  return [...m.entries()].sort(([a], [b]) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b))).map(([dir, list]) => ({ dir, items: list }));
}

export interface ChangeRow<C extends ChangeLike> {
  key: string; kind: "group" | "dir" | "file"; depth: number; group: ChangeGroupId; label: string;
  /** Key of the row this one sits under. */
  parent: string | null;
  /** Every file path under the row (the file itself for a file row). */
  paths: string[];
  open: boolean; change?: C;
}
export const groupKey = (id: ChangeGroupId) => `g:${id}`;
/** Unversioned Files starts collapsed; everything else starts open. */
export const isShut = (shut: Record<string, boolean>, key: string) => shut[key] ?? key === groupKey("unversioned");

/** Visible rows of the change tree: list headers, optional folder nodes, files. Root-level files skip the folder node. O(n). */
export function changeRows<C extends ChangeLike>(groups: ChangeGroup<C>[], opts: { byDir: boolean; shut: Record<string, boolean> }): ChangeRow<C>[] {
  const out: ChangeRow<C>[] = [];
  for (const g of groups) {
    const gk = groupKey(g.id); const gOpen = !isShut(opts.shut, gk);
    out.push({ key: gk, kind: "group", depth: 0, group: g.id, label: g.label, parent: null, paths: g.items.map((c) => c.path), open: gOpen });
    if (!gOpen) continue;
    const file = (c: C, depth: number, parent: string): ChangeRow<C> => ({ key: `f:${g.id}:${c.path}`, kind: "file", depth, group: g.id, label: baseName(c.path), parent, paths: [c.path], open: false, change: c });
    if (!opts.byDir) { for (const c of g.items) out.push(file(c, 1, gk)); continue; }
    for (const d of byDirectory(g.items)) {
      if (!d.dir) { for (const c of d.items) out.push(file(c, 1, gk)); continue; }
      const dk = `d:${g.id}:${d.dir}`; const dOpen = !isShut(opts.shut, dk);
      out.push({ key: dk, kind: "dir", depth: 1, group: g.id, label: d.dir, parent: gk, paths: d.items.map((c) => c.path), open: dOpen });
      if (dOpen) for (const c of d.items) out.push(file(c, 2, dk));
    }
  }
  return out;
}
/** Keys of every list and folder node, for Expand all and Collapse all. */
export function nodeKeys<C extends ChangeLike>(groups: ChangeGroup<C>[]): string[] {
  return groups.flatMap((g) => [groupKey(g.id), ...byDirectory(g.items).filter((d) => d.dir).map((d) => `d:${g.id}:${d.dir}`)]);
}

export type ChangeAction = { kind: "focus" | "toggle" | "open" | "check"; i: number } | null;
/** Up/Down/Home/End move; Right opens a node or enters it; Left closes a node or goes to its parent; Space checks; Enter opens a file's diff or toggles a node. */
export function changesKey<C extends ChangeLike>(rows: ChangeRow<C>[], i: number, key: string): ChangeAction {
  const r = rows[i]; if (!r) return null;
  if (key === "ArrowDown") return { kind: "focus", i: Math.min(rows.length - 1, i + 1) };
  if (key === "ArrowUp") return { kind: "focus", i: Math.max(0, i - 1) };
  if (key === "Home") return { kind: "focus", i: 0 };
  if (key === "End") return { kind: "focus", i: rows.length - 1 };
  if (key === " ") return { kind: "check", i };
  if (key === "Enter") return { kind: r.kind === "file" ? "open" : "toggle", i };
  if (key === "ArrowRight") { if (r.kind === "file") return null; if (!r.open) return { kind: "toggle", i }; return rows[i + 1]?.parent === r.key ? { kind: "focus", i: i + 1 } : null; }
  if (key === "ArrowLeft") {
    if (r.kind !== "file" && r.open) return { kind: "toggle", i };
    const j = rows.findIndex((x) => x.key === r.parent); return j >= 0 ? { kind: "focus", i: j } : null;
  }
  return null;
}

/** Commit needs at least one included file and a message; the reason is shown on the disabled buttons. */
export function commitCheck(included: string[], msg: string): string | null {
  if (!included.length) return "Select at least one file to commit";
  if (!msg.trim()) return "Write a commit message";
  return null;
}

/** Commit and Push adds one rule: amending a commit that is already on the remote needs a force push, which the panel never does. */
export function pushCheck(included: string[], msg: string, amend: boolean, ahead: number): string | null {
  return commitCheck(included, msg) ?? (amend && ahead === 0 ? "The last commit is already pushed; amending it needs a force push from a terminal" : null);
}

/** Roll back works on tracked, resolved changes under the selected row; the reason explains a disabled button. */
export function rollbackCheck<C extends ChangeLike>(row: ChangeRow<C> | undefined, changes: C[]): { paths: string[]; reason: string | null } {
  if (!row) return { paths: [], reason: "Select a file or a list to roll back" };
  const under = new Set(row.paths); const paths = changes.filter((c) => under.has(c.path) && c.status !== "?" && c.status !== "U").map((c) => c.path);
  if (paths.length) return { paths, reason: null };
  return { paths, reason: row.group === "unversioned" ? "Unversioned files have no committed version to roll back to" : "Resolve the conflict, or abort the merge in a terminal" };
}

/** A folder read error as a short title and the cause; the raw message stays available as a tooltip. */
export function folderError(raw: string): { title: string; detail: string } {
  const text = raw.trim();
  if (/permission denied|access to the path .* is denied|access is denied/i.test(text)) return { title: "Can't open folder", detail: "Permission denied" };
  const cut = text.lastIndexOf(": ");
  const cause = (cut >= 0 ? text.slice(cut + 2) : text).replace(/\.$/, "").trim();
  return { title: "Can't open folder", detail: cause ? cause[0]!.toUpperCase() + cause.slice(1) : "" };
}

/** A save error as its cause alone: "Permission denied: /path" becomes "Permission denied". */
export function saveErrorCause(raw: string): string {
  const text = raw.trim().replace(/\.$/, "");
  const m = /^(.+?):\s+(?:[A-Za-z]:\\|\/|~)/.exec(text);
  return m ? m[1]! : text;
}

/** Folders Expand all opens: listed folders only. Skips hidden ones (unless shown), Git-ignored trees, unreadable folders and folders not listed yet. O(n). */
export function expandablePaths(root: FNode[], opts: { showHidden: boolean; listed: (path: string) => boolean }): string[] {
  const out: string[] = [];
  const walk = (list: FNode[], base: string) => {
    for (const n of list) {
      if (!n.dir || n.ignored || (n.hidden && !opts.showHidden) || n.load === "denied") continue;
      const path = base ? `${base}/${n.name}` : n.name;
      if (n.load === "slow" && !opts.listed(path)) continue;
      out.push(path); walk(n.children ?? [], path);
    }
  };
  walk(root, ""); return out;
}
/** True when any list, or any folder node shown in directory mode, is open in the change tree. */
export function anyChangeOpen<C extends ChangeLike>(groups: ChangeGroup<C>[], shut: Record<string, boolean>, byDir: boolean): boolean {
  const keys = byDir ? nodeKeys(groups) : groups.map((g) => groupKey(g.id));
  return keys.some((k) => !isShut(shut, k));
}

/** What a file that cannot be shown as text is, from its extension. */
export function binaryKind(name: string): string {
  const n = name.toLowerCase();
  const table: [RegExp, string][] = [
    [/\.(tar\.gz|tgz)$/, "Compressed tar archive"], [/\.gz$/, "Gzip archive"], [/\.(zip|7z|jar)$/, "Archive"], [/\.tar$/, "Tar archive"],
    [/\.(png|jpe?g|gif|webp|ico)$/, "Image"], [/\.pdf$/, "PDF document"], [/\.(woff2?|ttf)$/, "Font"],
    [/\.(sqlite|db)$/, "Database file"], [/\.(exe|dll|so|dylib|bin|o|a|wasm|class|pyc)$/, "Compiled binary"],
  ];
  return table.find(([re]) => re.test(n))?.[1] ?? "Binary file";
}
