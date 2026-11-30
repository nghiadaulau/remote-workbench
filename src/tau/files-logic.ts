/** File tree, light editor and diff logic. Pure and tested. Paths are project-relative with "/" separators. */

export type GitMark = "M" | "A" | "D" | "R" | "U";
export const GIT_WORD: Record<GitMark, string> = { M: "Modified", A: "Added", D: "Deleted", R: "Renamed", U: "Conflict" };
export interface FNode {
  name: string; dir?: boolean; children?: FNode[]; hidden?: boolean;
  /** Folder states: loads on first open, permission denied with the real error. */
  load?: "slow" | "denied"; error?: string;
  /** File cannot be written, with the reason. */
  readonly?: string;
}
export interface Row { path: string; name: string; depth: number; node: FNode; open: boolean; agg: number }

export const join = (a: string, b: string) => (a ? `${a}/${b}` : b);
export const parents = (path: string) => { const p = path.split("/"); return p.slice(0, -1).map((_, i) => p.slice(0, i + 1).join("/")); };
export const baseName = (path: string) => path.split("/").pop() ?? path;

/** Changed files under a folder (or the file itself). Folders show this as a quiet aggregate marker. */
export function aggregate(path: string, marks: Record<string, GitMark>): number {
  return Object.keys(marks).filter((k) => k === path || k.startsWith(`${path}/`)).length;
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
  const walk = (list: FNode[], base: string, depth: number) => {
    for (const n of [...list].sort(sortNodes)) {
      if (n.hidden && !opts.showHidden) continue;
      const path = join(base, n.name);
      if (q && !matches(n, path)) continue;
      const isOpen = !!n.dir && (q ? true : open.includes(path));
      out.push({ path, name: n.name, depth, node: n, open: isOpen, agg: n.dir ? aggregate(path, marks) : 0 });
      if (isOpen && n.children && n.load !== "denied") walk(n.children, path, depth + 1);
    }
  };
  walk(root, "", 0); return out;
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

/** Commit needs staged files and a message. */
export function commitCheck(staged: string[], msg: string): string | null {
  if (!staged.length) return "Stage at least one file";
  if (!msg.trim()) return "Write a commit message";
  return null;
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

/* ---------- Changes view groups, as in JetBrains and VS Code ---------- */
export type ChangeGroupId = "conflicts" | "staged" | "changes" | "unversioned";
export interface ChangeLike { path: string; status: GitMark; add: number; del: number }
export interface ChangeGroup<C extends ChangeLike> { id: ChangeGroupId; label: string; items: C[]; add: number; del: number }
const GROUP_LABEL: Record<ChangeGroupId, string> = { conflicts: "Merge conflicts", staged: "Staged", changes: "Changes", unversioned: "Unversioned files" };

/**
 * Splits working-tree changes into Merge conflicts, Staged, Changes (tracked files) and Unversioned files (new files not
 * staged yet). Empty groups are dropped; each group carries its own +/- totals. Items keep path order. O(n log n).
 */
export function changeGroups<C extends ChangeLike>(changes: C[], staged: string[]): ChangeGroup<C>[] {
  const on = new Set(staged);
  const pick = (c: C): ChangeGroupId => (c.status === "U" ? "conflicts" : on.has(c.path) ? "staged" : c.status === "A" ? "unversioned" : "changes");
  const order: ChangeGroupId[] = ["conflicts", "staged", "changes", "unversioned"];
  return order.map((id) => {
    const items = changes.filter((c) => pick(c) === id).sort((a, b) => a.path.localeCompare(b.path));
    return { id, label: GROUP_LABEL[id], items, add: items.reduce((n, c) => n + c.add, 0), del: items.reduce((n, c) => n + c.del, 0) };
  }).filter((g) => g.items.length);
}
