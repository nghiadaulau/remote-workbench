import { plural } from "./copy";
/**
 * Settings model (pure, tested): definitions, App/Host scope inheritance, per-group reset, search,
 * keyboard bindings with conflict detection, and the update state machines for the app and host dependencies.
 */
export type Val = string | number | boolean;
export type Values = Record<string, Val>;
/** App values plus per-host overrides. A host never edits the app value. */
export interface Prefs { app: Values; hosts: Record<string, Values> }
export const EMPTY_PREFS: Prefs = { app: {}, hosts: {} };

export const GROUPS = [
  ["appearance", "Appearance & preferences"], ["workspace", "Workspace & navigation"], ["terminal", "Terminal"],
  ["connections", "Connections & hosts"], ["agents", "Agents & sessions"], ["files", "Files & transfers"],
  ["notifications", "Notifications"], ["shortcuts", "Keyboard shortcuts"], ["security", "Security, vault & sync"],
  ["history", "History & recordings"], ["updates", "Updates & dependencies"], ["about", "About & diagnostics"],
] as const;
export type GroupId = (typeof GROUPS)[number][0];
export const groupLabel = (g: GroupId) => GROUPS.find((x) => x[0] === g)![1];

/** instant: applies live. apply: needs Apply. reconnect / restart: needs Apply and says what it takes. */
export type ApplyMode = "instant" | "apply" | "reconnect" | "restart";
export interface SettingDef {
  id: string; group: GroupId; label: string; desc: string; type: "toggle" | "select" | "number" | "text";
  options?: [string, string][]; min?: number; max?: number; step?: number; unit?: string; def: Val;
  apply: ApplyMode; host?: boolean; device?: boolean; keywords?: string;
}
const s = (d: SettingDef) => d;
export const DEFS: SettingDef[] = [
  s({ id: "appearance.theme", group: "appearance", label: "Theme", desc: "System follows the OS setting and changes with it.", type: "select", options: [["system", "System"], ["dark", "Dark"], ["light", "Light"]], def: "system", apply: "instant", keywords: "dark light mode colour color" }),
  s({ id: "appearance.uiFont", group: "appearance", label: "Interface font", desc: "Used for menus, labels and dialogs. Separate from the terminal font.", type: "select", options: [["Geist", "Geist"], ["IBM Plex Sans", "IBM Plex Sans"], ["Segoe UI", "Segoe UI"], ["system-ui", "System UI"], ["Atkinson Hyperlegible", "Atkinson Hyperlegible"]], def: "Geist", apply: "instant", device: true, keywords: "typeface" }),
  s({ id: "appearance.uiSize", group: "appearance", label: "Interface text size", desc: "Scales interface text; terminal size is set under Terminal.", type: "select", options: [["small", "Small"], ["default", "Default"], ["large", "Large"]], def: "default", apply: "instant", keywords: "font size zoom" }),
  s({ id: "appearance.avatars", group: "appearance", label: "Show repository avatars", desc: "Loads avatars from GitHub, which learns which organisations you work with", type: "toggle", def: true, apply: "instant", keywords: "github avatar owner organisation logo privacy" }),
  s({ id: "appearance.density", group: "appearance", label: "Density", desc: "Row and control height in lists, tabs and menus.", type: "select", options: [["compact", "Compact"], ["default", "Default"], ["comfortable", "Comfortable"]], def: "default", apply: "instant", keywords: "spacing compact" }),
  s({ id: "appearance.motion", group: "appearance", label: "Reduce motion", desc: "System follows the OS accessibility setting.", type: "select", options: [["system", "System"], ["on", "Reduce"], ["off", "Full motion"]], def: "system", apply: "instant", keywords: "animation accessibility" }),
  s({ id: "appearance.language", group: "appearance", label: "Language", desc: "Interface language. Terminal output is not translated.", type: "select", options: [["en", "English"], ["vi", "Tiếng Việt"]], def: "en", apply: "restart", keywords: "locale" }),

  s({ id: "workspace.startup", group: "workspace", label: "On launch", desc: "What opens when Tauminus starts on this computer. Without a saved workspace a local terminal opens.", type: "select", options: [["restore", "Restore last workspace"], ["new", "New local terminal"], ["tools", "Host tools"]], def: "restore", apply: "instant", device: true, keywords: "restore startup" }),
  s({ id: "workspace.railLabels", group: "workspace", label: "Host names under rail icons", desc: "Short names under each host icon in the collapsed sidebar.", type: "toggle", def: true, apply: "instant", keywords: "rail sidebar collapsed" }),
  s({ id: "workspace.agentsRegion", group: "workspace", label: "Agents region in sidebar", desc: "Cross-host agent list below Hosts. The rail keeps its Agents button either way.", type: "toggle", def: true, apply: "instant", keywords: "agents sidebar" }),
  s({ id: "workspace.closeButton", group: "workspace", label: "Close button", desc: "Close to tray keeps terminals, transfers and forwards running.", type: "select", options: [["tray", "Close to tray"], ["quit", "Quit (asks first)"]], def: "tray", apply: "instant", keywords: "tray quit window" }),
  s({ id: "workspace.minimize", group: "workspace", label: "Minimize button", desc: "Where the window goes when minimized.", type: "select", options: [["taskbar", "Taskbar"], ["tray", "Tray"]], def: "taskbar", apply: "instant", keywords: "window" }),

  s({ id: "terminal.font", group: "terminal", label: "Terminal font", desc: "Monospace font for terminals, editor and diffs.", type: "select", options: [["JetBrains Mono", "JetBrains Mono"], ["Cascadia Code", "Cascadia Code"], ["Fira Code", "Fira Code"], ["Consolas", "Consolas"]], def: "JetBrains Mono", apply: "instant", device: true, keywords: "monospace typeface" }),
  s({ id: "terminal.size", group: "terminal", label: "Font size", desc: "Terminal text size in px.", type: "number", min: 10, max: 20, step: 1, unit: "px", def: 12, apply: "instant", keywords: "zoom" }),
  s({ id: "terminal.lineHeight", group: "terminal", label: "Line height", desc: "Space between terminal lines.", type: "select", options: [["1.4", "1.4"], ["1.6", "1.6"], ["1.75", "1.75"], ["2", "2.0"]], def: "1.75", apply: "instant" }),
  s({ id: "terminal.ligatures", group: "terminal", label: "Font ligatures", desc: "Join => != and similar when the font supports it.", type: "toggle", def: false, apply: "instant" }),
  s({ id: "terminal.scheme", group: "terminal", label: "Colour scheme", desc: "Follow app theme matches Light or Dark.", type: "select", options: [["follow", "Follow app theme"], ["contrast", "High contrast"], ["muted", "Muted"]], def: "follow", apply: "instant", keywords: "color palette ansi" }),
  s({ id: "terminal.cursor", group: "terminal", label: "Cursor style", desc: "Shape of the terminal cursor.", type: "select", options: [["block", "Block"], ["bar", "Bar"], ["underline", "Underline"]], def: "block", apply: "instant" }),
  s({ id: "terminal.cursorBlink", group: "terminal", label: "Blinking cursor", desc: "Off keeps the cursor steady.", type: "toggle", def: false, apply: "instant" }),
  s({ id: "terminal.scrollback", group: "terminal", label: "Scrollback lines", desc: "Lines kept per pane. Applies to new panes.", type: "number", min: 1000, max: 100000, step: 1000, def: 10000, apply: "apply", host: true, keywords: "history buffer" }),
  s({ id: "terminal.copyOnSelect", group: "terminal", label: "Copy on select", desc: "Selecting text copies it.", type: "toggle", def: false, apply: "instant", keywords: "clipboard" }),
  s({ id: "terminal.paste", group: "terminal", label: "Multi-line paste", desc: "Ask before pasting several lines into a shell.", type: "select", options: [["ask", "Ask first"], ["always", "Paste without asking"]], def: "ask", apply: "instant", keywords: "clipboard" }),
  s({ id: "terminal.bell", group: "terminal", label: "Bell", desc: "What a terminal bell does.", type: "select", options: [["visual", "Flash tab"], ["sound", "Sound"], ["off", "Off"]], def: "visual", apply: "instant", host: true }),
  s({ id: "terminal.shellIntegration", group: "terminal", label: "Shell integration", desc: "Marks prompts and command results. Applies to new sessions.", type: "toggle", def: true, apply: "apply", host: true }),

  s({ id: "connections.autoReconnect", group: "connections", label: "Auto-reconnect", desc: "Retry with backoff after a dropped connection.", type: "toggle", def: true, apply: "instant", host: true }),
  s({ id: "connections.timeout", group: "connections", label: "Connect timeout", desc: "Seconds before a connection attempt fails.", type: "number", min: 5, max: 120, step: 5, unit: "s", def: 15, apply: "apply", host: true }),
  s({ id: "connections.keepalive", group: "connections", label: "Keepalive interval", desc: "ServerAliveInterval in seconds; 0 turns it off.", type: "number", min: 0, max: 300, step: 15, unit: "s", def: 30, apply: "reconnect", host: true }),
  s({ id: "connections.jump", group: "connections", label: "Jump host / proxy", desc: "ProxyJump target, for example bastion.internal.", type: "text", def: "", apply: "reconnect", host: true, keywords: "bastion proxyjump" }),
  s({ id: "connections.identity", group: "connections", label: "Identity", desc: "Key used when a host has none of its own.", type: "select", options: [["auto", "SSH agent"], ["id_ed25519", "id_ed25519 (Work vault)"], ["deploy_rsa", "deploy_rsa (Production vault)"]], def: "auto", apply: "reconnect", host: true, keywords: "key ssh" }),

  s({ id: "agents.runtime", group: "agents", label: "Default runtime", desc: "Used for new agent sessions. Plain sessions end when the connection drops.", type: "select", options: [["tmux", "tmux"], ["herdr", "Herdr Core"], ["plain", "Plain terminal"]], def: "tmux", apply: "instant", host: true, keywords: "persistence" }),
  s({ id: "agents.attach", group: "agents", label: "When a host connects", desc: "What to do with agent sessions found on the host.", type: "select", options: [["list", "List them, attach on click"], ["attach", "Attach known sessions"]], def: "list", apply: "instant", host: true, keywords: "restore reattach" }),
  s({ id: "agents.statusSource", group: "agents", label: "Status source", desc: "Process only shows Unknown instead of guessing.", type: "select", options: [["runtime", "Runtime metadata (tmux / Herdr)"], ["process", "Process only"]], def: "runtime", apply: "instant", host: true }),

  s({ id: "files.hidden", group: "files", label: "Show hidden files", desc: "Dotfiles and hidden folders in the file tree.", type: "toggle", def: false, apply: "instant", keywords: "dotfiles" }),
  s({ id: "files.open", group: "files", label: "Open files with", desc: "Single click opens a preview tab that the next click reuses, and a double click keeps it. With Double click, a single click only selects.", type: "select", options: [["single", "Single click"], ["double", "Double click"]], def: "single", apply: "instant" }),
  s({ id: "files.autoSave", group: "files", label: "Auto save", desc: "Saves an edited file shortly after you stop typing. Production hosts and read-only files always save by hand.", type: "select", options: [["after", "After a short delay"], ["off", "Off"]], def: "after", apply: "instant", keywords: "editor save autosave" }),
  s({ id: "files.wrap", group: "files", label: "Editor word wrap", desc: "Wrap long lines in the light editor.", type: "toggle", def: true, apply: "instant", keywords: "editor" }),
  s({ id: "files.tabSize", group: "files", label: "Editor indent", desc: "Spaces per indent level.", type: "select", options: [["2", "2"], ["4", "4"]], def: "2", apply: "instant", keywords: "editor tab" }),
  s({ id: "files.confirmDuplicate", group: "files", label: "Ask on name conflicts", desc: "Replace, Skip or Keep both per file when a transfer target exists.", type: "toggle", def: true, apply: "instant", keywords: "sftp conflict" }),
  s({ id: "files.destination", group: "files", label: "Default destination", desc: "Folder downloads land in.", type: "text", def: "C:\\Users\\vinh\\Downloads", apply: "instant", host: true, device: true, keywords: "download folder" }),
  s({ id: "files.concurrent", group: "files", label: "Concurrent transfers", desc: "Jobs that run at once; the rest wait in the queue.", type: "number", min: 1, max: 8, step: 1, def: 3, apply: "instant", keywords: "sftp queue" }),
  s({ id: "files.history", group: "files", label: "Queue history", desc: "How long finished transfers stay in the queue.", type: "select", options: [["session", "This session"], ["7", "7 days"], ["30", "30 days"]], def: "7", apply: "instant" }),

  s({ id: "notify.input", group: "notifications", label: "Needs input", desc: "An agent asks a question or a permission.", type: "toggle", def: true, apply: "instant", host: true }),
  s({ id: "notify.completed", group: "notifications", label: "Completed", desc: "An agent's task finished.", type: "toggle", def: false, apply: "instant", host: true }),
  s({ id: "notify.failed", group: "notifications", label: "Failed", desc: "A confirmed error in an agent or command.", type: "toggle", def: true, apply: "instant", host: true }),
  s({ id: "notify.transfer", group: "notifications", label: "Transfers", desc: "A transfer finished or failed.", type: "toggle", def: true, apply: "instant" }),
  s({ id: "notify.connection", group: "notifications", label: "Connection", desc: "A host disconnected or reconnected.", type: "toggle", def: true, apply: "instant", host: true }),
  s({ id: "notify.sound", group: "notifications", label: "Sound", desc: "Play a short sound with notifications.", type: "toggle", def: false, apply: "instant" }),
  s({ id: "notify.os", group: "notifications", label: "OS notifications", desc: "Show in the Windows notification centre while Tauminus is in the background.", type: "toggle", def: true, apply: "instant", device: true }),
  s({ id: "notify.quiet", group: "notifications", label: "Quiet mode", desc: "Hold every notification; counts still update.", type: "toggle", def: false, apply: "instant", keywords: "do not disturb mute" }),
  s({ id: "notify.mute", group: "notifications", label: "Mute this host", desc: "Only takes effect in a host scope.", type: "toggle", def: false, apply: "instant", host: true }),

  s({ id: "security.autoLock", group: "security", label: "Auto-lock vaults", desc: "Lock unlocked vaults after inactivity.", type: "select", options: [["5", "5 minutes"], ["15", "15 minutes"], ["60", "1 hour"], ["never", "Never"]], def: "15", apply: "instant", keywords: "vault lock" }),
  s({ id: "security.secrets", group: "security", label: "Secrets source", desc: "Where passphrases and tokens are read from.", type: "select", options: [["vault", "Tauminus vault"], ["os", "Windows Credential Manager"]], def: "vault", apply: "apply", device: true, keywords: "keychain password" }),
  s({ id: "security.sync", group: "security", label: "Sync scope", desc: "What syncs to your other devices. Private keys never sync.", type: "select", options: [["off", "Off"], ["settings", "Settings"], ["settings-hosts", "Settings and hosts"]], def: "settings", apply: "apply", keywords: "cloud devices" }),

  s({ id: "history.on", group: "history", label: "Record session history", desc: "Keep command history and output logs per session.", type: "toggle", def: true, apply: "instant", host: true, keywords: "logs recording" }),
  s({ id: "history.retention", group: "history", label: "Retention", desc: "Older logs are deleted on the next launch.", type: "select", options: [["7", "7 days"], ["30", "30 days"], ["90", "90 days"]], def: "30", apply: "apply" }),
  s({ id: "history.location", group: "history", label: "Location", desc: "Folder on this computer.", type: "text", def: "C:\\Users\\vinh\\AppData\\Roaming\\Tauminus\\logs", apply: "apply", device: true }),
];
export const defOf = (id: string) => DEFS.find((d) => d.id === id);
export const defaultOf = (id: string): Val => defOf(id)?.def ?? "";
const own = (o: Values | undefined, k: string) => !!o && Object.prototype.hasOwnProperty.call(o, k);

export type Source = "host" | "app" | "default";
/** Value as seen in a scope. In a host scope, `inherited` means it comes from the app (or default). */
export function effective(p: Prefs, id: string, hostId?: string): { value: Val; source: Source; inherited: boolean } {
  if (hostId && own(p.hosts[hostId], id)) return { value: p.hosts[hostId]![id]!, source: "host", inherited: false };
  if (own(p.app, id)) return { value: p.app[id]!, source: "app", inherited: !!hostId };
  return { value: defaultOf(id), source: "default", inherited: !!hostId };
}
export const value = <T extends Val>(p: Prefs, id: string, hostId?: string) => effective(p, id, hostId).value as T;
/** Can this setting take a value in this scope? Host scope only for host-scoped settings. */
export const scopable = (id: string, hostId?: string) => !hostId || !!defOf(id)?.host || id.startsWith("agents.args.");
/** Write in a scope. Writing in a host scope creates an override; the app value is untouched. */
export function setValue(p: Prefs, id: string, v: Val, hostId?: string): Prefs {
  if (!scopable(id, hostId)) return p;
  if (!hostId) return { ...p, app: { ...p.app, [id]: v } };
  return { ...p, hosts: { ...p.hosts, [hostId]: { ...p.hosts[hostId], [id]: v } } };
}
/** Start an override from the currently inherited value. */
export const override = (p: Prefs, id: string, hostId: string) => setValue(p, id, effective(p, id, hostId).value, hostId);
export function clearOverride(p: Prefs, id: string, hostId: string): Prefs {
  if (!own(p.hosts[hostId], id)) return p;
  const { [id]: _x, ...rest } = p.hosts[hostId]!; return { ...p, hosts: { ...p.hosts, [hostId]: rest } };
}
const inGroup = (k: string, g: GroupId) => (g === "shortcuts" ? k.startsWith("kbd:") : g === "agents" && k.startsWith("agents.args.") ? true : defOf(k)?.group === g);
/** Reset one group in one scope: app → defaults; host → drop overrides (back to inherited). Never touches the other scope. */
export function resetGroup(p: Prefs, g: GroupId, hostId?: string): Prefs {
  const strip = (o: Values = {}) => Object.fromEntries(Object.entries(o).filter(([k]) => !inGroup(k, g)));
  if (hostId) return { ...p, hosts: { ...p.hosts, [hostId]: strip(p.hosts[hostId]) } };
  return { ...p, app: strip(p.app) };
}
export const changedInGroup = (p: Prefs, g: GroupId, hostId?: string) => Object.keys((hostId ? p.hosts[hostId] : p.app) ?? {}).filter((k) => inGroup(k, g)).length;

export function readPrefs(raw: string | null): Prefs {
  try { const j = JSON.parse(raw ?? "null"); if (!j || typeof j !== "object") return EMPTY_PREFS; return { app: typeof j.app === "object" && j.app ? j.app : {}, hosts: typeof j.hosts === "object" && j.hosts ? j.hosts : {} }; } catch { return EMPTY_PREFS; }
}
export function searchDefs(q: string): SettingDef[] {
  const w = q.trim().toLowerCase(); if (!w) return [];
  return DEFS.filter((d) => `${d.label} ${d.desc} ${d.keywords ?? ""} ${groupLabel(d.group)}`.toLowerCase().includes(w));
}
export function applyNote(d: SettingDef): string | null {
  if (d.apply === "reconnect") return "Applies after reconnecting";
  if (d.apply === "restart") return "Applies after restarting Tauminus";
  if (d.apply === "apply") return "Needs Apply";
  return null;
}

/* ---------- Keyboard shortcuts ---------- */
export type Platform = "windows" | "mac";
export interface ShortcutDef { id: string; label: string; to: "app" | "terminal"; def: { windows: string; mac: string } }
export const SHORTCUT_DEFS: ShortcutDef[] = [
  { id: "palette", label: "Command palette", to: "app", def: { windows: "Ctrl+Shift+P", mac: "⌘⇧P" } },
  { id: "newTerminal", label: "New local terminal", to: "app", def: { windows: "Ctrl+Shift+T", mac: "⌘T" } },
  { id: "split", label: "Split pane", to: "app", def: { windows: "Ctrl+\\", mac: "⌘\\" } },
  { id: "nav", label: "Toggle sidebar tree or rail", to: "app", def: { windows: "Ctrl+Shift+H", mac: "⌘⇧H" } },
  { id: "save", label: "Save file", to: "app", def: { windows: "Ctrl+S", mac: "⌘S" } },
  { id: "settings", label: "Open Settings", to: "app", def: { windows: "Ctrl+,", mac: "⌘," } },
  { id: "maximizePane", label: "Maximize or restore pane", to: "app", def: { windows: "Ctrl+Shift+Enter", mac: "⌘⇧Enter" } },
  { id: "closePane", label: "Close focused pane", to: "app", def: { windows: "Ctrl+Shift+X", mac: "⌘⇧X" } },
  { id: "closeTab", label: "Close tab", to: "app", def: { windows: "Ctrl+Shift+W", mac: "⌘W" } },
  { id: "termCopy", label: "Copy selection", to: "terminal", def: { windows: "Ctrl+Shift+C", mac: "⌘C" } },
  { id: "termPaste", label: "Paste", to: "terminal", def: { windows: "Ctrl+Shift+V", mac: "⌘V" } },
  { id: "termInterrupt", label: "Interrupt (sent to shell)", to: "terminal", def: { windows: "Ctrl+C", mac: "⌃C" } },
  { id: "termClear", label: "Clear screen (sent to shell)", to: "terminal", def: { windows: "Ctrl+L", mac: "⌃L" } },
  { id: "termSearch", label: "Reverse history search (sent to shell)", to: "terminal", def: { windows: "Ctrl+R", mac: "⌃R" } },
];
export const kbdKey = (id: string) => `kbd:${id}`;
export function bindingOf(p: Prefs, id: string, platform: Platform): string {
  const v = p.app[kbdKey(id)]; if (typeof v === "string") { try { const j = JSON.parse(v) as Partial<Record<Platform, string>>; if (typeof j[platform] === "string") return j[platform]!; } catch { /* ignore */ } }
  return SHORTCUT_DEFS.find((d) => d.id === id)?.def[platform] ?? "";
}
export function setBinding(p: Prefs, id: string, platform: Platform, combo: string): Prefs {
  const cur = p.app[kbdKey(id)]; let j: Partial<Record<Platform, string>> = {};
  try { j = typeof cur === "string" ? JSON.parse(cur) : {}; } catch { j = {}; }
  return { ...p, app: { ...p.app, [kbdKey(id)]: JSON.stringify({ ...j, [platform]: combo }) } };
}
/** Another command that already uses this key on this platform, if any. Unassigned ("") never conflicts. */
export function findConflict(p: Prefs, id: string, combo: string, platform: Platform): ShortcutDef | null {
  if (!combo) return null;
  return SHORTCUT_DEFS.find((d) => d.id !== id && bindingOf(p, d.id, platform) === combo) ?? null;
}
/** Key event → label in the platform's notation. Modifier-only presses return "". */
export function comboFromEvent(e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey?: boolean }, platform: Platform): string {
  if (typeof e.key !== "string" || !e.key || ["Control", "Meta", "Shift", "Alt"].includes(e.key)) return "";
  const k = e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (platform === "mac") return `${e.ctrlKey ? "⌃" : ""}${e.altKey ? "⌥" : ""}${e.metaKey ? "⌘" : ""}${e.shiftKey ? "⇧" : ""}${k}`;
  return [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Win", k].filter(Boolean).join("+");
}

/* ---------- Host dependencies ---------- */
export type DepState = "not-installed" | "up-to-date" | "update-available" | "unsupported" | "unknown" | "check-failed";
export type DepSource = "apt" | "brew" | "apk" | "herdr-installer" | "manual" | "none";
export interface Dep {
  hostId: string; name: "tmux" | "Herdr Core"; installed?: string; available?: string; source: DepSource;
  /** What installing needs and whether this account has it. */
  permission: { needs: "sudo" | "user"; ok: boolean; note?: string }; state: DepState; compat: string;
  phase: "idle" | "checking" | "updating" | "failed" | "done"; log: string[]; error?: string; checkedAt?: string; unsupportedWhy?: string;
}
export const DEP_LABEL: Record<DepState, string> = { "not-installed": "Not installed", "up-to-date": "Up to date", "update-available": "Update available", unsupported: "Unsupported", unknown: "Unknown", "check-failed": "Check failed" };
export type CheckOutcome = { kind: "ok"; installed?: string; available?: string } | { kind: "failed"; error: string };
/** A failed check keeps what we knew (installed version) and never reads as Not installed. */
export function applyCheck(d: Dep, o: CheckOutcome, at: string): Dep {
  if (o.kind === "failed") return { ...d, phase: "idle", state: "check-failed", error: o.error, checkedAt: at, log: [...d.log, `check failed: ${o.error}`] };
  if (d.unsupportedWhy) return { ...d, phase: "idle", state: "unsupported", checkedAt: at };
  const installed = o.installed ?? d.installed; const available = o.available ?? d.available;
  const state: DepState = !installed ? "not-installed" : available && available !== installed ? "update-available" : available ? "up-to-date" : "unknown";
  const { error: _e, ...rest } = d;
  return { ...rest, phase: "idle", installed, available, state, checkedAt: at } as Dep;
}
/** Whether Tauminus may install/update right now, with the reason when not. Never replaces a manual install. */
export function canUpdate(d: Dep, connected: boolean): { ok: true; verb: "Install" | "Update" } | { ok: false; reason: string; instructions?: boolean } {
  if (!connected) return { ok: false, reason: "Host is disconnected" };
  if (d.phase === "checking" || d.phase === "updating") return { ok: false, reason: d.phase === "checking" ? "Check running" : "Update running" };
  if (d.state === "unsupported") return { ok: false, reason: d.unsupportedWhy ?? "Not supported on this OS", instructions: true };
  if (d.state === "check-failed" || d.state === "unknown") return { ok: false, reason: "Check again first; the installed state is not known" };
  if (d.state === "up-to-date") return { ok: false, reason: "Already up to date" };
  if (d.source === "manual") return { ok: false, reason: "Installed manually; Tauminus will not replace it with another method", instructions: true };
  if (!d.permission.ok) return { ok: false, reason: d.permission.note ?? `Needs ${d.permission.needs} on this host`, instructions: true };
  return { ok: true, verb: d.state === "not-installed" ? "Install" : "Update" };
}
/** What an update does to running sessions. The runtime server is never killed or restarted to finish it. */
export function updateImpact(d: Dep, sessions: number) {
  return {
    restartsServer: false as const, autoRestart: false as const, mustChoose: sessions > 0,
    text: sessions > 0 ? `${sessions} ${d.name} session${sessions === 1 ? "" : "s"} keep running on the current server (${d.installed}) until they end. New sessions use the new version after that. Nothing is restarted.` : `No ${d.name} sessions running. New sessions use the new version.`,
  };
}
export const installCommand = (d: Dep, ver?: string) =>
  d.name === "tmux" ? (d.source === "brew" ? "brew upgrade tmux" : d.source === "apk" ? "sudo apk add tmux" : `sudo apt-get install --only-upgrade -y tmux${ver ? `=${ver}` : ""}`) : "curl -fsSL https://get.herdr.dev | sh -s -- --user";
export function finishUpdate(d: Dep, o: { ok: true; version: string } | { ok: false; error: string }): Dep {
  if (!o.ok) return { ...d, phase: "failed", error: o.error, log: [...d.log, o.error] };
  return { ...d, phase: "done", installed: o.version, available: o.version, state: "up-to-date", log: [...d.log, `verified: ${d.name === "tmux" ? "tmux -V" : "herdr --version"} → ${o.version}`] };
}

/* ---------- Application update (this computer) ---------- */
export type AppPhase = "idle" | "checking" | "up-to-date" | "available" | "downloading" | "ready" | "offline" | "failed";
export interface AppUpdate { phase: AppPhase; current: string; latest?: string; progress: number; error?: string; postponed?: boolean }
export interface Affected { terminals: number; agents: number; transfers: number; forwards: number; plainSsh?: number; persistentSsh?: number }
/** Restart never happens by itself. Anything running on this computer must be listed and confirmed first. */
export function restartPlan(a: Affected) {
  const items = [a.terminals && `${plural(a.terminals, "local terminal")} end`, a.agents && `${plural(a.agents, "local agent session")} stop`, a.transfers && `${plural(a.transfers, "running transfer")} stop and can be resumed`, a.forwards && `${plural(a.forwards, "port forward")} stop until restart`, a.plainSsh && `${plural(a.plainSsh, "plain SSH terminal")} end (no tmux/Herdr to reattach)`, a.persistentSsh && `${a.persistentSsh} tmux/Herdr tab${a.persistentSsh === 1 ? "" : "s"} disconnect and reattach after restart if the host is reachable`].filter(Boolean) as string[];
  return { autoRestart: false as const, mustConfirm: items.length > 0, items };
}
