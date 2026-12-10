/** Tab logic: strip order with pinned tabs, bulk closes, selection after a close, file and diff tabs (open or focus, preview reuse,
 * name suffixes), copy references, splits and moves, names and launch configs. Pure. */
import { plural } from "./copy";
import type { Host, Pane, PaneLayout, Tab } from "./data";

/** Terminal and agent tabs hold sessions; preview, settings, diff and file tabs close at once (a file with unsaved edits asks first). */
export const isSessionTab = (t: Pick<Tab, "type">) => t.type === "terminal" || t.type === "agent";

/** Pinned tabs first; otherwise the stored order. Returns the same array when nothing moves. */
export function stripOrder<T extends { pinned?: boolean | undefined }>(tabs: T[]): T[] {
  const pinned = tabs.filter((t) => t.pinned);
  if (!pinned.length || tabs.slice(0, pinned.length).every((t) => t.pinned)) return tabs;
  return [...pinned, ...tabs.filter((t) => !t.pinned)];
}

export type BulkKind = "others" | "all" | "left" | "right";
type Strip = Pick<Tab, "id" | "pinned">;

/** Tabs a bulk close removes, in strip order. Pinned tabs are never part of it. */
export function bulkTargets<T extends Strip>(strip: T[], anchorId: string, kind: BulkKind): T[] {
  const i = strip.findIndex((t) => t.id === anchorId);
  if (i < 0) return [];
  const pick = kind === "all" ? strip : kind === "others" ? strip.filter((t) => t.id !== anchorId) : kind === "left" ? strip.slice(0, i) : strip.slice(i + 1);
  return pick.filter((t) => !t.pinned);
}

/** Why a bulk close would close nothing, or undefined when it closes at least one tab. */
export function bulkReason<T extends Strip>(strip: T[], anchorId: string, kind: BulkKind): string | undefined {
  if (bulkTargets(strip, anchorId, kind).length) return undefined;
  const i = strip.findIndex((t) => t.id === anchorId);
  if (kind === "left") return i <= 0 ? "No tabs to the left" : "Only pinned tabs to the left";
  if (kind === "right") return i < 0 || i === strip.length - 1 ? "No tabs to the right" : "Only pinned tabs to the right";
  if (kind === "others") return strip.length <= 1 ? "No other tabs" : "No other unpinned tabs";
  return "All tabs are pinned";
}

/** One toast for a bulk close: "Closed 3 tabs. Sessions keep running on the host." `kept` counts file tabs left open for their unsaved edits. */
export function bulkMessage(closed: Pick<Tab, "type">[], kept = 0): string {
  const s = closed.filter(isSessionTab).length;
  const parts = [closed.length ? `Closed ${plural(closed.length, "tab")}.` : "Closed no tabs."];
  if (s) parts.push(`${s === 1 ? "The session keeps" : "Sessions keep"} running on the host.`);
  if (kept) parts.push(`${plural(kept, "file")} with unsaved changes ${kept === 1 ? "stays" : "stay"} open.`);
  return parts.join(" ");
}

/** Selected tab after a bulk close: the current one if it stays, else the anchor if it stays, else the last tab left. */
export function selectAfterBulk(strip: Strip[], closedIds: string[], current: string | undefined, anchorId: string): string {
  const rest = strip.filter((t) => !closedIds.includes(t.id));
  if (current && rest.some((t) => t.id === current)) return current;
  if (rest.some((t) => t.id === anchorId)) return anchorId;
  return rest[rest.length - 1]?.id ?? "";
}

/** Selected tab after closing one: the current one if it stays, else the neighbour on the left, else the one on the right. O(n). */
export function selectAfterClose(strip: Strip[], closedId: string, current: string | undefined): string {
  if (current && current !== closedId && strip.some((t) => t.id === current)) return current;
  const i = strip.findIndex((t) => t.id === closedId);
  if (i < 0) return strip[strip.length - 1]?.id ?? "";
  return strip[i - 1]?.id ?? strip[i + 1]?.id ?? "";
}

/* ---------- File and diff tabs ---------- */

export type DocKind = "file" | "diff";
type DocTab = Pick<Tab, "id" | "type" | "diffFile" | "filePath" | "transient">;
/** File and diff tabs show one project file each. */
export const isDocTab = (t: Pick<Tab, "type">) => t.type === "file" || t.type === "diff";
/** The project-relative path a file or diff tab shows. */
export const docPath = (t: Pick<Tab, "type" | "diffFile" | "filePath">): string | undefined => (t.type === "file" ? t.filePath : t.type === "diff" ? t.diffFile : undefined);
export const fileName = (path: string) => path.split("/").pop() ?? path;

/** What opening a path does: focus its tab (and keep it if it was a preview), reuse the preview tab, or add a tab. */
export type OpenPlan = { kind: "focus"; id: string; keep: boolean } | { kind: "replace"; id: string } | { kind: "add"; transient: boolean };
/** One tab per path per kind. A preview open (single click in the tree) reuses the strip's preview file tab;
 * a kept open (double click, Enter, Changes, menus) makes a matching preview tab permanent. Diff tabs are never previews. O(n). */
export function planOpen(tabs: DocTab[], kind: DocKind, path: string, mode: "preview" | "keep"): OpenPlan {
  const hit = tabs.find((t) => t.type === kind && docPath(t) === path);
  if (hit) return { kind: "focus", id: hit.id, keep: mode === "keep" && !!hit.transient };
  if (kind === "diff" || mode === "keep") return { kind: "add", transient: false };
  const preview = tabs.find((t) => t.type === "file" && t.transient);
  return preview ? { kind: "replace", id: preview.id } : { kind: "add", transient: true };
}

/** Muted folder suffixes for file and diff tabs whose names collide: the fewest trailing folders that tell the paths apart.
 * A file at the project root gets an empty suffix. O(g * d^2) per group of g paths d folders deep. */
export function docSuffixes(tabs: Pick<Tab, "id" | "type" | "diffFile" | "filePath">[]): Record<string, string> {
  const byName = new Map<string, Set<string>>();
  for (const t of tabs) { const p = docPath(t); if (!p) continue; const n = fileName(p); byName.set(n, (byName.get(n) ?? new Set()).add(p)); }
  const suffix = new Map<string, string>();
  for (const paths of byName.values()) {
    if (paths.size < 2) continue;
    const dirs = [...paths].map((p) => ({ p, d: p.split("/").slice(0, -1) }));
    const deepest = Math.max(...dirs.map((x) => x.d.length));
    let k = 1;
    while (k < deepest && new Set(dirs.map((x) => x.d.slice(-k).join("/"))).size < dirs.length) k++;
    for (const x of dirs) suffix.set(x.p, x.d.slice(-k).join("/"));
  }
  const out: Record<string, string> = {};
  for (const t of tabs) { const p = docPath(t); if (p && suffix.has(p)) out[t.id] = suffix.get(p)!; }
  return out;
}

/** Full path of a project file on its host: a backslash path on Windows, `/srv/app/src/a.ts` elsewhere. */
export function hostFilePath(root: string, path: string, win: boolean): string {
  if (!path) return root;
  return win ? `${root.replace(/\\$/, "")}\\${path.replaceAll("/", "\\")}` : `${root.replace(/\/$/, "")}/${path}`;
}

/* ---------- Copy Path/Reference ---------- */

/** Working directory of a tab: the focused pane's cwd (tmux and Herdr report it), else the project path. */
export function workingDir(tab: Pick<Tab, "panes">, focusedPaneId: string | undefined, projectPath: string): string {
  const pane = tab.panes.find((p) => p.id === focusedPaneId) ?? tab.panes[0];
  return pane?.cwd || projectPath;
}

/** `user@addr:path` for an SSH host, scp style; just the path on This computer. */
export function hostPathRef(h: Pick<Host, "kind" | "user" | "addr" | "name">, path: string): string {
  return h.kind === "local" ? path : `${h.user}@${h.addr || h.name}:${path}`;
}

/** The tmux or Herdr session name a tab is attached to, if it has one. */
export function runtimeSession(tab: Pick<Tab, "runtime">): string | undefined {
  const r = tab.runtime;
  return r && (r.kind === "tmux" || r.kind === "herdr") && r.session ? r.session : undefined;
}

/* ---------- Splits and moves ---------- */

export const MAX_PANES = 4;
export type SplitDir = "right" | "down";
export const layoutFor = (d: SplitDir): PaneLayout => (d === "right" ? "cols" : "rows");

/** Why a tab cannot take a new pane, or undefined. */
export function splitReason(tab: Pick<Tab, "type" | "panes">): string | undefined {
  if (isDocTab(tab)) return "File tabs do not split";
  if (!isSessionTab(tab)) return "Only terminal and agent tabs split";
  if (tab.panes.length >= MAX_PANES) return `A tab holds up to ${MAX_PANES} panes`;
  return undefined;
}

/** Adds a pane to a tab; the layout follows `layoutAfterAdd`. */
export function splitWith<T extends Pick<Tab, "panes" | "layout">>(tab: T, pane: Pane, d: SplitDir): T {
  return { ...tab, layout: layoutAfterAdd(tab.layout, d, tab.panes.length), panes: [...tab.panes, pane] };
}

/** Why a tab's panes cannot move into the active tab, or undefined. */
export function moveReason(source: Pick<Tab, "id" | "type" | "panes" | "windows">, target: Pick<Tab, "id" | "type" | "panes" | "windows"> | undefined): string | undefined {
  if (!target) return "No active tab in this project";
  if (source.id === target.id) return "Already the active tab";
  if (isDocTab(source)) return "File tabs do not split";
  if (!isSessionTab(source)) return "Only terminal and agent tabs move";
  if (!isSessionTab(target)) return "The active tab is not a terminal or agent tab";
  if (source.windows || target.windows) return "Tabs that switch tmux windows stay apart";
  if (source.panes.length + target.panes.length > MAX_PANES) return `A tab holds up to ${MAX_PANES} panes`;
  return undefined;
}

/** The active tab with the source tab's panes appended after its own. */
export function mergeInto<T extends Pick<Tab, "panes" | "layout">>(target: T, source: Pick<Tab, "panes">, d: SplitDir): T {
  return { ...target, layout: layoutAfterAdd(target.layout, d, target.panes.length), panes: [...target.panes, ...source.panes] };
}

/* ---------- Pane layouts ---------- */

/** A choice in the layout menu: a stored layout, or Single, which maximizes the focused pane and keeps the others running. */
export type LayoutChoice = "single" | PaneLayout;
export const LAYOUT_CHOICES: readonly { id: LayoutChoice; label: string }[] = [
  { id: "single", label: "Single" }, { id: "cols", label: "Side by Side" }, { id: "rows", label: "Stacked" }, { id: "grid", label: "Grid" }, { id: "main", label: "Main and Side" },
];
const MIN_PANES: Record<LayoutChoice, number> = { single: 1, cols: 2, rows: 2, grid: 3, main: 3 };
const ORDER: PaneLayout[] = ["cols", "rows", "grid", "main"];
export const isPaneLayout = (v: unknown): v is PaneLayout => typeof v === "string" && (ORDER as string[]).includes(v);
export const layoutLabel = (c: LayoutChoice) => LAYOUT_CHOICES.find((x) => x.id === c)?.label ?? c;

/** Why a layout does not fit a tab with `n` panes, or undefined. */
export function layoutReason(c: LayoutChoice, n: number): string | undefined {
  const min = MIN_PANES[c];
  return n >= min ? undefined : `Needs ${min} or more panes`;
}
export const fitsLayout = (c: LayoutChoice, n: number) => !layoutReason(c, n);
/** Side by Side for two panes, Grid from three on. One pane keeps the stored default. */
export const defaultLayout = (n: number): PaneLayout => (n >= 3 ? "grid" : n === 2 ? "cols" : "rows");
/** The layout a tab shows: its own when it fits the pane count, else the default for that count. One pane shows alone whatever is stored. */
export const fitLayout = (l: PaneLayout, n: number): PaneLayout => (n < 2 || (isPaneLayout(l) && fitsLayout(l, n)) ? l : defaultLayout(n));
/** The choice the menu marks: Single with one pane or while maximized, else the layout shown. */
export const currentChoice = (l: PaneLayout, n: number, maximized: boolean): LayoutChoice => (n < 2 || maximized ? "single" : fitLayout(l, n));

/** The next layout that fits, for the split shortcut and the palette: Side by Side, Stacked, Grid, Main and Side, then around. */
export function nextLayout(l: PaneLayout, n: number): PaneLayout {
  const fit = ORDER.filter((x) => fitsLayout(x, n));
  if (!fit.length) return l;
  return fit[(fit.indexOf(fitLayout(l, n)) + 1) % fit.length]!;
}

/** The layout after a split or a move adds panes to a tab that had `before`. From one pane, the direction decides.
 * A split along the current row or column grows it; Grid and Main and Side stay; a split across the other way becomes Grid. */
export function layoutAfterAdd(l: PaneLayout, d: SplitDir, before: number): PaneLayout {
  const want = layoutFor(d);
  if (before < 2) return want;
  const cur = fitLayout(l, before);
  return cur === want || cur === "grid" || cur === "main" ? cur : "grid";
}

/** A pane id, or a group of nodes laid out horizontally ("h", side by side) or vertically ("v", stacked). */
export type LayoutNode = string | { dir: "h" | "v"; kids: LayoutNode[] };
/** The nested groups a layout renders as. Grid: two rows of two; a third pane fills the bottom row.
 * Main and Side: the first pane on the left, the rest stacked on the right. */
export function layoutTree(l: PaneLayout, ids: string[]): LayoutNode | undefined {
  if (ids.length <= 1) return ids[0];
  const k = fitLayout(l, ids.length);
  const group = (dir: "h" | "v", kids: string[]): LayoutNode => (kids.length === 1 ? kids[0]! : { dir, kids });
  if (k === "cols") return { dir: "h", kids: ids };
  if (k === "rows") return { dir: "v", kids: ids };
  if (k === "grid") return { dir: "v", kids: [group("h", ids.slice(0, 2)), group("h", ids.slice(2))] };
  return { dir: "h", kids: [ids[0]!, group("v", ids.slice(1))] };
}

/** Equal sizes in percent for `n` panels. */
export const equalSizes = (n: number) => Array.from({ length: n }, () => 100 / n);
/** Sizes a split group starts with and returns to on Equalize Sizes: equal, except that Main and Side gives the main pane 60%. */
export const initialSizes = (l: PaneLayout, root: boolean, n: number) => (l === "main" && root && n === 2 ? [60, 40] : equalSizes(n));
/** Saved panel sizes when they still describe `n` panels (each at least 5%, summing to 100), else undefined. */
export function readSizes(v: unknown, n: number): number[] | undefined {
  if (!Array.isArray(v) || v.length !== n || !v.every((x) => typeof x === "number" && Number.isFinite(x) && x >= 5)) return undefined;
  const sum = (v as number[]).reduce((a, b) => a + b, 0);
  return Math.abs(sum - 100) <= 0.5 ? (v as number[]) : undefined;
}

/* ---------- Names ---------- */

export const NAME_MAX = 60;
export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

/** Trimmed, capped at NAME_MAX, never empty; `taken` names are refused without regard to case. */
export function checkName(raw: string, what: string, taken: string[] = []): NameCheck {
  const name = raw.trim();
  if (!name) return { ok: false, reason: `Enter a ${what}` };
  if (name.length > NAME_MAX) return { ok: false, reason: `Use ${NAME_MAX} characters or fewer` };
  if (taken.some((x) => x.toLowerCase() === name.toLowerCase())) return { ok: false, reason: `${name} is already used in this project` };
  return { ok: true, name };
}

/* ---------- Launch configs ---------- */

export interface ConfigPane { kind: "shell" | "agent"; shell?: string; agent?: string; cwd: string; title: string }
/** A saved tab layout. Opening it starts fresh panes; terminal output is never stored. */
export interface LaunchConfig { id: string; projectId: string; name: string; type: "terminal" | "agent"; shell: string; cwd: string; layout: Tab["layout"]; panes: ConfigPane[] }

/** Serialize a terminal or agent tab into a launch config. `shell` is the host's default for panes that name none. */
export function toConfig(tab: Pick<Tab, "type" | "panes" | "layout" | "projectId">, name: string, projectPath: string, shell: string, id: string): LaunchConfig {
  const panes: ConfigPane[] = tab.panes.map((p) => ({
    kind: p.kind, cwd: p.cwd || projectPath, title: p.title,
    ...(p.kind === "shell" ? { shell: p.shell ?? shell } : { agent: p.agent ?? p.title }),
  }));
  return { id, projectId: tab.projectId, name: name.trim().slice(0, NAME_MAX), type: tab.type === "agent" ? "agent" : "terminal", shell: panes.find((p) => p.shell)?.shell ?? shell, cwd: panes[0]?.cwd ?? projectPath, layout: tab.layout, panes };
}

/** Why a config cannot open on its host now, or undefined. */
export function configReason(c: LaunchConfig, h: Pick<Host, "name" | "status" | "agents" | "shells">): string | undefined {
  if (h.status !== "connected") return `${h.name} is ${h.status}`;
  const agent = c.panes.find((p) => p.kind === "agent" && !h.agents.includes(p.agent ?? ""));
  if (agent) return `${agent.agent} is not installed on ${h.name}`;
  const shell = c.panes.find((p) => p.kind === "shell" && h.shells.length > 0 && !h.shells.includes(p.shell ?? ""));
  if (shell) return `${shell.shell} is not on ${h.name}`;
  return undefined;
}

/** Stored configs, dropping anything malformed. */
export function readConfigs(raw: string | null): LaunchConfig[] {
  try {
    const v = JSON.parse(raw ?? "[]") as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter((c): c is LaunchConfig => !!c && typeof c === "object" && typeof (c as LaunchConfig).id === "string" && typeof (c as LaunchConfig).name === "string" && typeof (c as LaunchConfig).projectId === "string" && Array.isArray((c as LaunchConfig).panes) && (c as LaunchConfig).panes.length > 0)
      .map((c) => (isPaneLayout(c.layout) ? c : { ...c, layout: "rows" as const }));
  } catch { return []; }
}
