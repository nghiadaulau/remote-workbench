/** Tab origins (Herdr / tmux / plain), project markers, diff tabs and the Herdr-space-gone restore case. Pure and tested. */
import type { Host, Project, Tab } from "./data";

export type TabOrigin = "herdr" | "tmux" | "plain";
type TabLike = Pick<Tab, "origin" | "runtime" | "type">;

/** Explicit origin wins; otherwise the runtime that owns the session decides. Diff/preview/settings tabs are plain. */
export function tabOrigin(t: TabLike): TabOrigin {
  if (t.origin) return t.origin;
  if (t.type === "diff" || t.type === "preview" || t.type === "settings") return "plain";
  return t.runtime?.kind === "herdr" ? "herdr" : t.runtime?.kind === "tmux" ? "tmux" : "plain";
}

/** Tooltip naming the session: "tmux session build", "Herdr session eval in space nlp-sweep". Plain terminals have none. */
export function originTip(t: TabLike & Pick<Tab, "name">, space?: string): string | null {
  const o = tabOrigin(t); const s = t.runtime?.session;
  if (o === "tmux") return `tmux session ${s ?? t.name}`;
  if (o === "herdr") return `Herdr session ${s ?? t.name}${space ? ` in space ${space}` : ""}`;
  return null;
}

/** Card markers: Herdr when the project comes from a live Herdr space, tmux when any tab is a tmux tab. */
export function projectMarkers(p: Pick<Project, "source" | "herdrSpace">, tabs: TabLike[], hostName: string, spaceGone = false): { herdr?: string; tmux?: string } {
  const out: { herdr?: string; tmux?: string } = {};
  if (p.source === "herdr" && !spaceGone) out.herdr = `From Herdr on ${hostName}`;
  if (tabs.some((t) => tabOrigin(t) === "tmux")) out.tmux = "Has tmux tabs";
  return out;
}

/** One diff tab per file per project. */
export const findDiffTab = (tabs: Tab[], file: string) => tabs.find((t) => t.type === "diff" && t.diffFile === file);

/** After closing a tab: the tab it was opened from if it still exists, else the last remaining tab. */
export function focusAfterClose(tabs: Tab[], closedId: string, current: string | undefined): string {
  const rest = tabs.filter((t) => t.id !== closedId);
  if (current && current !== closedId && rest.some((t) => t.id === current)) return current;
  const closed = tabs.find((t) => t.id === closedId);
  if (closed?.prevTab && rest.some((t) => t.id === closed.prevTab)) return closed.prevTab;
  return rest[rest.length - 1]?.id ?? "";
}

/** A project whose Herdr space no longer exists on its host. Herdr tabs are gone; tmux and plain tabs are what is left. */
export interface GoneSpace { projectId: string; hostId: string; space: string; lostTabs: string[] }
export interface RestoreOptions { message: string; fresh: true; tmux: Tab[]; tmuxNote: string }
/** What Restore session can honestly offer. tmux tabs count only when their session still exists on the host. */
export function restoreOptions(g: GoneSpace, hostName: string, tabs: Tab[], liveTmux: string[]): RestoreOptions {
  const tmuxTabs = tabs.filter((t) => tabOrigin(t) === "tmux");
  const alive = tmuxTabs.filter((t) => !!t.runtime?.session && liveTmux.includes(t.runtime.session));
  const tmuxNote = !tmuxTabs.length ? "No tmux tabs in this project" : alive.length ? `tmux ${alive.map((t) => t.runtime!.session).join(", ")} still running` : "Its tmux sessions have ended too";
  return { message: `Herdr space ${g.space} on ${hostName} no longer exists`, fresh: true, tmux: alive, tmuxNote };
}

/** Duplicate tab names inside one project get " (2)", " (3)" like terminals do; the first keeps its name. Returns the same array when nothing changes. */
export function dedupeTabNames<T extends { name: string }>(tabs: T[]): T[] {
  const seen = new Set<string>(); let changed = false;
  const out = tabs.map((t) => {
    if (!seen.has(t.name)) { seen.add(t.name); return t; }
    const base = t.name.replace(/ \(\d+\)$/, ""); let n = 2;
    while (seen.has(`${base} (${n})`)) n++;
    const name = `${base} (${n})`; seen.add(name); changed = true; return { ...t, name };
  });
  return changed ? out : tabs;
}
export function dedupeAllTabs<T extends { name: string }>(m: Record<string, T[]>): Record<string, T[]> {
  let changed = false; const out: Record<string, T[]> = {};
  for (const k of Object.keys(m)) { const v = dedupeTabNames(m[k]!); if (v !== m[k]) changed = true; out[k] = v; }
  return changed ? out : m;
}

/* ---------- Add, rename, move and remove projects (spec 5) ---------- */

/** Folder name from a path on either kind of host: "/srv/app/" → "app", "C:\\work\\api" → "api", "~" → "~". */
export function projectNameFrom(path: string): string {
  const parts = path.trim().replace(/[\\/]+$/, "").split(/[\\/]/).filter(Boolean);
  return parts[parts.length - 1] ?? path.trim();
}

const isAbsolute = (h: Host, path: string) => (h.kind === "local" && /^[A-Za-z]:[\\/]?/.test(path)) || path.startsWith("/") || path === "~" || path.startsWith("~/") || path.startsWith("~\\");
const norm = (p: string) => p.trim().replace(/[\\/]+$/, "").toLowerCase();

export type PathCheck = { ok: true; note: string } | { ok: false; reason: string; existing?: string };

/** Checks a project path before it is saved: the host must answer, the path must be absolute, and one host holds one project per path. */
export function checkProjectPath(h: Host, path: string, projects: Project[], exceptId?: string): PathCheck {
  const p = path.trim();
  if (!p) return { ok: false, reason: "Enter a folder path" };
  if (!isAbsolute(h, p)) return { ok: false, reason: h.kind === "local" ? "Use a full path such as C:\\work\\app or ~/app" : "Use a full path such as /srv/app or ~/app" };
  const dup = projects.find((x) => x.hostId === h.id && x.id !== exceptId && norm(x.path) === norm(p));
  if (dup) return { ok: false, reason: `${dup.name} already uses this folder on ${h.name}`, existing: dup.id };
  if (h.kind !== "local" && h.status !== "connected") return { ok: false, reason: `Cannot check the folder: ${h.name} is ${h.status}` };
  return { ok: true, note: `Folder found on ${h.name} and readable` };
}

/** Moves `id` next to `target` (before it, or after it when `after`). Unknown ids or a move onto itself leave the order as is. O(n). */
export function reorder<T extends { id: string }>(list: T[], id: string, target: string, after = false): T[] {
  if (id === target) return list;
  const item = list.find((x) => x.id === id); if (!item || !list.some((x) => x.id === target)) return list;
  const rest = list.filter((x) => x.id !== id);
  const i = rest.findIndex((x) => x.id === target);
  return [...rest.slice(0, i + (after ? 1 : 0)), item, ...rest.slice(i + (after ? 1 : 0))];
}

/** Puts items in a saved id order; ids not in the saved order keep their place after the known ones. O(n). */
export function applyOrder<T extends { id: string }>(list: T[], order: string[] | undefined): T[] {
  if (!order?.length) return list;
  const rank = new Map(order.map((id, i) => [id, i]));
  return list.map((x, i) => ({ x, i })).sort((a, b) => (rank.get(a.x.id) ?? order.length + a.i) - (rank.get(b.x.id) ?? order.length + b.i)).map((v) => v.x);
}

/* ---------- Folder browser for Add project ---------- */
export interface FolderEntry { name: string; path: string; project?: string; denied?: string }

const sepOf = (h: Host) => (h.kind === "local" ? "\\" : "/");
/** Expands ~ to the host's home and normalises separators, so paths compare and join one way per host. */
export function absPath(h: Host, path: string): string {
  const s = sepOf(h); let p = path.trim();
  if (p === "~") p = h.home; else if (p.startsWith("~/") || p.startsWith("~\\")) p = h.home + s + p.slice(2);
  p = h.kind === "local" ? p.replace(/\//g, "\\") : p.replace(/\\/g, "/");
  if (p.length > 1 && !/^[A-Za-z]:\\$/.test(p)) p = p.replace(/[\\/]+$/, "");
  return p || s;
}
/** Parent folder, or null at the root ("/" or "C:\\"). */
export function parentPath(h: Host, path: string): string | null {
  const p = absPath(h, path);
  if (p === "/" || /^[A-Za-z]:\\?$/.test(p)) return null;
  const i = p.lastIndexOf(sepOf(h));
  if (i <= 0) return h.kind === "local" ? null : "/";
  const up = p.slice(0, i);
  return /^[A-Za-z]:$/.test(up) ? `${up}\\` : up;
}
/** Breadcrumb segments from the root to `path`, each with the path it opens. */
export function crumbs(h: Host, path: string): { name: string; path: string }[] {
  const out: { name: string; path: string }[] = [];
  for (let p: string | null = absPath(h, path); p; p = parentPath(h, p)) out.unshift({ name: parentPath(h, p) ? (p.split(sepOf(h)).pop() ?? p) : p, path: p });
  return out;
}

/** The folders a host shows in the mock: a usual layout for its OS, plus every project path and its parents. */
export function hostFolders(h: Host, projects: Project[]): Set<string> {
  const s = sepOf(h); const add = new Set<string>();
  const put = (p: string) => { for (let x: string | null = absPath(h, p); x; x = parentPath(h, x)) add.add(x); };
  const base = h.kind === "local"
    ? ["Desktop", "Documents", "Downloads", "work", "work\\experiments", "work\\clients", "AppData"].map((x) => h.home + s + x)
    : [`${h.home}/projects/api`, `${h.home}/projects/web`, `${h.home}/projects/infra`, `${h.home}/scratch`, `${h.home}/.config`, "/srv", "/opt", "/var/www", "/var/log", "/etc", "/tmp", "/root"];
  for (const p of [h.home, ...base]) put(p);
  for (const p of projects) if (p.hostId === h.id) put(p.path);
  return add;
}
const DENIED: Record<string, string> = { "/root": "Permission denied", "AppData": "Access denied" };

/** Sub-folders of `path` on a host, folders first by name, with the project that already uses a folder. O(n log n) in known folders. */
export function listFolders(h: Host, path: string, projects: Project[], all = hostFolders(h, projects)): FolderEntry[] {
  const here = absPath(h, path);
  const byPath = new Map(projects.filter((p) => p.hostId === h.id).map((p) => [absPath(h, p.path), p.name]));
  return [...all].filter((x) => parentPath(h, x) === here).map((x) => {
    const name = x.split(sepOf(h)).pop() ?? x; const proj = byPath.get(x); const den = DENIED[x] ?? (h.kind === "local" ? DENIED[name] : undefined);
    return { name, path: x, ...(proj ? { project: proj } : {}), ...(den ? { denied: den } : {}) };
  }).sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}
