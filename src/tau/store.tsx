import { STATUS, allowedModes, canBeUnseen, sortAttention, canCancel, resolveCancel, connectionOf, needsInputCount, onTabClosed, paneSession, sessionsFrom, sortSessions, type AgentSession, type AgentStatus } from "./agents";
import { mergeSessions, placeSession, scanSummary, sessionKey, type DiscoveredSession, type HostInventory } from "./discovery";
import { endedText, enqueue, newShare, releaseTab, shareAct, startTunnel, stopTunnel, tick, addTunnelUser, type LinkExpiry, type Queue, type Share, type ShareScope, type Tunnel } from "./hosttools-logic";
import { isDirty, trySave, type Edit, type FNode } from "./files-logic";
import { dedupeAllTabs, type GoneSpace, applyOrder, reorder } from "./projects-logic";
import { saveDenied, textOf, trees as fileTreesData } from "./files-data";
import { EMPTY_PREFS, applyCheck, bindingOf, comboFromEvent, finishUpdate, readPrefs, resetGroup as resetPrefGroup, setValue, clearOverride, override as overridePref, value as prefValue, type AppUpdate, type Dep, type GroupId, type Prefs, type Val } from "./settings-logic";
import { initialDeps, DEP_SCENARIOS, type DepScenario } from "./settings-data";
import { plural } from "./copy";
import { bulkMessage, bulkTargets, configReason, defaultLayout, fileName, fitLayout, fitsLayout, isSessionTab, mergeInto, moveReason, nextLayout, planOpen, readConfigs, readSizes, selectAfterBulk, selectAfterClose, splitReason, splitWith, stripOrder, toConfig, type BulkKind, type DocKind, type LaunchConfig, type LayoutChoice, type SplitDir } from "./tabs-logic";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type SetStateAction } from "react";
import { initialInventory, initialDiscovered, scanResult, initialDetached, msysPath, AGENT_CMD, initialJobs, initialTunnels, initialVaults, initialIdentities, initialHostIdentity, HOME_PROJECT, LOCAL_ID, agentPane, changes, hosts as baseHosts, initialTabs, ports as basePorts, projects as baseProjects, promptFor, shellLabel, shellPane, uid, type Host, type Line, type Pane, type Port, type Project, type Tab } from "./data";

export type InspectorTab = "Files" | "Changes" | "Ports";
export type Startup = "restore" | "new" | "tools";
export interface Settings { startup: Startup }
export const defaultSettings: Settings = { startup: "restore" };
export type ToolSection = "Hosts" | "SFTP" | "Keys & vaults" | "Tunnels" | "Terminal tools";
export type MobileView = "Terminal" | "Files" | "Changes" | "Ports" | "More" | "New tab" | "Hosts" | "Panes" | "Compose" | "Preview" | "Host settings" | "Transfers" | "Keychain" | "Sharing" | "Needs you" | "Agents";
export type Overlay =
  | { kind: "attention" } | { kind: "addhost" } | { kind: "quit" } | { kind: "share"; paneId: string }
  | { kind: "confirm"; paneId: string; cmd: string; byAgent?: string } | { kind: "close-tab"; tabId: string } | { kind: "close-file"; tabId: string }
  | { kind: "delete-host"; hostId: string } | { kind: "session-info"; sessionId: string }
  | { kind: "project"; mode: "add"; hostId?: string } | { kind: "project"; mode: "rename" | "path"; projectId: string } | { kind: "remove-project"; projectId: string }
  | { kind: "settings"; group?: GroupId; hostId?: string }
  | { kind: "rename-tab"; tabId: string } | { kind: "rename-pane"; tabId: string; paneId: string } | { kind: "save-config"; tabId: string } | null;

export type ThemePref = "system" | "dark" | "light";
export type Platform = "windows" | "mac";
/** macOS, iPadOS and iOS read as "mac"; everything else as "windows". */
export const detectPlatform = (ua: string): Platform => (/Mac|iPhone|iPad|iPod/i.test(ua) ? "mac" : "windows");
export type WindowLife = "open" | "minimized" | "tray" | "quit";
export const resolveTheme = (pref: ThemePref, osDark: boolean): "dark" | "light" => (pref === "system" ? (osDark ? "dark" : "light") : pref);

/** Shortcut labels and real keys always agree: Ctrl on Windows/Linux, ⌘ on macOS. */
export const SHORTCUTS = {
  palette: { windows: "Ctrl+Shift+P", mac: "⌘⇧P" },
  save: { windows: "Ctrl+S", mac: "⌘S" },
  newTerminal: { windows: "Ctrl+Shift+T", mac: "⌘T" },
  split: { windows: "Ctrl+\\", mac: "⌘\\" },
  nav: { windows: "Ctrl+Shift+H", mac: "⌘⇧H" },
  settings: { windows: "Ctrl+,", mac: "⌘," },
  maximizePane: { windows: "Ctrl+Shift+Enter", mac: "⌘⇧Enter" },
  closePane: { windows: "Ctrl+Shift+X", mac: "⌘⇧X" },
} as const;
export type ShortcutId = keyof typeof SHORTCUTS;
/** Bindings the user recorded in Settings. Set by the store so labels everywhere read the same keys the app matches. */
let activePrefs: Prefs = EMPTY_PREFS;
export const setActivePrefs = (p: Prefs) => { activePrefs = p; };
export const shortcutLabel = (id: ShortcutId, p: Platform, prefs: Prefs = activePrefs) => bindingOf(prefs, id, p);
export function matchShortcut(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey?: boolean }, p: Platform, prefs: Prefs = activePrefs): ShortcutId | null {
  if (typeof e.key !== "string") return null;
  const c = comboFromEvent({ key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, shiftKey: e.shiftKey, altKey: !!e.altKey }, p); if (!c) return null;
  return (Object.keys(SHORTCUTS) as ShortcutId[]).find((id) => bindingOf(prefs, id, p) === c) ?? null;
}

/** v3: tabs carry origin and diff fields. */
const KEY = "tau.v3.workspace";
const THEME_KEY = "tau.v2.theme";
const SETTINGS_KEY = "tau.v2.settings";
export const PREFS_KEY = "tau.v2.prefs";
export const CONFIRMED_KEY = "tau.v2.confirmed";
export const REGIONS_KEY = "tau.v2.regions";
/** Agents region share of the sidebar (%), Hosts gets the rest. */
export const REGION_LIMITS = { min: 20, max: 75, def: 40 } as const;
export const clampRegion = (v: number) => Math.round(Math.min(REGION_LIMITS.max, Math.max(REGION_LIMITS.min, Number.isFinite(v) ? v : REGION_LIMITS.def)));
/** Owner decision: launch always goes straight to a terminal (restored workspace or a local shell). Start opens only from the palette or app menu. */
export const showStartAtLaunch = (_s: Settings, _hasWorkspace: boolean) => false;
/** Typed confirmation (spec 25.4): a high-impact command on a production host, typed by a person or proposed by an agent. */
export const needsTypedConfirm = (h: Pick<Host, "env">, cmd: string) => h.env === "production" && isDestructive(cmd);
export const SEEN_KEY = "tau.v2.seen";
/** Open work on a host, listed before deleting it from the app. */
export function deletionImpact(hostId: string, d: { projects: Project[]; tabs: Record<string, Tab[]>; sessions: AgentSession[]; tunnels: { hostId: string; name: string; state: string }[]; jobs: { id: string; file: string; state: string; from: { hostId: string }; to: { hostId: string } }[] }) {
  const pids = d.projects.filter((p) => p.hostId === hostId).map((p) => p.id);
  return {
    tabs: pids.flatMap((pid) => d.tabs[pid] ?? []),
    sessions: d.sessions.filter((s) => s.hostId === hostId),
    tunnels: d.tunnels.filter((t) => t.hostId === hostId && t.state === "active"),
    transfers: d.jobs.filter((j) => (j.from.hostId === hostId || j.to.hostId === hostId) && (j.state === "active" || j.state === "queued" || j.state === "paused")),
  };
}
export const LAYOUT_KEY = "tau.v2.layout";
export const FILES_KEY = "tau.v2.files";
/** Launch configs saved from the tab menu (Save as New Config). */
export const CONFIGS_KEY = "tau.v2.configs";
export const TREE_KEY = "tau.v2.tree";
/** Rail width and drag thresholds. Collapse once a drag goes below RAIL_COLLAPSE_AT; expand only past RAIL_EXPAND_AT. */
export const RAIL_W = 60;
export const RAIL_COLLAPSE_AT = 120;
export const RAIL_EXPAND_AT = 200;
export const railHysteresis = (width: number, isRail: boolean) => (isRail ? width <= RAIL_EXPAND_AT : width < RAIL_COLLAPSE_AT);
/** Tree node keys: `h:<hostId>` and `p:<projectId>`. Only explicitly closed nodes are stored, so new hosts start open. */
export const nodeKey = (kind: "h" | "p", id: string) => `${kind}:${id}`;

/** Panel widths in px per device (mobile never inherits desktop sizes), first-pane ratio (%) per two-pane tab, and panel sizes (%)
 * per split group of larger layouts, keyed `tabId:layout:path`. */
export interface PanelWidths { sidebar: number; inspector: number }
export interface LayoutPrefs { desktop: PanelWidths; mobile: PanelWidths; panes: Record<string, number>; splits?: Record<string, number[]> }
export const LAYOUT_DEFAULTS: LayoutPrefs = { desktop: { sidebar: 232, inspector: 248 }, mobile: { sidebar: 300, inspector: 320 }, panes: {} };
export const PANEL_LIMITS = { sidebar: { min: 184, max: 420 }, inspector: { min: 200, max: 460 }, pane: { min: 15, max: 85 } } as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export function readLayout(raw: string | null): LayoutPrefs {
  try {
    const j = JSON.parse(raw ?? "null") as Partial<LayoutPrefs> | null; if (!j) return LAYOUT_DEFAULTS;
    const w = (d: PanelWidths, x?: Partial<PanelWidths>): PanelWidths => ({ sidebar: clamp(Number(x?.sidebar) || d.sidebar, PANEL_LIMITS.sidebar.min, PANEL_LIMITS.sidebar.max), inspector: clamp(Number(x?.inspector) || d.inspector, PANEL_LIMITS.inspector.min, PANEL_LIMITS.inspector.max) });
    const splits = Object.fromEntries(Object.entries(j.splits ?? {}).filter(([, v]) => Array.isArray(v) && readSizes(v, v.length)));
    return { desktop: w(LAYOUT_DEFAULTS.desktop, j.desktop), mobile: w(LAYOUT_DEFAULTS.mobile, j.mobile), panes: Object.fromEntries(Object.entries(j.panes ?? {}).filter(([, v]) => typeof v === "number").map(([k, v]) => [k, clamp(v, PANEL_LIMITS.pane.min, PANEL_LIMITS.pane.max)])), ...(Object.keys(splits).length ? { splits } : {}) };
  } catch { return LAYOUT_DEFAULTS; }
}

/** Desktop startup rule: restore when possible, else a fresh local shell. Host tools only when chosen. */
export function startupAction(setting: Startup, hasSaved: boolean): "restore" | "new" | "tools" {
  if (setting === "tools") return "tools";
  if (setting === "restore" && hasSaved) return "restore";
  return "new";
}

const DESTRUCTIVE = /\b(rm\s+-rf?|drop\s+(table|database)|reboot|shutdown|systemctl\s+(restart|stop)|kubectl\s+delete|git\s+push\s+(-f|--force)|truncate)\b/i;
export const isDestructive = (cmd: string) => DESTRUCTIVE.test(cmd);

export const canLaunchAgent = (h: Pick<Host, "agents" | "status">, agent: string) => h.agents.includes(agent) && h.status === "connected";

export interface Attention { id: string; kind: "input"; text: string; sub: string; agent: string; since?: string; hostId: string; projectId: string; tabId?: string; paneId?: string }

interface Saved { projectId: string; tabs: Record<string, Tab[]>; selected: Record<string, string>; inspector: InspectorTab; inspectorOpen: boolean; shells: Record<string, string>; extraHosts: Host[]; extraProjects: Project[]; hintDismissed: boolean; hostOrder?: string[]; projectOrder?: string[] }

function simulate(cmd: string, host: Host, project: Project, shell: string): Line[] | "clear" {
  const c = cmd.trim();
  const out = (t: string, k: Line["k"] = "out"): Line => ({ k, t });
  if (!c) return [];
  if (c === "clear" || c === "cls") return "clear";
  if (c.includes("\n")) return [out(`Ran a ${c.split("\n").length}-line script (simulated)`, "muted")];
  if (c === "help") return [out("Simulated shell. Try: ls, pwd, git status, pnpm test, whoami, date, echo …", "muted")];
  if (c === "pwd") return [out(shell === "bash" && host.kind === "local" ? msysPath(project.path, host.home).replace(/^~/, msysPath(host.home, "")) : shell === "pwsh" ? `Path\n----\n${project.path}` : project.path)];
  if (c === "whoami") return [out(host.user)];
  if (c === "date") return [out(new Date().toUTCString())];
  if (c.startsWith("echo ")) return [out(c.slice(5))];
  if (c === "ls" || c === "dir" || c === "ls -la") return [out(project.id === HOME_PROJECT ? "Desktop  Documents  Downloads" : "src  tests  package.json  README.md  AGENTS.md")];
  if (c.startsWith("git status")) {
    const ch = changes[project.id] ?? [];
    if (!project.branch) return [out("fatal: not a git repository (or any of the parent directories): .git", "err")];
    return ch.length ? [out(`On branch ${project.branch}`), ...ch.map((x) => out(`  ${x.status === "A" ? "new file" : x.status === "D" ? "deleted" : x.status === "R" ? "renamed" : x.status === "U" ? "both modified" : "modified"}:   ${x.path}`, x.status === "D" ? "err" : "out"))] : [out(`On branch ${project.branch}`), out("nothing to commit, working tree clean", "muted")];
  }
  if (/^(pnpm|npm|yarn) (run )?test/.test(c)) return [out("✓ session.test.ts (12 tests)", "ok"), out("✓ refresh.test.ts (8 tests)", "ok"), out("      Tests  20 passed (20)"), out("   Duration  1.38s")];
  if (DESTRUCTIVE.test(c)) return [out(`${c.split(" ")[0]}: completed (simulated)`, "muted")];
  const bin = c.split(" ")[0]!;
  if (AGENT_CMD[bin] || Object.values(AGENT_CMD).includes(bin)) return [out(`Use New tab → Start an agent to launch ${bin} as its own session.`, "muted")];
  return [out(`${shell === "pwsh" ? `${bin}: The term '${bin}' is not recognized.` : `${bin}: command not found`}`, "err")];
}

function useTauState() {
  const [hosts, setHosts] = useState<Host[]>(baseHosts);
  const [projects, setProjects] = useState<Project[]>(baseProjects);
  const [tabs, setTabsRaw] = useState<Record<string, Tab[]>>(() => dedupeAllTabs(initialTabs()));
  const setTabs = useCallback((u: SetStateAction<Record<string, Tab[]>>) => setTabsRaw((m) => dedupeAllTabs(typeof u === "function" ? u(m) : u)), []);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [projectId, setProjectId] = useState<string>(HOME_PROJECT);
  const [focused, setFocused] = useState<Record<string, string>>({});
  const [maximized, setMaximized] = useState<string | null>(null);
  const [launcher, setLauncher] = useState(false);
  /** Projects whose Herdr space was removed on the host, and projects the user removed from Recent. */
  const [goneSpaces, setGoneSpaces] = useState<GoneSpace[]>([]);
  /** Restore banners the user dismissed; the entry stays on Start. */
  const [goneDismissed, setGoneDismissed] = useState<string[]>([]);
  const [hiddenRecent, setHiddenRecent] = useState<string[]>([]);
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [onboarding, setOnboarding] = useState<{ address: string } | null>(null);
  const [life, setLife] = useState<WindowLife>("open");
  const [frameMax, setFrameMax] = useState(true);
  const [prefs, setPrefsState] = useState<Prefs>(EMPTY_PREFS);
  const prefsLoaded = useRef(false);
  const theme = prefValue<ThemePref>(prefs, "appearance.theme");
  const [osDark, setOsDark] = useState(true);
  const [platform, setPlatform] = useState<Platform>("windows");
  // Start in the visitor's own platform; the prototype bar still switches it. Runs after mount so server and client render the same first frame.
  useEffect(() => { if (detectPlatform(typeof navigator === "undefined" ? "" : `${navigator.platform} ${navigator.userAgent}`) === "mac") setPlatform("mac"); }, []);
  const [tools, setTools] = useState<ToolSection | null>(null);
  const [palette, setPalette] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [mobileView, setMobileView] = useState<MobileView>("Terminal");
  const [inspector, setInspector] = useState<InspectorTab>("Files");
  const [queue, setQueue] = useState<Queue>(() => ({ jobs: initialJobs(), expanded: false }));
  const queueBusy = queue.jobs.some((j) => j.state === "active" || j.state === "queued");
  useEffect(() => { if (!queueBusy) return; const iv = setInterval(() => setQueue((q) => ({ ...q, jobs: tick(q.jobs, 0.5) })), 500); return () => clearInterval(iv); }, [queueBusy]);
  const transfers = queue.jobs;
  const addJobs = useCallback((jobs: Queue["jobs"]) => setQueue((q) => enqueue(q, jobs)), []);
  const [tunnels, setTunnels] = useState<Tunnel[]>(initialTunnels);
  const [vaults, setVaults] = useState(initialVaults);
  const [identities, setIdentities] = useState(initialIdentities);
  const [hostIdentity, setHostIdentity] = useState<Record<string, string>>(initialHostIdentity);
  const [shares, setShares] = useState<Record<string, Share>>({});
  const sharesRef = useRef(shares); sharesRef.current = shares;
  const [toolsHost, setToolsHost] = useState("dev-box");
  // Files: tree open state per project (persisted), hidden toggle, slow/denied folder state, editor edits, staging.
  const [treeOpen, setTreeOpen] = useState<Record<string, string[]>>({});
  const filesLoaded = useRef(false);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(FILES_KEY) ?? "{}"); if (v && typeof v === "object") setTreeOpen(v); } catch { /* ignore */ } filesLoaded.current = true; }, []);
  useEffect(() => { if (filesLoaded.current) try { localStorage.setItem(FILES_KEY, JSON.stringify(treeOpen)); } catch { /* ignore */ } }, [treeOpen]);
  const [folderState, setFolderState] = useState<Record<string, "loading" | "ok">>({});
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [savedText, setSavedText] = useState<Record<string, string>>({});
  const [staged, setStaged] = useState<Record<string, string[]>>({});
  const [committed, setCommitted] = useState<Record<string, string[]>>({});
  // Commit panel: paths rolled back to HEAD, local commits not pushed yet, and the last message per project (for Amend).
  const [reverted, setReverted] = useState<Record<string, string[]>>({});
  const [ahead, setAhead] = useState<Record<string, number>>({});
  const [lastCommit, setLastCommit] = useState<Record<string, string>>({});
  const [projTrees, setProjTrees] = useState<Record<string, FNode[]>>(() => ({ ...fileTreesData }));
  const updateHost = useCallback((id: string, patch: Partial<Host>) => setHosts((hs) => hs.map((h) => (h.id === id ? { ...h, ...patch } : h))), []);
  const [recent, setRecent] = useState<string[]>([]);
  const noteRecent = useCallback((id: string) => setRecent((r) => [id, ...r.filter((x) => x !== id)].slice(0, 5)), []);
  const [layout, setLayout] = useState<LayoutPrefs>(LAYOUT_DEFAULTS);
  const [layoutRev, setLayoutRev] = useState(0);
  /** Bumped per tab by Equalize Sizes so mounted split groups set equal sizes. */
  const [paneRev, setPaneRev] = useState<Record<string, number>>({});
  const layoutLoaded = useRef(false);
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const treeLoaded = useRef(false);
  const [reveal, setReveal] = useState<{ tabId: string; n: number } | null>(null);
  const [paletteScope, setPaletteScope] = useState<"all" | "projects">("all");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [navOpen, setNavOpen] = useState(true);
  const [ports, setPorts] = useState<Port[]>(basePorts);
  const [shells, setShells] = useState<Record<string, string>>(() => Object.fromEntries(baseHosts.map((h) => [h.id, h.defaultShell])));
  const [hintDismissed, setHintDismissed] = useState(false);
  const [firstLaunch, setFirstLaunch] = useState(false);
  const [booted, setBooted] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // Settings: one Prefs object (app values + host overrides), read after hydration, persisted after that.
  useEffect(() => { setPrefsState(readStoredPrefs()); prefsLoaded.current = true; }, []);
  useEffect(() => { setActivePrefs(prefs); if (prefsLoaded.current) try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch { /* ignore */ } }, [prefs]);
  const setPref = useCallback((id: string, v: Val, hostId?: string) => setPrefsState((p) => setValue(p, id, v, hostId)), []);
  const setPrefs = useCallback((fn: (p: Prefs) => Prefs) => setPrefsState(fn), []);
  const resetPrefGroupIn = useCallback((g: GroupId, hostId?: string) => setPrefsState((p) => resetPrefGroup(p, g, hostId)), []);
  const overrideIn = useCallback((id: string, hostId: string) => setPrefsState((p) => overridePref(p, id, hostId)), []);
  const clearOverrideIn = useCallback((id: string, hostId: string) => setPrefsState((p) => clearOverride(p, id, hostId)), []);
  const setTheme = useCallback((x: ThemePref) => setPref("appearance.theme", x), [setPref]);
  const showHidden = prefValue<boolean>(prefs, "files.hidden");
  const setShowHidden = useCallback((v: boolean | ((b: boolean) => boolean)) => setPrefsState((p) => setValue(p, "files.hidden", typeof v === "function" ? v(prefValue<boolean>(p, "files.hidden")) : v)), []);
  // Live appearance: fonts, sizes, density, motion and terminal look apply as soon as they change.
  useEffect(() => {
    const r = document.documentElement; const v = (id: string) => String(prefValue(prefs, id));
    const fallbackUi = '"Geist",ui-sans-serif,system-ui,"Segoe UI",sans-serif'; const fallbackMono = '"JetBrains Mono",ui-monospace,Consolas,monospace';
    r.style.setProperty("--font-sans", v("appearance.uiFont") === "system-ui" ? "system-ui,sans-serif" : `"${v("appearance.uiFont")}",${fallbackUi}`);
    r.style.setProperty("--font-mono", `"${v("terminal.font")}",${fallbackMono}`);
    r.style.setProperty("--term-size", `${v("terminal.size")}px`); r.style.setProperty("--term-lh", v("terminal.lineHeight"));
    r.dataset["uiSize"] = v("appearance.uiSize"); r.dataset["density"] = v("appearance.density"); r.dataset["motion"] = v("appearance.motion");
    r.dataset["termScheme"] = v("terminal.scheme"); r.dataset["ligatures"] = v("terminal.ligatures");
  }, [prefs]);
  const [depScenario, setDepScenario] = useState<DepScenario>("success");
  const [deps, setDeps] = useState<Dep[]>(initialDeps);
  const [appUpdate, setAppUpdate] = useState<AppUpdate>({ phase: "idle", current: "0.14.2", progress: 0 });
  const openSettings = useCallback((group?: GroupId, hostId?: string) => { setPalette(false); setLauncher(false); setOverlay({ kind: "settings", ...(group ? { group } : {}), ...(hostId ? { hostId } : {}) }); }, []);
  const toast = useCallback((m: string) => { setToastMsg(m); clearTimeout(timer.current); timer.current = setTimeout(() => setToastMsg(null), 3500); }, []);

  const project = projects.find((p) => p.id === projectId) ?? projects[0]!;
  const host = hosts.find((h) => h.id === project.hostId) ?? hosts[0]!;
  const projectTabs = useMemo(() => stripOrder(tabs[project.id] ?? []), [tabs, project.id]);
  const tab = projectTabs.find((t) => t.id === selected[project.id]) ?? projectTabs[0];
  const focusedPaneId = tab ? (focused[tab.id] ?? tab.panes[0]?.id) : undefined;

  const attention = useMemo<Attention[]>(() => {
    const list: Attention[] = [];
    for (const [pid, ts] of Object.entries(tabs)) {
      const p = projects.find((x) => x.id === pid); if (!p) continue;
      const h = hosts.find((x) => x.id === p.hostId)!;
      for (const t of ts) for (const pane of t.panes) if (pane.question) list.push({ id: pane.id, kind: "input", text: pane.question.text, agent: pane.agent ?? pane.title, ...(pane.since ? { since: pane.since } : {}), sub: `${p.name} on ${h.name}`, hostId: h.id, projectId: pid, tabId: t.id, paneId: pane.id });
    }
    return sortAttention(list);
  }, [tabs, hosts, projects]);
  /** Every agent session the user can reach, attached or not. Offline hosts keep their last-known rows. */
  const [detached, setDetached] = useState<AgentSession[]>(initialDetached);
  const [attaching, setAttaching] = useState<string | null>(null);
  /** One shared inventory of runtimes and discovered tmux/Herdr sessions per host. */
  const [inventory, setInventory] = useState<Record<string, HostInventory>>(initialInventory);
  const [discovered, setDiscovered] = useState<DiscoveredSession[]>(initialDiscovered);
  const [confirmed, setConfirmed] = useState<Record<string, string>>({});
  const confirmedLoaded = useRef(false);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(CONFIRMED_KEY) ?? "{}"); if (v && typeof v === "object") setConfirmed(Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === "string")) as Record<string, string>); } catch { /* ignore */ } confirmedLoaded.current = true; }, []);
  useEffect(() => { if (!confirmedLoaded.current) return; try { localStorage.setItem(CONFIRMED_KEY, JSON.stringify(confirmed)); } catch { /* ignore */ } }, [confirmed]);
  const [regionPct, setRegionPctState] = useState<number>(REGION_LIMITS.def);
  useEffect(() => { try { const v = localStorage.getItem(REGIONS_KEY); if (v) setRegionPctState(clampRegion(Number(v))); } catch { /* ignore */ } }, []);
  const setRegionPct = useCallback((v: number) => { const c = clampRegion(v); setRegionPctState(c); try { localStorage.setItem(REGIONS_KEY, String(c)); } catch { /* ignore */ } }, []);
  const [scenario, setScenario] = useState<import("./addhost-logic").Scenario>("success");
  const [startOpen, setStartOpen] = useState(false);
  // Scrollbar thumbs show while an area scrolls, then hide after a short delay (CSS reads .is-scrolling).
  useEffect(() => {
    const timers = new WeakMap<Element, ReturnType<typeof setTimeout>>();
    const on = (e: Event) => { const el = e.target instanceof Element ? e.target : document.scrollingElement; if (!el) return; el.classList.add("is-scrolling"); clearTimeout(timers.get(el)); timers.set(el, setTimeout(() => el.classList.remove("is-scrolling"), 900)); };
    document.addEventListener("scroll", on, true); return () => document.removeEventListener("scroll", on, true);
  }, []);
  const [scanning, setScanning] = useState<Record<string, boolean>>({});
  const scanAttempts = useRef<Record<string, number>>({});
  /** Seen results, per device (spec 2.2): opening on the phone does not clear the desktop mark. */
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => { try { setSeen(JSON.parse(localStorage.getItem(`${SEEN_KEY}.${device}`) ?? "[]")); } catch { setSeen([]); } }, [device]);
  const markSeen = useCallback((id: string) => setSeen((x) => { if (x.includes(id)) return x; const n = [...x, id]; try { localStorage.setItem(`${SEEN_KEY}.${device}`, JSON.stringify(n)); } catch { /* ignore */ } return n; }), [device]);
  /** Marks a result unseen again on this device (a swipe or the long-press menu on the phone). */
  const markUnseen = useCallback((id: string) => setSeen((x) => { if (!x.includes(id)) return x; const n = x.filter((y) => y !== id); try { localStorage.setItem(`${SEEN_KEY}.${device}`, JSON.stringify(n)); } catch { /* ignore */ } return n; }), [device]);
  const sessions = useMemo(() => sortSessions(sessionsFrom(tabs, projects, detached)).map((s) => (canBeUnseen(s) && !seen.includes(s.id) ? { ...s, unseen: true } : s)), [tabs, projects, detached, seen]);
  const needsInput = needsInputCount(sessions);
  /** Connection problems are their own indicator and never add to Needs input. */
  const connIssues = useMemo(() => ({ offline: hosts.filter((h) => h.kind === "ssh" && h.status === "offline"), attention: hosts.filter((h) => h.status === "attention"), reconnecting: hosts.filter((h) => connectionOf(h) === "Reconnecting") }), [hosts]);

  /** Open exactly the host and project branches that contain this tab, and ask the tree to scroll to it. */
  const revealPath = useCallback((pid: string, tabId: string) => {
    const hid = projects.find((x) => x.id === pid)?.hostId;
    setClosed((c) => { const n = { ...c }; n[nodeKey("p", pid)] = false; if (hid) delete n[nodeKey("h", hid)]; return n; });
    setReveal((r) => ({ tabId, n: (r?.n ?? 0) + 1 }));
  }, [projects]);
  const openProject = useCallback((pid: string, tabId?: string, paneId?: string, reveal = true) => {
    setProjectId(pid); setLauncher(false); setMaximized(null); setTools(null); setStartOpen(false);
    noteRecent(tabId ? `nav.tab.${tabId}` : `nav.project.${pid}`);
    if (tabId && reveal) revealPath(pid, tabId);
    if (!projects.find((x) => x.id === pid)?.branch) setInspector((i) => (i === "Changes" ? "Files" : i));
    if (tabId) setSelected((s) => ({ ...s, [pid]: tabId }));
    if (tabId && paneId) setFocused((f) => ({ ...f, [tabId]: paneId }));
  }, [projects, noteRecent, revealPath]);

  const selectTab = useCallback((id: string) => { setSelected((s) => ({ ...s, [projectId]: id })); setLauncher(false); noteRecent(`nav.tab.${id}`); }, [projectId, noteRecent]);

  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(TREE_KEY) ?? "{}"); if (v && typeof v === "object") setClosed(Object.fromEntries(Object.entries(v).filter(([k, x]) => /^[hpr]:/.test(k) && typeof x === "boolean")) as Record<string, boolean>); } catch { /* ignore */ } treeLoaded.current = true; }, []);
  useEffect(() => { if (!treeLoaded.current) return; try { localStorage.setItem(TREE_KEY, JSON.stringify(closed)); } catch { /* ignore */ } }, [closed]);
  /** Hosts and regions start open; project tab lists start collapsed (an explicit `false` entry means open). */
  const isOpen = useCallback((k: string) => (k.startsWith("p:") ? closed[k] === false : !closed[k]), [closed]);
  const toggleNode = useCallback((k: string, open?: boolean) => setClosed((c) => {
    const proj = k.startsWith("p:"); const cur = proj ? c[k] === false : !c[k]; const o = open ?? !cur; const n = { ...c };
    if (proj) { if (o) n[k] = false; else delete n[k]; } else if (o) delete n[k]; else n[k] = true;
    return n;
  }), []);
  const collapseAll = useCallback(() => setClosed(Object.fromEntries([...hosts.map((h) => [nodeKey("h", h.id), true]), ...projects.map((p) => [nodeKey("p", p.id), true])])), [hosts, projects]);
  const expandAll = useCallback(() => setClosed(Object.fromEntries(projects.map((p) => [nodeKey("p", p.id), false]))), [projects]);
  const revealActive = useCallback(() => { if (tab) revealPath(project.id, tab.id); }, [tab, project.id, revealPath]);
  const openPalette = useCallback((scope: "all" | "projects" = "all") => { setPaletteScope(scope); setPalette(true); }, []);

  // Layout: read after hydration, persist after that. Only explicit drags or Reset change it.
  useEffect(() => { try { setLayout(readLayout(localStorage.getItem(LAYOUT_KEY))); } catch { /* ignore */ } layoutLoaded.current = true; }, []);
  useEffect(() => { if (!layoutLoaded.current) return; try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(layout)); } catch { /* ignore */ } }, [layout]);
  const setPanelWidth = useCallback((which: keyof PanelWidths, px: number) => {
    const lim = PANEL_LIMITS[which]; const v = Math.round(clamp(px, lim.min, lim.max));
    setLayout((l) => (l[device][which] === v ? l : { ...l, [device]: { ...l[device], [which]: v } }));
  }, [device]);
  const setPaneRatio = useCallback((tabId: string, pct: number) => {
    const v = Math.round(clamp(pct, PANEL_LIMITS.pane.min, PANEL_LIMITS.pane.max) * 10) / 10;
    setLayout((l) => (l.panes[tabId] === v ? l : { ...l, panes: { ...l.panes, [tabId]: v } }));
  }, []);
  /** Sizes of one split group in a Grid, Main and Side, or a row or column of three or more panes. */
  const setSplitSizes = useCallback((key: string, sizes: number[]) => {
    const v = sizes.map((x) => Math.round(x * 10) / 10); if (!readSizes(v, v.length)) return;
    setLayout((l) => (l.splits?.[key]?.join() === v.join() ? l : { ...l, splits: { ...l.splits, [key]: v } }));
  }, []);
  /** Equalize Sizes: every split group of this tab back to equal sizes. Panes and sessions stay as they are. */
  const equalizePanes = useCallback((tabId: string) => {
    setLayout((l) => { const { [tabId]: _r, ...panes } = l.panes; const splits = Object.fromEntries(Object.entries(l.splits ?? {}).filter(([k]) => !k.startsWith(`${tabId}:`))); return { ...l, panes, splits }; });
    setPaneRev((r) => ({ ...r, [tabId]: (r[tabId] ?? 0) + 1 }));
  }, []);
  /** Sizes back to defaults on this device and for every split. Never closes tabs or sessions. */
  const resetLayout = useCallback(() => {
    setLayout((l) => ({ ...l, [device]: LAYOUT_DEFAULTS[device], panes: {}, splits: {} }));
    setLayoutRev((r) => r + 1); setNavOpen(true); setMaximized(null);
    toast(`Layout reset. Sidebar, inspector and split sizes back to defaults on ${device}`);
  }, [device, toast]);

  const addTab = useCallback((pid: string, t: Omit<Tab, "id" | "projectId">) => {
    const nt: Tab = { ...t, id: uid("t"), projectId: pid };
    setTabs((m) => ({ ...m, [pid]: [...(m[pid] ?? []), nt] }));
    setSelected((s) => ({ ...s, [pid]: nt.id }));
    setLauncher(false);
    return nt.id;
  }, []);

  const newShellTab = useCallback((shell?: string, pid = projectId) => {
    const p = projects.find((x) => x.id === pid)!; const sh = shell ?? shells[p.hostId] ?? "bash";
    return addTab(pid, { type: "terminal", name: shellLabel(sh) === "PowerShell" ? "pwsh" : sh, layout: "rows", panes: [shellPane(p.hostId, p.path, sh, (sh === "pwsh" ? [{ k: "muted", t: "PowerShell 7.4.6" }] : sh === "cmd" ? [{ k: "muted", t: "Microsoft Windows [Version 10.0.22631.4460]" }] : []))] });
  }, [addTab, projectId, projects, shells, hosts]);

  /** Only agents preflight found on the host can launch; otherwise returns null and nothing starts. */
  const newAgentTab = useCallback((agent: string) => {
    if (!canLaunchAgent(host, agent)) return null;
    const pane = agentPane(agent, project.path, undefined, undefined, "starting", { task: agent, since: hhmm(), started: Date.now() });
    const id = addTab(projectId, { type: "agent", name: agent, layout: "rows", panes: [pane] });
    // Idle only once the agent itself printed its ready prompt.
    setTimeout(() => mapPane(pane.id, (x) => (x.agentStatus === "starting" ? { ...x, agentStatus: "idle", since: hhmm(), lines: [...x.lines, { k: "out", t: `${agent} ready, waiting for a task` }] } : x)), 900);
    return id;
  }, [addTab, projectId, project.path, host]); // eslint-disable-line react-hooks/exhaustive-deps

  const openRouteTab = useCallback((type: "preview" | "settings", pid: string = projectId) => {
    if (type === "settings") { const hid = projects.find((x) => x.id === pid)?.hostId; openSettings("terminal", hid); return ""; }
    if (pid !== projectId) { setProjectId(pid); setTools(null); }
    const existing = (tabs[pid] ?? []).find((t) => t.type === type);
    const id = existing ? existing.id : addTab(pid, { type, name: type === "preview" ? "Web preview" : "Host settings", layout: "rows", panes: [] });
    if (existing) { setSelected((s) => ({ ...s, [pid]: existing.id })); setLauncher(false); }
    if (type === "preview") { const pt = ports.find((x) => x.projectId === pid && x.preview); if (pt) setTunnels((ts) => { const tn = ts.find((x) => x.portId === pt.id); return tn ? addTunnelUser(ts, tn.id, id) : ts; }); }
    return id;
  }, [tabs, projectId, addTab, ports, projects, openSettings]);

  /** ⌘T: always a new local terminal — in the current local project, else Home. */
  const newLocalTerminal = useCallback(() => {
    const pid = project.hostId === LOCAL_ID ? project.id : HOME_PROJECT;
    setProjectId(pid); setTools(null);
    return newShellTab(shells[LOCAL_ID], pid);
  }, [project, newShellTab, shells]);

  const closeTab = useCallback((tabId: string, mode: "detach" | "end") => {
    const t = Object.values(tabs).flat().find((x) => x.id === tabId); if (!t) return;
    const p = projects.find((x) => x.id === t.projectId);
    if (mode === "detach" && p) { const kept = t.panes.filter((x) => x.kind === "agent").map((x) => onTabClosed(paneSession(x, t, p))); if (kept.length) setDetached((d) => [...d.filter((y) => !kept.some((k) => k.id === y.id)), ...kept]); }
    setTabs((m) => ({ ...m, [t.projectId]: (m[t.projectId] ?? []).filter((x) => x.id !== tabId) }));
    setSelected((s) => ({ ...s, [t.projectId]: selectAfterClose(stripOrder(tabs[t.projectId] ?? []), tabId, s[t.projectId]) }));
    setOverlay(null);
    if (t.type === "preview") setTunnels((ts) => releaseTab(ts, tabId));
    if (t.type === "file") return;
    toast(t.type === "diff" ? `Diff of ${t.name} closed` : t.type === "preview" ? "Preview closed. Dev server and tunnel keep running." : mode === "detach" ? `${t.name} detached. Session keeps running on the host.` : `${t.name} ended`);
  }, [tabs, toast, projects]);

  /** Opens a project file as a file or diff tab, or focuses the tab that already shows it (one per path per kind).
   * A preview open (single click in the tree) reuses the preview file tab instead of adding one. */
  const openDoc = useCallback((kind: DocKind, file: string, mode: "preview" | "keep", pid: string = projectId) => {
    if (pid !== projectId) { setProjectId(pid); setTools(null); }
    const list = tabs[pid] ?? []; const plan = planOpen(list, kind, file, mode);
    setLauncher(false); setMaximized(null);
    if (plan.kind === "add") return addTab(pid, { type: kind, name: fileName(file), layout: "rows", panes: [], ...(kind === "file" ? { filePath: file } : { diffFile: file }), ...(plan.transient ? { transient: true } : {}) });
    setTabs((m) => ({ ...m, [pid]: (m[pid] ?? []).map((x) => {
      if (x.id !== plan.id) return x;
      if (plan.kind === "replace") return { ...x, filePath: file, name: fileName(file) };
      if (!plan.keep) return x;
      const { transient: _t, ...rest } = x; return rest;
    }) }));
    setSelected((s) => ({ ...s, [pid]: plan.id }));
    return plan.id;
  }, [projectId, tabs, addTab]);
  const openFile = useCallback((file: string, opts: { keep?: boolean; pid?: string } = {}) => openDoc("file", file, opts.keep ? "keep" : "preview", opts.pid), [openDoc]);
  const openDiff = useCallback((file: string, pid?: string) => openDoc("diff", file, "keep", pid), [openDoc]);
  /** A preview file tab becomes a normal tab: on edit, pin or double click. */
  const keepTab = useCallback((tabId: string) => setTabs((m) => {
    const pid = Object.keys(m).find((k) => m[k]!.some((x) => x.id === tabId && x.transient)); if (!pid) return m;
    return { ...m, [pid]: m[pid]!.map((x) => { if (x.id !== tabId) return x; const { transient: _t, ...rest } = x; return rest; }) };
  }), []);
  /** Save as: the file tab now shows the new file. */
  const retargetFile = useCallback((tabId: string, file: string) => setTabs((m) => Object.fromEntries(Object.entries(m).map(([k, ts]) => [k, ts.map((x) => (x.id === tabId ? { ...x, filePath: file, name: fileName(file) } : x))]))), []);
  /** A file tab with text that differs from the saved file. */
  const tabDirty = useCallback((x: Tab) => { if (x.type !== "file" || !x.filePath) return false; const k = `${x.projectId}:${x.filePath}`; return isDirty(edits[k], savedText[k] ?? textOf(x.filePath) ?? ""); }, [edits, savedText]);
  /** With auto save on, closing a file tab saves its pending edits first, the way the pause would have. False when it cannot. */
  const flushSave = useCallback((x: Tab) => {
    const p = projects.find((y) => y.id === x.projectId); const h = p && hosts.find((y) => y.id === p.hostId);
    const k = `${x.projectId}:${x.filePath ?? ""}`; const e = edits[k];
    if (!e || e.error || !h || h.env === "production" || prefValue<string>(prefs, "files.autoSave") === "off") return false;
    const r = trySave(e, saveDenied[k]);
    if (r.saved === undefined) { setEdits((m) => ({ ...m, [k]: r.edit })); return false; }
    setSavedText((m) => ({ ...m, [k]: r.saved! })); setEdits((m) => { const { [k]: _x, ...rest } = m; return rest; });
    return true;
  }, [projects, hosts, edits, prefs]);
  /** Close from the strip, the menu or a middle click: sessions ask Detach or End, a file with unsaved edits asks to save, the rest close. */
  const requestClose = useCallback((tabId: string) => {
    const x = Object.values(tabs).flat().find((y) => y.id === tabId); if (!x) return;
    if (isSessionTab(x)) setOverlay({ kind: "close-tab", tabId });
    else if (tabDirty(x) && !flushSave(x)) setOverlay({ kind: "close-file", tabId });
    else closeTab(tabId, "end");
  }, [tabs, tabDirty, flushSave, closeTab]);

  /** Restore session for a project whose Herdr space is gone. Every path says what happened; none recreates the space. */
  const resolveGone = useCallback((pid: string, action: "fresh" | "tmux" | "remove", tmuxTabId?: string) => {
    setGoneSpaces((g) => g.filter((x) => x.projectId !== pid));
    if (action === "remove") { setHiddenRecent((r) => [...new Set([...r, pid])]); toast("Removed from Recent. The folder on the host is unchanged."); return; }
    setProjects((ps) => ps.map((p) => { if (p.id !== pid) return p; const { herdrSpace: _gone, ...rest } = p; return { ...rest, source: "manual" as const }; }));
    setStartOpen(false);
    if (action === "tmux" && tmuxTabId) { openProject(pid, tmuxTabId); toast("Reattached tmux tabs. Herdr tabs cannot be recovered."); return; }
    openProject(pid); newShellTab(undefined, pid); toast("Opened with a fresh terminal. Herdr tabs cannot be recovered.");
  }, [openProject, newShellTab, toast]);

  const mapPane = useCallback((paneId: string, fn: (p: Pane) => Pane) => setTabs((m) => Object.fromEntries(Object.entries(m).map(([k, ts]) => [k, ts.map((t) => ({ ...t, panes: t.panes.map((p) => (p.id === paneId ? fn(p) : p)) }))]))), []);
  const startShare = useCallback((paneId: string, opts: { scope?: ShareScope; linkExpiry?: LinkExpiry } = {}) => {
    if (sharesRef.current[paneId]?.active) return;
    const s = newShare(paneId, opts);
    setShares((m) => ({ ...m, [paneId]: s }));
  }, []);
  const share = useCallback((paneId: string, a: Parameters<typeof shareAct>[1]) => {
    const cur = sharesRef.current[paneId];
    if (a.t === "end" && cur?.active) toast(endedText(cur.participants.length));
    setShares((m) => (m[paneId] ? { ...m, [paneId]: shareAct(m[paneId]!, a) } : m));
  }, [toast]);
  const findPane = useCallback((paneId: string) => { for (const ts of Object.values(tabs)) for (const t of ts) { const p = t.panes.find((x) => x.id === paneId); if (p) return { tab: t, pane: p }; } return null; }, [tabs]);

  const toggleSplit = useCallback(() => {
    if (!tab || !isSessionTab(tab)) { toast("Split is available in terminal and agent tabs"); return; }
    if (tab.panes.length === 1) {
      const np = shellPane(host.id, project.path, shells[host.id] ?? "bash", []);
      setTabs((m) => ({ ...m, [project.id]: (m[project.id] ?? []).map((t) => (t.id === tab.id ? { ...t, layout: "cols", panes: [...t.panes, np] } : t)) }));
      setFocused((f) => ({ ...f, [tab.id]: np.id }));
    } else setTabs((m) => ({ ...m, [project.id]: (m[project.id] ?? []).map((t) => (t.id === tab.id ? { ...t, layout: nextLayout(t.layout, t.panes.length) } : t)) }));
    setMaximized(null);
  }, [tab, host, project, shells, toast]);
  /** The layout menu: Single maximizes the focused pane and keeps the others running; any other choice shows every pane in that layout. */
  const setTabLayout = useCallback((tabId: string, c: LayoutChoice) => {
    const x = Object.values(tabs).flat().find((y) => y.id === tabId); if (!x || !isSessionTab(x) || !fitsLayout(c, x.panes.length)) return;
    if (c === "single") { if (x.panes.length > 1) setMaximized(tabId); return; }
    setTabs((m) => ({ ...m, [x.projectId]: (m[x.projectId] ?? []).map((y) => (y.id === tabId ? { ...y, layout: c } : y)) }));
    setMaximized((mx) => (mx === tabId ? null : mx));
  }, [tabs]);

  const closePane = useCallback((paneId: string) => {
    if (!tab) return;
    setTabs((m) => ({ ...m, [project.id]: (m[project.id] ?? []).map((t) => { if (t.id !== tab.id) return t; const panes = t.panes.filter((p) => p.id !== paneId); return { ...t, panes, layout: fitLayout(t.layout, panes.length) }; }) }));
    setFocused((f) => ({ ...f, [tab.id]: tab.panes.find((p) => p.id !== paneId)?.id ?? "" }));
    setMaximized(null);
  }, [tab, project.id]);

  const focusPane = useCallback((tabId: string, paneId: string) => setFocused((f) => ({ ...f, [tabId]: paneId })), []);

  /* ---------- Tab menu: bulk close, pin, rename, split, move, launch configs ---------- */
  const tabById = useCallback((id: string) => Object.values(tabs).flat().find((x) => x.id === id), [tabs]);
  /** Close the unpinned tabs a bulk action covers: previews close, terminal and agent tabs detach. One toast. */
  const closeTabs = useCallback((anchorId: string, kind: BulkKind) => {
    const anchor = tabById(anchorId); if (!anchor) return;
    const pid = anchor.projectId; const strip = stripOrder(tabs[pid] ?? []);
    const targets = bulkTargets(strip, anchorId, kind); if (!targets.length) return;
    // Files with unsaved edits stay open; the toast says how many.
    const gone = targets.filter((x) => !tabDirty(x)); const kept = targets.length - gone.length;
    const ids = gone.map((x) => x.id); const p = projects.find((x) => x.id === pid);
    if (p) { const kept = gone.flatMap((x) => x.panes.filter((y) => y.kind === "agent").map((y) => onTabClosed(paneSession(y, x, p)))); if (kept.length) setDetached((d) => [...d.filter((y) => !kept.some((k) => k.id === y.id)), ...kept]); }
    setTabs((m) => ({ ...m, [pid]: (m[pid] ?? []).filter((x) => !ids.includes(x.id)) }));
    setSelected((s) => ({ ...s, [pid]: selectAfterBulk(strip, ids, s[pid] ?? strip[0]?.id, anchorId) }));
    for (const x of gone) if (x.type === "preview") setTunnels((ts) => releaseTab(ts, x.id));
    if (maximized && ids.includes(maximized)) setMaximized(null);
    toast(bulkMessage(gone, kept));
  }, [tabById, tabs, projects, maximized, toast, tabDirty]);
  const togglePin = useCallback((tabId: string) => {
    const x = tabById(tabId); if (!x) return;
    setTabs((m) => ({ ...m, [x.projectId]: (m[x.projectId] ?? []).map((y) => { if (y.id !== tabId) return y; if (y.pinned) { const { pinned: _p, ...rest } = y; return rest; } const { transient: _t, ...rest } = y; return { ...rest, pinned: true }; }) }));
  }, [tabById]);
  const renameTab = useCallback((tabId: string, name: string) => {
    const x = tabById(tabId); if (!x || !name.trim()) return;
    setTabs((m) => ({ ...m, [x.projectId]: (m[x.projectId] ?? []).map((y) => (y.id === tabId ? { ...y, name: name.trim() } : y)) }));
  }, [tabById]);
  const renamePane = useCallback((paneId: string, title: string) => { if (title.trim()) mapPane(paneId, (p) => ({ ...p, title: title.trim() })); }, [mapPane]);
  /** Split Right / Split Down: a new shell pane on the tab's host, in the project folder, with the host's shell. */
  const splitTab = useCallback((tabId: string, d: SplitDir) => {
    const x = tabById(tabId); if (!x || splitReason(x)) return;
    const p = projects.find((y) => y.id === x.projectId); const hid = p?.hostId ?? host.id;
    const np = shellPane(hid, p?.path ?? project.path, shells[hid] ?? "bash", []);
    setTabs((m) => ({ ...m, [x.projectId]: (m[x.projectId] ?? []).map((y) => (y.id === tabId ? splitWith(y, np, d) : y)) }));
    setSelected((s) => ({ ...s, [x.projectId]: tabId })); setFocused((f) => ({ ...f, [tabId]: np.id })); setMaximized(null);
  }, [tabById, projects, host.id, project.path, shells]);
  /** Split and Move: the source tab's panes join the target tab, and the source tab goes away. No session ends. */
  const moveTabInto = useCallback((sourceId: string, targetId: string, d: SplitDir) => {
    const src = tabById(sourceId); const dst = tabById(targetId);
    if (!src || !dst || src.projectId !== dst.projectId || moveReason(src, dst)) return;
    const pid = dst.projectId; const first = (focused[src.id] && src.panes.some((y) => y.id === focused[src.id]) ? focused[src.id] : src.panes[0]?.id) ?? "";
    setTabs((m) => ({ ...m, [pid]: (m[pid] ?? []).filter((y) => y.id !== sourceId).map((y) => (y.id === targetId ? mergeInto(y, src, d) : y)) }));
    setSelected((s) => ({ ...s, [pid]: targetId })); if (first) setFocused((f) => ({ ...f, [targetId]: first })); setMaximized(null);
    toast(`Moved ${src.name} into ${dst.name}`);
  }, [tabById, focused, toast]);
  const [configs, setConfigs] = useState<LaunchConfig[]>([]);
  const configsLoaded = useRef(false);
  useEffect(() => { try { setConfigs(readConfigs(localStorage.getItem(CONFIGS_KEY))); } catch { /* ignore */ } configsLoaded.current = true; }, []);
  useEffect(() => { if (configsLoaded.current) try { localStorage.setItem(CONFIGS_KEY, JSON.stringify(configs)); } catch { /* ignore */ } }, [configs]);
  const saveConfig = useCallback((tabId: string, name: string) => {
    const x = tabById(tabId); if (!x || (x.type !== "terminal" && x.type !== "agent")) return;
    const p = projects.find((y) => y.id === x.projectId); if (!p) return;
    const c = toConfig(x, name, p.path, shells[p.hostId] ?? "bash", uid("cfg"));
    setConfigs((cs) => [...cs, c]); toast(`Saved config ${c.name}`);
  }, [tabById, projects, shells, toast]);
  /** Open a saved config as a new tab with fresh panes in the same layout. */
  const openConfig = useCallback((configId: string) => {
    const c = configs.find((x) => x.id === configId); if (!c) return null;
    const p = projects.find((x) => x.id === c.projectId); const h = p && hosts.find((x) => x.id === p.hostId);
    if (!p || !h || configReason(c, h)) return null;
    const agents: string[] = [];
    const panes = c.panes.map((cp): Pane => {
      if (cp.kind === "agent" && cp.agent) { const ap = { ...agentPane(cp.agent, cp.cwd, undefined, undefined, "starting", { task: cp.agent, since: hhmm(), started: Date.now() }), title: cp.title, cwd: cp.cwd }; agents.push(ap.id); return ap; }
      const sh = cp.shell ?? c.shell;
      return { ...shellPane(h.id, cp.cwd, sh, sh === "pwsh" ? [{ k: "muted", t: "PowerShell 7.4.6" }] : []), title: cp.title, cwd: cp.cwd };
    });
    if (p.id !== projectId) { setProjectId(p.id); setTools(null); }
    const id = addTab(p.id, { type: c.type, name: c.name, layout: c.layout, panes });
    for (const a of agents) setTimeout(() => mapPane(a, (x) => (x.agentStatus === "starting" ? { ...x, agentStatus: "idle", since: hhmm(), lines: [...x.lines, { k: "out", t: `${x.agent} ready, waiting for a task` }] } : x)), 900);
    return id;
  }, [configs, projects, hosts, projectId, addTab, mapPane]);

  /** Returns "confirm" when a destructive command targets a production host. */
  const runCommand = useCallback((paneId: string, cmd: string, confirmed = false): "ok" | "confirm" => {
    const found = findPane(paneId); if (!found) return "ok";
    const p = projects.find((x) => x.id === found.tab.projectId)!; const h = hosts.find((x) => x.id === p.hostId)!;
    if (h.status !== "connected") { toast(`${h.name} is not connected`); return "ok"; }
    if (needsTypedConfirm(h, cmd) && !confirmed) { setOverlay({ kind: "confirm", paneId, cmd }); return "confirm"; }
    const sh = found.pane.shell ?? "bash";
    const res = simulate(cmd, h, p, sh);
    const pr: Line = { k: "prompt", t: promptFor(h.id, p.path, sh), cmd, ms: 20 + ((cmd.length * 37) % 900) };
    mapPane(paneId, (x) => ({ ...x, lines: res === "clear" ? [] : [...x.lines, pr, ...res] }));
    if (confirmed) setOverlay(null);
    return "ok";
  }, [findPane, projects, hosts, mapPane, toast]);

  const answer = useCallback((paneId: string, idx: number, confirmed = false) => {
    const found = findPane(paneId); if (!found?.pane.question) return;
    const q = found.pane.question;
    const h = hosts.find((x) => x.id === projects.find((p) => p.id === found.tab.projectId)?.hostId);
    // An agent's tool call on production needs the same typed confirmation as a person typing it.
    if (idx === 0 && q.command && h && needsTypedConfirm(h, q.command) && !confirmed) { setOverlay({ kind: "confirm", paneId, cmd: q.command, byAgent: found.pane.agent ?? found.pane.title }); return; }
    if (confirmed) setOverlay(null);
    mapPane(paneId, (x) => { const { question: _q, ...rest } = x; return { ...rest, agentStatus: "working", since: hhmm(), lines: [...x.lines, { k: "out", t: q.text }, { k: "user", t: `❯ ${idx + 1}. ${q.options[idx]}` }, { k: "muted", t: "Continuing with your choice…" }] }; });
    setTimeout(() => mapPane(paneId, (x) => ({ ...x, agentStatus: "completed", since: hhmm(), ...(x.source ? { source: { ...x.source, evidence: `Turn ended with success at ${hhmm()} (${x.source.kind === "hook" ? "Stop event" : "end of turn reported"})` } } : {}), lines: [...x.lines, ...(q.command && idx === 0 ? [{ k: "out" as const, t: `  ⎿  ${q.command} exited 0` }] : [{ k: "ok" as const, t: "✓ Applied choice and re-ran affected tests" }]), { k: "out", t: "Done. Review the changes when ready." }] })), 1600);
  }, [findPane, mapPane, hosts, projects]);

  const sendToAgent = useCallback((paneId: string, text: string) => {
    if (!text.trim()) return;
    mapPane(paneId, (x) => ({ ...x, agentStatus: "working", since: hhmm(), lines: [...x.lines, { k: "user", t: `❯ ${text}` }, { k: "muted", t: "Working…" }] }));
    setTimeout(() => mapPane(paneId, (x) => ({ ...x, agentStatus: "completed", since: hhmm(), ...(x.source ? { source: { ...x.source, evidence: `Turn ended with success at ${hhmm()} (${x.source.kind === "hook" ? "Stop event" : "end of turn reported"})` } } : {}), lines: [...x.lines, { k: "ok", t: "✓ Read relevant files" }, { k: "out", t: "Done (simulated agent response)." }] })), 1400);
  }, [mapPane]);

  const reconnect = useCallback((hostId: string) => {
    const h = hosts.find((x) => x.id === hostId); if (!h || h.kind === "local" || h.status === "reconnecting") return;
    setHosts((hs) => hs.map((x) => (x.id === hostId ? { ...x, status: "reconnecting" } : x)));
    setTimeout(() => {
      setHosts((hs) => hs.map((x) => (x.id === hostId ? { ...x, status: "connected" } : x)));
      const pids = projects.filter((p) => p.hostId === hostId).map((p) => p.id);
      setTabs((m) => Object.fromEntries(Object.entries(m).map(([k, ts]) => [k, pids.includes(k) ? ts.map((t) => ({ ...t, panes: t.panes.map((p) => ({ ...p, lines: [...p.lines, { k: "ok" as const, t: `Reattached to existing ${h.runtime} session, output preserved` }] })) })) : ts])));
      toast(`${h.name} reconnected. ${h.runtime} session reattached.`);
    }, 1800);
  }, [hosts, projects, projectId, openProject, toast]);

  const disconnect = useCallback((hostId: string) => { setHosts((hs) => hs.map((x) => (x.id === hostId ? { ...x, status: "offline", lastSeen: hhmm() } : x))); const h = hosts.find((x) => x.id === hostId); toast(`Disconnected from ${h?.name ?? "host"}. Session state unknown until reconnect.`); }, [toast, hosts]);
  /** What deleting a host from the app touches (spec 4.1). Nothing on the machine itself is deleted. */
  const hostImpact = useCallback((hostId: string) => deletionImpact(hostId, { projects, tabs, sessions, tunnels, jobs: queue.jobs }), [projects, tabs, sessions, tunnels, queue.jobs]);
  const deleteHost = useCallback((hostId: string, mode: "detach" | "end") => {
    const h = hosts.find((x) => x.id === hostId); if (!h || h.kind === "local") return;
    const pids = projects.filter((p) => p.hostId === hostId).map((p) => p.id);
    const imp = deletionImpact(hostId, { projects, tabs, sessions, tunnels, jobs: queue.jobs });
    setHosts((hs) => hs.filter((x) => x.id !== hostId)); setProjects((ps) => ps.filter((p) => p.hostId !== hostId));
    setTabs((m) => Object.fromEntries(Object.entries(m).filter(([pid]) => !pids.includes(pid))));
    setDetached((d) => d.filter((x) => x.hostId !== hostId));
    setTunnels((ts) => ts.filter((x) => x.hostId !== hostId));
    setQueue((q) => ({ ...q, jobs: q.jobs.map((j) => (imp.transfers.some((x) => x.id === j.id) ? { ...j, state: "cancelled" as const } : j)) }));
    if (pids.includes(projectId)) setProjectId(HOME_PROJECT);
    setOverlay(null);
    const persistent = h.runtime === "tmux" || h.runtime === "herdr";
    toast(mode === "detach" ? `Removed ${h.name} from Tauminus. ${persistent ? `Its ${h.runtime} sessions keep running on the host.` : "Plain SSH sessions ended with their tabs."}` : `Removed ${h.name} from Tauminus and ended its ${plural(imp.sessions.length + imp.tabs.length, "session")}. Files on the host are unchanged.`);
  }, [hosts, projects, tabs, sessions, tunnels, queue.jobs, projectId, toast]);

  /** Rescan one host: preflight runtimes and list reachable sessions. Results merge by stable session key. */
  const rescan = useCallback((hostId: string) => {
    const h = hosts.find((x) => x.id === hostId); if (!h || h.kind === "local" || scanning[hostId]) return;
    if (h.status !== "connected") { toast(`Cannot rescan ${h.name}: ${h.status === "offline" ? "disconnected" : "reconnecting"}`); return; }
    setScanning((x) => ({ ...x, [hostId]: true }));
    const attempt = scanAttempts.current[hostId] ?? 0; scanAttempts.current[hostId] = attempt + 1;
    setTimeout(() => {
      const r = scanResult(hostId, attempt);
      setScanning((x) => ({ ...x, [hostId]: false }));
      if (!r) return;
      const inv: HostInventory = { ...r.inv, scannedAt: hhmm() };
      setInventory((m) => ({ ...m, [hostId]: inv }));
      setDiscovered((prev) => {
        const { merged, added } = r.inv.error ? { merged: prev, added: 0 } : mergeSessions(prev, hostId, r.sessions);
        toast(scanSummary(h, inv, merged, added, projects, hosts, confirmed));
        return merged;
      });
    }, 1100);
  }, [hosts, projects, confirmed, scanning, toast]);

  /** Persistent runtime sessions on a host, from the shared inventory and attached tabs. */
  const runtimeSessions = useCallback((hostId: string, name: Dep["name"]) => {
    const kind = name === "tmux" ? "tmux" : "herdr";
    const pids = projects.filter((p) => p.hostId === hostId).map((p) => p.id);
    const n = discovered.filter((d) => d.hostId === hostId && d.runtime === kind).length + pids.flatMap((pid) => tabs[pid] ?? []).filter((t) => t.runtime?.kind === kind && !t.discoveredKey).length;
    return depScenario === "sessions" ? Math.max(n, 2) : n;
  }, [projects, discovered, tabs, depScenario]);
  const patchDep = useCallback((hostId: string, name: Dep["name"], fn: (d: Dep) => Dep) => setDeps((ds) => ds.map((d) => (d.hostId === hostId && d.name === name ? fn(d) : d))), []);
  /** Check one dependency on one host. A failed check keeps the last known version and reads "Check failed". */
  const checkDep = useCallback((hostId: string, name: Dep["name"]) => {
    const h = hosts.find((x) => x.id === hostId); if (!h) return;
    patchDep(hostId, name, (d) => ({ ...d, phase: "checking" }));
    setTimeout(() => {
      const offline = h.status !== "connected" || depScenario === "offline";
      patchDep(hostId, name, (d) => {
        if (offline) return applyCheck(d, { kind: "failed", error: h.status !== "connected" ? `${h.name} is ${h.status === "offline" ? "disconnected" : "reconnecting"}; last known ${d.installed ? `${d.name} ${d.installed}` : "state"} kept` : `ssh: connect to host ${h.addr || h.name} port 22: Connection timed out` }, hhmm());
        const next = applyCheck({ ...d, ...(d.state === "unknown" && d.source === "manual" ? {} : {}) }, depScenario === "no-update" ? { kind: "ok", ...(d.installed ? { available: d.installed } : {}) } : { kind: "ok", ...(d.source === "manual" && d.installed ? { available: d.installed } : {}) }, hhmm());
        return depScenario === "permission" && next.permission.needs === "sudo" ? { ...next, permission: { ...next.permission, ok: false, note: `${h.user} is not in the sudoers file on ${h.name}; ask an admin or run the command yourself` } } : depScenario === "permission" ? { ...next, permission: { ...next.permission, ok: false, note: `~/.local/bin is not writable by ${h.user} on ${h.name}` } } : { ...next, permission: initialDeps().find((x) => x.hostId === hostId && x.name === name)?.permission ?? next.permission };
      });
      toast(offline ? `${name} on ${h.name}: check failed. Last known state kept.` : `${name} on ${h.name}: checked`);
    }, 900);
  }, [hosts, depScenario, patchDep, toast]);
  /** Install or update after an explicit click. Never restarts the runtime server; writes the verified version into the shared inventory. */
  const updateDep = useCallback((hostId: string, name: Dep["name"], cmd: string) => {
    const h = hosts.find((x) => x.id === hostId); const dep = deps.find((d) => d.hostId === hostId && d.name === name); if (!h || !dep) return;
    const target = dep.available ?? "latest";
    patchDep(hostId, name, (d) => { const { error: _e, ...r } = d; return { ...r, phase: "updating", log: [`$ ${cmd}`, `Connecting to ${h.name} as ${h.user}…`] }; });
    const say = (line: string, ms: number) => setTimeout(() => patchDep(hostId, name, (d) => ({ ...d, log: [...d.log, line] })), ms);
    say(name === "tmux" ? "Reading package lists... Done" : "Downloading herdr-core " + target + " (linux-x64, 8.4 MB)", 500);
    say(name === "tmux" ? `Unpacking tmux (${target}) over (${dep.installed ?? "none"}) ...` : "Verifying checksum… ok", 1100);
    setTimeout(() => {
      if (depScenario === "failed") {
        patchDep(hostId, name, (d) => finishUpdate(d, { ok: false, error: name === "tmux" ? `E: Failed to fetch http://ports.ubuntu.com/pool/main/t/tmux/tmux_${target}_arm64.deb  404  Not Found [IP: 185.125.190.36 80]` : "error: download interrupted (curl: (56) Recv failure: Connection reset by peer)" }));
        toast(`${name} on ${h.name}: update failed. Nothing changed.`); return;
      }
      patchDep(hostId, name, (d) => finishUpdate(d, { ok: true, version: target }));
      setInventory((m) => { const inv = m[hostId] ?? { hostId, runtimes: [], scannedAt: hhmm() }; return { ...m, [hostId]: { ...inv, runtimes: [...inv.runtimes.filter((r) => r.name !== name), { name, version: target }], scannedAt: hhmm() } }; });
      if (h.runtime === "ssh") updateHost(hostId, { runtime: name === "tmux" ? "tmux" : "herdr" });
      toast(`${name} ${target} verified on ${h.name}. New sessions can use it.`);
    }, 1700);
  }, [hosts, deps, depScenario, patchDep, toast, updateHost]);
  const checkApp = useCallback(() => {
    setAppUpdate((u) => { const { error: _e, ...r } = u; return { ...r, phase: "checking" }; });
    setTimeout(() => setAppUpdate((u) => depScenario === "offline" ? { ...u, phase: "offline" } : depScenario === "no-update" ? { ...u, phase: "up-to-date" } : { ...u, phase: "available", latest: "0.15.0", progress: 0 }), 900);
  }, [depScenario]);
  const downloadApp = useCallback(() => {
    setAppUpdate((u) => ({ ...u, phase: "downloading", progress: 0 }));
    let pct = 0; const iv = setInterval(() => {
      pct += 20;
      if (depScenario === "failed" && pct >= 60) { clearInterval(iv); setAppUpdate((u) => ({ ...u, phase: "failed", progress: pct, error: "Signature check failed for tauminus_0.15.0_x64-setup.nsis.zip (checksum mismatch)" })); return; }
      if (pct >= 100) { clearInterval(iv); setAppUpdate((u) => ({ ...u, phase: "ready", progress: 100 })); return; }
      setAppUpdate((u) => ({ ...u, progress: pct }));
    }, 350);
  }, [depScenario]);

  /** Attach a discovered session into a project as a terminal tab; windows become panes. Confirms the mapping. Re-attaching selects the existing tab. */
  const attachDiscovered = useCallback((key: string, projectId: string, proj?: Project) => {
    const s = discovered.find((x) => sessionKey(x) === key); const p = proj ?? projects.find((x) => x.id === projectId); if (!s || !p || p.hostId !== s.hostId) return;
    setConfirmed((c) => ({ ...c, [key]: projectId })); setOverlay(null);
    const existing = Object.values(tabs).flat().find((t) => t.discoveredKey === key);
    if (existing) { openProject(existing.projectId, existing.id); return; }
    const inv = inventory[s.hostId]; const ver = inv?.runtimes.find((r) => r.name.toLowerCase().includes(s.runtime))?.version;
    const many = s.windows.length > 4;
    const panes = (many ? s.windows.slice(0, 1) : s.windows).map((w) => ({ ...shellPane(s.hostId, w.cwd ?? p.path, "bash", [{ k: "muted" as const, t: `${s.runtime} ${s.name}:${w.index} ${w.name}, attached, output preserved` }], `${w.index}: ${w.name}`), ...(w.cwd ? { cwd: w.cwd } : {}) }));
    const t: Tab = { id: uid("t"), projectId, type: "terminal", name: `${s.name}`, layout: defaultLayout(panes.length), panes, runtime: { kind: s.runtime, ...(ver ? { version: ver } : {}), session: s.name, sessionId: s.id, ...(s.windows.length === 1 ? { window: String(s.windows[0]!.index) } : {}) }, discoveredKey: key, ...(many ? { windows: s.windows, activeWindow: s.windows[0]!.index } : {}) };
    setTabs((m) => ({ ...m, [projectId]: [...(m[projectId] ?? []), t] }));
    openProject(projectId, t.id);
    toast(`Attached ${s.runtime} session ${s.name} on ${hosts.find((h) => h.id === s.hostId)?.name} to ${p.name}`);
  }, [discovered, projects, tabs, inventory, hosts, openProject, toast]);

  /** Create a project from a reviewed discovered path, then attach. Never created just because a runtime exists. */
  const createProjectFrom = useCallback((key: string, path: string, name: string) => {
    const s = discovered.find((x) => sessionKey(x) === key); if (!s) return;
    const id = `p-${s.hostId}-${Date.now().toString(36)}`;
    const np: Project = { id, hostId: s.hostId, name, path, source: "manual" };
    setProjects((ps) => [...ps, np]); setTabs((m) => ({ ...m, [id]: [] }));
    attachDiscovered(key, id, np);
  }, [discovered, attachDiscovered]);

  /** Drag-and-drop order. This computer stays first; a project moves only among the projects of its own host. */
  const moveHost = useCallback((id: string, target: string, after = false) => {
    setHosts((hs) => { const a = hs.find((h) => h.id === id), b = hs.find((h) => h.id === target); if (!a || !b || a.kind === "local" || (b.kind === "local" && !after)) return hs; return reorder(hs, id, target, after); });
  }, []);
  const moveProject = useCallback((id: string, target: string, after = false) => {
    setProjects((ps) => { const a = ps.find((p) => p.id === id), b = ps.find((p) => p.id === target); if (!a || !b || a.hostId !== b.hostId) return ps; return reorder(ps, id, target, after); });
  }, []);
  /** Spec 5: add a project by path, rename it, change its path, remove it from the workspace (no folder is deleted). */
  const addProject = useCallback((hostId: string, path: string, name: string) => {
    const id = `p-${hostId}-${Date.now().toString(36)}`;
    const np: Project = { id, hostId, name: name.trim() || path, path: path.trim(), source: "manual" };
    setProjects((ps) => [...ps, np]); setTabs((m) => ({ ...m, [id]: [] }));
    setClosed((c) => ({ ...c, [nodeKey("h", hostId)]: false }));
    openProject(id);
    toast(`Added ${np.name} on ${hosts.find((h) => h.id === hostId)?.name ?? hostId}`);
    return id;
  }, [hosts, openProject, toast]);
  const updateProject = useCallback((pid: string, patch: Partial<Pick<Project, "name" | "path">>) => {
    setProjects((ps) => ps.map((p) => (p.id === pid ? { ...p, ...(patch.name !== undefined ? { name: patch.name.trim() || p.name } : {}), ...(patch.path !== undefined ? { path: patch.path.trim() } : {}) } : p)));
  }, []);
  const removeProject = useCallback((pid: string) => {
    const p = projects.find((x) => x.id === pid); if (!p || pid === HOME_PROJECT) return;
    setProjects((ps) => ps.filter((x) => x.id !== pid));
    setTabs((m) => { const { [pid]: _gone, ...rest } = m; return rest; });
    if (projectId === pid) setProjectId(HOME_PROJECT);
    toast(`Removed ${p.name} from the workspace. ${p.path} was not deleted`);
  }, [projects, projectId, toast]);

  const placements = useMemo(() => discovered.map((d) => ({ session: d, key: sessionKey(d), place: placeSession(d, projects, hosts, confirmed), attached: Object.values(tabs).flat().some((t) => t.discoveredKey === sessionKey(d)) })), [discovered, projects, hosts, confirmed, tabs]);

  /** Go to a session: attached → focus its pane; detached → attach its runtime session. Never starts a new agent. */
  const goSession = useCallback((id: string) => {
    const s = sessions.find((x) => x.id === id); if (!s) return;
    markSeen(s.id);
    if (s.tabId && s.paneId) { openProject(s.projectId, s.tabId, s.paneId, false); return; }
    const h = hosts.find((x) => x.id === s.hostId); const p = projects.find((x) => x.id === s.projectId); if (!h || !p) return;
    if (h.status !== "connected") { openProject(p.id); toast(`Cannot attach ${s.name}: ${h.name} is ${connectionOf(h).toLowerCase()}. Last known ${STATUS[s.status].label}`); return; }
    if (attaching) return;
    // Attaching shows the screen the runtime kept, as tmux or Herdr redraws it; the mock draws a plausible one.
    const kept: Line[] = [{ k: "title", t: s.agent === "Claude Code" ? "✳ Claude Code" : s.agent }, { k: "muted", t: `${p.path}${p.branch ? ` on ${p.branch}` : ""}` }, { k: "rule", t: "" }, { k: "user", t: `❯ ${s.name}` }, ...(s.status === "working" || s.status === "starting" ? [{ k: "ok" as const, t: "✓ Read the failing file and its callers" }, { k: "muted" as const, t: "Working…" }] : [])];
    const pane: Pane = { ...agentPane(s.agent, p.path, kept, undefined, s.status, { task: s.name, since: s.since, started: s.started, sessionId: s.id, ...(s.cause ? { cause: s.cause } : {}) }) };
    const tid = uid("t");
    setAttaching(s.id);
    setTabs((m) => ({ ...m, [p.id]: [...(m[p.id] ?? []), { id: tid, projectId: p.id, type: "agent", name: s.name, layout: "rows", panes: [pane] }] }));
    setDetached((d) => d.filter((x) => x.id !== s.id));
    openProject(p.id, tid, pane.id, false);
    setTimeout(() => {
      mapPane(pane.id, (x) => ({ ...x, lines: [...kept, ...(s.cause ? [{ k: "err" as const, t: s.cause }] : [])] }));
      setAttaching(null);
    }, 800);
  }, [sessions, hosts, projects, openProject, toast, attaching, mapPane, markSeen]);

  /** Show another tmux window in a tab that has more windows than panes. Output per window is kept. */
  const winLines = useRef<Record<string, Line[]>>({});
  const switchWindow = useCallback((tabId: string, index: number) => {
    setTabs((m) => Object.fromEntries(Object.entries(m).map(([k, ts]) => [k, ts.map((x) => {
      if (x.id !== tabId || !x.windows) return x;
      const w = x.windows.find((y) => y.index === index); const pane = x.panes[0]; if (!w || !pane) return x;
      winLines.current[`${tabId}:${x.activeWindow}`] = pane.lines;
      const lines = winLines.current[`${tabId}:${index}`] ?? [{ k: "muted" as const, t: `${x.runtime?.kind ?? "tmux"} ${x.name}:${w.index} ${w.name}, attached, output preserved` }];
      return { ...x, activeWindow: index, panes: [{ ...pane, title: `${w.index}: ${w.name}`, lines, ...(w.cwd ? { cwd: w.cwd } : {}) }] };
    })])));
  }, []);
  /** Cancel an agent session: Cancelling… until the mock confirms; a failed confirmation restores the previous status. */
  const [cancelScenario, setCancelScenario] = useState<"confirm" | "fail">("confirm");
  const cancelSession = useCallback((sessionId: string) => {
    const s = sessions.find((x) => x.id === sessionId); if (!s || !canCancel(s.status)) return;
    const prev = s.status; const h = hosts.find((x) => x.id === s.hostId);
    if (h?.status !== "connected") { toast(`Cannot cancel ${s.name}: ${h?.name} is ${h ? connectionOf(h).toLowerCase() : "unknown"}`); return; }
    const apply = (st: AgentStatus, cause?: string) => {
      if (s.paneId) mapPane(s.paneId, (x) => {
        const { question: _q, ...noQ } = x; const base = st === "cancelled" ? noQ : x;
        const line: Line = st === "cancelling" ? { k: "muted", t: "Cancel requested, waiting for the agent to confirm" } : st === "cancelled" ? { k: "out", t: "Task cancelled by user (confirmed)" } : { k: "err", t: cause ?? "" };
        return { ...base, agentStatus: st, since: hhmm(), ...(cause ? { cause } : {}), lines: [...x.lines, line] };
      });
      else setDetached((d) => d.map((x) => (x.id === sessionId ? { ...x, status: st, since: hhmm(), ...(cause ? { cause } : {}) } : x)));
    };
    apply("cancelling");
    const ok = cancelScenario === "confirm";
    setTimeout(() => { const r = resolveCancel(prev, ok, `${s.agent} on ${h.name} did not acknowledge within 10 s`); apply(r.status, r.cause); toast(ok ? `${s.name} cancelled on ${h.name}` : `${s.name}: cancel not confirmed, back to ${STATUS[prev].label}`); }, 1300);
  }, [sessions, hosts, mapPane, toast, cancelScenario]);
  /** Review-layer demo states. Reset demo clears stored state and reloads; the rest change only what they name. */
  const applyDemo = useCallback((k: string) => {
    if (k === "first" || k === "reset") { try { Object.keys(localStorage).filter((x) => x.startsWith("tau.")).forEach((x) => localStorage.removeItem(x)); } catch { /* ignore */ } window.location.reload(); return; }
    if (k === "restore") { window.location.reload(); return; }
    if (k === "local-only" || k === "empty") {
      setHosts((hs) => hs.filter((h) => h.kind === "local")); setProjects((ps) => ps.filter((p) => p.hostId === LOCAL_ID));
      setDetached([]); setDiscovered([]); setProjectId(HOME_PROJECT); setStartOpen(false);
      setQueue((q) => ({ ...q, jobs: q.jobs.filter((j) => j.from.hostId === LOCAL_ID && j.to.hostId === LOCAL_ID) })); setTunnels((ts) => ts.filter((x) => x.hostId === LOCAL_ID));
      setTabs((m) => (k === "empty" ? Object.fromEntries(Object.keys(m).map((x) => [x, []])) : Object.fromEntries(Object.entries(m).filter(([pid]) => baseProjects.find((p) => p.id === pid)?.hostId === LOCAL_ID))));
      toast(k === "empty" ? "Demo: This computer only, no open tabs" : "Demo: This computer only, no SSH hosts"); return;
    }
    if (k === "many") {
      const p = projects.find((x) => x.id === projectId); if (!p) return;
      const cmds = ["cargo watch -x check", "tail -f logs/app.log", "git log --oneline -3", "htop"];
      const panes = cmds.map((c, i) => shellPane(p.hostId, p.path, "bash", [{ k: "prompt" as const, t: `${promptFor(p.hostId, p.path, "bash")} ${c}` }], `${i + 1}: ${c.split(" ")[0]}`));
      const tab: Tab = { id: uid("t"), projectId: p.id, type: "terminal", name: "4 panes", panes, layout: "grid" };
      setTabs((m) => ({ ...m, [p.id]: [...(m[p.id] ?? []), tab] })); openProject(p.id, tab.id); toast(`Demo: 4 panes in ${p.name} on ${p.hostId === LOCAL_ID ? "This computer" : p.hostId}`); return;
    }
    if (k === "rail") { setNavOpen(false); return; }
    if (k === "collapsed") { setNavOpen(true); setClosed(Object.fromEntries([...hosts.map((h) => [nodeKey("h", h.id), true]), ...projects.map((p) => [nodeKey("p", p.id), true])])); return; }
    if (k === "tray") { setLife("tray"); return; }
    if (k === "start") { setStartOpen(true); return; }
    if (k === "herdr-gone") {
      const p = projects.find((x) => x.source === "herdr" && x.herdrSpace); if (!p) { toast("Demo: no Herdr project left to remove"); return; }
      const lost = (tabs[p.id] ?? []).filter((x) => x.origin === "herdr" || x.runtime?.kind === "herdr");
      setTabs((m) => ({ ...m, [p.id]: (m[p.id] ?? []).filter((x) => !lost.includes(x)) }));
      setGoneSpaces((g) => [...g.filter((x) => x.projectId !== p.id), { projectId: p.id, hostId: p.hostId, space: p.herdrSpace!, lostTabs: lost.map((x) => x.name) }]);
      setHiddenRecent((r) => r.filter((x) => x !== p.id)); setGoneDismissed((d) => d.filter((x) => x !== p.id)); setStartOpen(false); openProject(p.id); return;
    }
  }, [hosts, projects, tabs, toast]); // eslint-disable-line react-hooks/exhaustive-deps
  const setShell = useCallback((hostId: string, sh: string) => { setShells((s) => ({ ...s, [hostId]: sh })); }, []);

  /** Add a host. Connected hosts come with their preflight; saved-only hosts have no shells until a preflight runs. */
  const addHost = useCallback((o: { name: string; user: string; addr: string; runtime: Host["runtime"]; shell: string; shells?: string[]; agents?: string[]; os?: string; connected?: boolean; inventory?: { name: string; version: string }[] }) => {
    const id = `h-${o.name}-${Date.now().toString(36)}`;
    const connected = o.connected !== false;
    const h: Host = { id, name: o.name, kind: "ssh", os: o.os ?? "Unknown until preflight", user: o.user, addr: o.addr, shells: o.shells ?? (connected ? [o.shell] : []), defaultShell: o.shell, agents: o.agents ?? [], runtime: o.runtime, status: connected ? "connected" : "offline", home: `/home/${o.user}` };
    const p: Project = { id: `${id}-home`, hostId: id, name: "~", path: "~" };
    setHosts((hs) => { const i = hs.findIndex((x) => x.kind !== "local"); return i < 0 ? [...hs, h] : [...hs.slice(0, i), h, ...hs.slice(i)]; }); setProjects((ps) => [...ps, p]); setShells((s) => ({ ...s, [id]: o.shell }));
    if (o.inventory) setInventory((m) => ({ ...m, [id]: { hostId: id, runtimes: o.inventory!, scannedAt: hhmm() } }));
    if (!connected || !o.shell) { setTabs((m) => ({ ...m, [p.id]: [] })); setOverlay(null); return { hostId: id, projectId: p.id }; }
    const t: Tab = { id: uid("t"), projectId: p.id, type: "terminal", name: o.shell, layout: "rows", panes: [shellPane(id, "~", o.shell, [])] };
    setTabs((m) => ({ ...m, [p.id]: [t] })); setSelected((s) => ({ ...s, [p.id]: t.id }));
    setProjectId(p.id); setOnboarding(null); setOverlay(null); setTools(null); setStartOpen(false);
    return { hostId: id, projectId: p.id };
  }, []);

  const togglePort = useCallback((id: string) => {
    setPorts((ps) => ps.map((p) => (p.id === id ? { ...p, on: !p.on } : p)));
    setTunnels((ts) => { const tn = ts.find((x) => x.portId === id); return !tn ? ts : tn.state === "running" ? stopTunnel(ts, tn.id) : startTunnel(ts, tn.id); });
  }, []);
  /** Tunnels page start/stop; keeps the linked project port in sync. */
  const setTunnelOn = useCallback((id: string, on: boolean, port?: number) => {
    setTunnels((ts) => { const next = on ? startTunnel(ts, id, port) : stopTunnel(ts, id); const tn = next.find((x) => x.id === id)!; if (tn.portId) setPorts((ps) => ps.map((p) => (p.id === tn.portId ? { ...p, on: tn.state === "running", local: `this device:${tn.listen}` } : p))); return next; });
  }, []);

  /** Quit ends what runs inside the app on this computer; persistent sessions on hosts keep running. */
  const quitApp = useCallback(() => { setOverlay(null); setPalette(false); setLauncher(false); setLife("quit"); }, []);
  const launchApp = useCallback(() => {
    const localPids = projects.filter((p) => p.hostId === LOCAL_ID).map((p) => p.id);
    setTabs((m) => Object.fromEntries(Object.entries(m).map(([k, ts]) => [k, localPids.includes(k) ? ts.map((t) => ({ ...t, panes: t.panes.map((p) => ({ ...p, lines: [...p.lines, { k: "muted" as const, t: p.kind === "agent" ? "Agent stopped when Tauminus quit. Start it again from New tab." : "Previous shell ended when Tauminus quit. New shell started." }] })) })) : ts])));
    setLife("open");
  }, [projects]);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    setOsDark(mq.matches);
    const on = (e: MediaQueryListEvent) => setOsDark(e.matches);
    mq.addEventListener?.("change", on); return () => mq.removeEventListener?.("change", on);
  }, []);
  const resolvedTheme = resolveTheme(theme, osDark);
  useEffect(() => { document.documentElement.dataset["theme"] = resolvedTheme; document.documentElement.style.colorScheme = resolvedTheme; }, [resolvedTheme]);

  const settings: Settings = { startup: prefValue<Startup>(prefs, "workspace.startup") };
  /** Restart into the downloaded version. Only after the user confirmed the affected list; local sessions end. */
  const restartApp = useCallback(() => { setAppUpdate((u) => ({ phase: "up-to-date", current: u.latest ?? u.current, progress: 0 })); setOverlay(null); launchApp(); toast("Restarted into Tauminus 0.15.0. Local shells started again."); }, [launchApp, toast]);
  const setSettings = useCallback((x: Settings) => setPrefsState((p) => setValue(p, "workspace.startup", x.startup)), []);

  /** Desktop launch. Restores the saved workspace or opens the system shell in the home folder. */
  const boot = useCallback((s: Settings) => {
    let saved: Saved | null = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { saved = null; }
    const action = startupAction(s.startup, !!saved?.tabs);
    setStartOpen(showStartAtLaunch(s, !!saved?.tabs));
    if (action === "restore" && saved) {
      if (saved.extraHosts?.length) setHosts((hs) => [...hs, ...saved!.extraHosts.filter((x) => !hs.some((y) => y.id === x.id))]);
      if (saved.hostOrder?.length) setHosts((hs) => applyOrder(hs, saved!.hostOrder));
      if (saved.extraProjects?.length) setProjects((ps) => [...ps, ...saved!.extraProjects.filter((x) => !ps.some((y) => y.id === x.id))]);
      if (saved.projectOrder?.length) setProjects((ps) => applyOrder(ps, saved!.projectOrder));
      setTabs(saved.tabs); setSelected(saved.selected ?? {}); setProjectId(saved.projectId ?? HOME_PROJECT);
      setInspector(saved.inspector ?? "Files"); setInspectorOpen(saved.inspectorOpen ?? true); if (saved.shells) setShells((x) => ({ ...x, ...saved!.shells })); setHintDismissed(!!saved.hintDismissed);
      return "restore" as const;
    }
    setProjectId(HOME_PROJECT);
    if (action === "new" && saved) { setHintDismissed(!!saved.hintDismissed); newShellTab(saved.shells?.[LOCAL_ID], HOME_PROJECT); }
    if (!saved) setFirstLaunch(true);
    if (action === "tools") setTools("Hosts");
    return action;
  }, [newShellTab]);

  useEffect(() => {
    if (!booted || device !== "desktop") return;
    const extraHosts = hosts.filter((h) => !baseHosts.some((b) => b.id === h.id));
    const extraProjects = projects.filter((p) => !baseProjects.some((b) => b.id === p.id));
    const s: Saved = { projectId, tabs, selected, inspector, inspectorOpen, shells, extraHosts, extraProjects, hintDismissed, hostOrder: hosts.map((h) => h.id), projectOrder: projects.map((p) => p.id) };
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ }
  }, [booted, device, projectId, tabs, selected, inspector, inspectorOpen, shells, hosts, projects, hintDismissed]);

  return {
    hosts, projects, tabs, project, host, projectTabs, tab, focusedPaneId, attention, selected, sessions, needsInput, connIssues, regionPct, setRegionPct, scenario, setScenario, startOpen, setStartOpen, goSession, attaching, inventory, discovered, confirmed, scanning, rescan, attachDiscovered, createProjectFrom, placements,
    maximized, setMaximized, launcher, setLauncher, overlay, setOverlay, onboarding, setOnboarding, life, setLife, frameMax, setFrameMax, quitApp, launchApp, theme, setTheme, resolvedTheme, osDark, platform, setPlatform, tools, setTools, palette, setPalette,
    toastMsg, toast, device, setDevice, mobileView, setMobileView, inspector, setInspector, inspectorOpen, setInspectorOpen, navOpen, setNavOpen, ports, togglePort,
    closed, isOpen, toggleNode, collapseAll, expandAll, revealActive, openPalette, reveal, paletteScope, setPaletteScope,
    layout, widths: layout[device], layoutRev, setPanelWidth, setPaneRatio, setSplitSizes, equalizePanes, paneRev, resetLayout,
    shells, setShell, transfers, queue, setQueue, addJobs, tunnels, setTunnels, setTunnelOn, vaults, setVaults, identities, setIdentities, hostIdentity, setHostIdentity, shares, startShare, share, toolsHost, setToolsHost, updateHost, treeOpen, setTreeOpen, showHidden, setShowHidden, folderState, setFolderState, edits, setEdits, savedText, setSavedText, staged, setStaged, committed, setCommitted, reverted, setReverted, ahead, setAhead, lastCommit, setLastCommit, projTrees, setProjTrees, recent, noteRecent, settings, setSettings, hintDismissed, setHintDismissed, firstLaunch, booted, setBooted, drafts, setDrafts,
    openDiff, openFile, keepTab, retargetFile, tabDirty, requestClose, goneSpaces, hiddenRecent, resolveGone, goneDismissed, dismissGone: (pid: string) => setGoneDismissed((d) => [...new Set([...d, pid])]), markSeen, markUnseen, deleteHost, hostImpact, addProject, updateProject, removeProject, moveHost, moveProject, setPaneMode: (paneId: string, mode: "supervised" | "full") => { const f = findPane(paneId); const h = f && hosts.find((x) => x.id === projects.find((p) => p.id === f.tab.projectId)?.hostId); if (mode === "full" && h && !allowedModes(h).full) return; mapPane(paneId, (x) => ({ ...x, mode })); },
    switchWindow, cancelSession, cancelScenario, setCancelScenario, applyDemo,
    prefs, setPref, setPrefs, resetPrefGroup: resetPrefGroupIn, overridePref: overrideIn, clearOverride: clearOverrideIn, openSettings, deps, checkDep, updateDep, runtimeSessions, depScenario, setDepScenario, appUpdate, setAppUpdate, checkApp, downloadApp, restartApp,
    closeTabs, togglePin, renameTab, renamePane, splitTab, moveTabInto, configs, saveConfig, openConfig,
    openProject, selectTab, newShellTab, newAgentTab, openRouteTab, newLocalTerminal, closeTab, toggleSplit, setTabLayout, closePane, focusPane, runCommand, answer, sendToAgent, reconnect, disconnect, addHost, boot, findPane,
  };
}

export const hhmm = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
export type { AgentStatus };
export type Tau = ReturnType<typeof useTauState>;
const Ctx = createContext<Tau | null>(null);
export function TauProvider({ children }: { children: ReactNode }) { const v = useTauState(); return <Ctx.Provider value={v}>{children}</Ctx.Provider>; }
export function useTau() { const v = useContext(Ctx); if (!v) throw new Error("useTau outside TauProvider"); return v; }
/** Stored settings, migrating the round 1–9 theme and launch keys into the one Prefs object. */
export function readStoredPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY); if (raw) return readPrefs(raw);
    let p: Prefs = EMPTY_PREFS;
    const th = localStorage.getItem(THEME_KEY); if (th === "dark" || th === "light" || th === "system") p = setValue(p, "appearance.theme", th);
    const legacy = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null") as Settings | null;
    if (legacy?.startup) p = setValue(p, "workspace.startup", legacy.startup);
    return p;
  } catch { return EMPTY_PREFS; }
}
export const readSettings = (): Settings => { const p = readStoredPrefs(); return { startup: prefValue<Startup>(p, "workspace.startup") }; };
