import { LayoutTemplate, Bot, Columns2, Folder, FolderSync, Globe, Network, KeyRound, Laptop, MessageSquareDot, Moon, PanelLeft, PanelRight, RefreshCw, Server, Settings2, Sun, Terminal as TerminalIcon, Wrench, type LucideIcon, agentIconFor, FolderPlus } from "./icons";
import { AGENTS, type Host, type Project } from "./data";
import { canLaunchAgent, shortcutLabel, type Platform, type ThemePref, type ToolSection } from "./store";

/** Display order with an empty query: Recent (this session) first, then where work happens. */
export const GROUPS = ["Recent", "Project & sessions", "Terminal & agents", "Navigate", "Host tools", "Settings"] as const;
export type Group = (typeof GROUPS)[number];
export interface Command { id: string; group: Exclude<Group, "Recent">; label: string; target?: string; shortcut?: string; icon: LucideIcon; disabled?: string; keywords?: string; run: () => void }

/** What the palette needs from the store. Kept narrow so it can be built and tested without UI. */
export interface CommandCtx {
  platform: Platform; host: Host; project: Project; hosts: Host[]; projects: Project[]; navOpen: boolean; inspectorOpen: boolean; theme: ThemePref; attentionCount: number;
  canSplit: boolean;
  /** Every open tab across projects, so recent tabs can be reopened from the palette. */
  openTabs?: { id: string; name: string; projectId: string; target: string }[];
  resetLayout?: () => void; openStart?: () => void;
  openSettings?: (group?: import("./settings-logic").GroupId, hostId?: string) => void;
  /** Agent sessions on every host; going to one never starts a new agent. */
  rescan?: (hostId: string) => void; scanning?: Record<string, boolean>;
  sessions?: { id: string; name: string; agent: string; target: string; status: string; disabled?: string }[]; goSession?: (id: string) => void;
  newLocalTerminal: () => void; newShellTab: (s?: string) => void; newAgentTab: (a: string) => unknown; toggleSplit: () => void; setNavOpen: (v: boolean) => void; setInspectorOpen: (v: boolean) => void;
  openRouteTab: (k: "preview" | "settings") => void; openProject: (id: string, tabId?: string) => void; reconnect: (id: string) => void; addHost: () => void; addProject?: () => void; openTools: (s: ToolSection) => void; openAttention: () => void; setTheme: (t: ThemePref) => void;
}

export function buildCommands(c: CommandCtx): Command[] {
  const hn = (id: string) => c.hosts.find((h) => h.id === id)?.name ?? "";
  const list: Command[] = [
    { id: "nav.sidebar", group: "Navigate", label: c.navOpen ? "Hide sidebar" : "Show sidebar", shortcut: shortcutLabel("nav", c.platform), icon: PanelLeft, run: () => c.setNavOpen(!c.navOpen) },
    { id: "nav.inspector", group: "Navigate", label: c.inspectorOpen ? "Hide files and changes" : "Show files and changes", icon: PanelRight, run: () => c.setInspectorOpen(!c.inspectorOpen) },
    { id: "nav.attention", group: "Navigate", label: "Needs input", target: `${c.attentionCount} waiting for a reply`, icon: MessageSquareDot, run: c.openAttention },
    ...(c.openStart ? [{ id: "nav.start", group: "Navigate" as const, label: "Open start screen", target: "Local terminal, hosts, recent work", keywords: "home welcome start", icon: LayoutTemplate, run: c.openStart }] : []),
    { id: "nav.reset-layout", group: "Navigate", label: "Reset layout", target: "Sidebar, inspector and split sizes", keywords: "reset layout resize width default sizes restore", icon: LayoutTemplate, run: () => c.resetLayout?.() },
    ...(c.openTabs ?? []).map((x): Command => ({ id: `nav.tab.${x.id}`, group: "Project & sessions", label: x.name, target: x.target, keywords: "tab session", icon: TerminalIcon, run: () => c.openProject(x.projectId, x.id) })),
    ...c.projects.map((p): Command => ({ id: `nav.project.${p.id}`, group: "Project & sessions", label: p.name, target: `${p.path} on ${hn(p.hostId)}`, keywords: "project open switch", icon: Folder, run: () => c.openProject(p.id) })),
    ...(c.sessions ?? []).map((x): Command => ({ id: `agent.session.${x.id}`, group: "Terminal & agents", label: x.name, target: `${x.agent}, ${x.target}, ${x.status}`, keywords: "agent session go", icon: agentIconFor(x.agent), ...(x.disabled ? { disabled: x.disabled } : {}), run: () => c.goSession?.(x.id) })),
    { id: "term.local", group: "Terminal & agents", label: "New local terminal", target: "This computer", shortcut: shortcutLabel("newTerminal", c.platform), icon: TerminalIcon, run: c.newLocalTerminal },
    ...(c.host.kind !== "local" ? [{ id: "term.host", group: "Terminal & agents" as const, label: "New terminal", target: `${c.project.path} on ${c.host.name}`, icon: TerminalIcon, ...(c.host.status !== "connected" ? { disabled: `${c.host.name} is ${c.host.status}` } : {}), run: () => c.newShellTab() }] : []),
    ...AGENTS.map((a): Command => {
      const ok = canLaunchAgent(c.host, a);
      const reason = !c.host.agents.includes(a) ? `Not installed on ${c.host.name}` : `${c.host.name} is ${c.host.status}`;
      return { id: `agent.${a}`, group: "Terminal & agents", label: `Start ${a}`, target: `${c.project.name} on ${c.host.name}`, keywords: "agent", icon: agentIconFor(a), ...(ok ? {} : { disabled: reason }), run: () => { c.newAgentTab(a); } };
    }),
    { id: "proj.split", group: "Project & sessions", label: "Split or change layout", target: c.project.name, keywords: "split pane panes columns rows side by side layout", shortcut: shortcutLabel("split", c.platform), icon: Columns2, ...(c.canSplit ? {} : { disabled: "Open a terminal or agent tab first" }), run: c.toggleSplit },
    { id: "proj.preview", group: "Project & sessions", label: "Open web preview", target: c.project.name, icon: Globe, run: () => c.openRouteTab("preview") },
    ...c.hosts.filter((h) => h.kind !== "local").map((h): Command => ({
      id: `proj.reconnect.${h.id}`, group: "Project & sessions", label: `Reconnect ${h.name}`, target: h.runtime, icon: RefreshCw,
      ...(h.status === "reconnecting" ? { disabled: "Reconnect already running" } : h.status === "connected" ? { disabled: "Already connected" } : {}), run: () => c.reconnect(h.id),
    })),
    ...(c.rescan ? c.hosts.filter((h) => h.kind !== "local").map((h): Command => ({ id: `tools.rescan.${h.id}`, group: "Host tools", label: `Rescan sessions on ${h.name}`, target: "tmux / Herdr", keywords: "rescan discover tmux herdr preflight sessions", icon: RefreshCw, ...(c.scanning?.[h.id] ? { disabled: "Scan already running" } : h.status !== "connected" ? { disabled: `${h.name} is ${h.status}` } : {}), run: () => c.rescan?.(h.id) })) : []),
    { id: "tools.hosts", group: "Host tools", label: "Host tools", keywords: "tools hosts manage connections", icon: Wrench, run: () => c.openTools("Hosts") },
    ...(c.addProject ? [{ id: "proj.add", group: "Project & sessions", label: "Add project", target: "A folder on any host", keywords: "add project open folder new project workspace path directory", icon: FolderPlus, run: c.addProject } as Command] : []),
    { id: "tools.addhost", group: "Host tools", label: "Add host", target: "Connect over SSH or import ~/.ssh/config", keywords: "add host new host connect ssh server machine remote import config", icon: Server, run: c.addHost },
    { id: "tools.sftp", group: "Host tools", label: "SFTP transfers", keywords: "sftp files upload download copy transfer scp", icon: FolderSync, run: () => c.openTools("SFTP") },
    { id: "tools.keys", group: "Host tools", label: "Keys & vaults", keywords: "keys key identity vault unlock fingerprint credentials", icon: KeyRound, run: () => c.openTools("Keys & vaults") },
    { id: "tools.termtools", group: "Host tools", label: "Snippets and session logs", keywords: "snippets snippet logs log history terminal tools", icon: Wrench, run: () => c.openTools("Terminal tools") },
    { id: "tools.tunnels", group: "Host tools", label: "Tunnels", keywords: "tunnels port forward forwarding ports socks", icon: Network, run: () => c.openTools("Tunnels") },
    { id: "set.open", group: "Settings", label: "Settings", target: "App", shortcut: shortcutLabel("settings", c.platform), keywords: "settings preferences options config configure", icon: Settings2, run: () => (c.openSettings ? c.openSettings() : c.openRouteTab("settings")) },
    { id: "set.host", group: "Settings", label: "Host settings", target: c.host.name, keywords: "default shell host config", icon: Settings2, run: () => (c.openSettings ? c.openSettings("terminal", c.host.id) : c.openRouteTab("settings")) },
    ...(c.openSettings ? [
      { id: "set.updates", group: "Settings" as const, label: "Check for updates", target: "This computer and host dependencies", keywords: "update upgrade version tmux herdr dependencies", icon: RefreshCw, run: () => c.openSettings!("updates") },
      { id: "set.shortcuts", group: "Settings" as const, label: "Keyboard shortcuts", keywords: "keys bindings hotkeys keymap", icon: Settings2, run: () => c.openSettings!("shortcuts") },
      { id: "set.terminal", group: "Settings" as const, label: "Terminal font and colours", keywords: "font size colour color scheme cursor", icon: Settings2, run: () => c.openSettings!("terminal") },
    ] : []),
    { id: "set.theme.dark", group: "Settings", label: "Theme: Dark", icon: Moon, ...(c.theme === "dark" ? { disabled: "Already active" } : {}), run: () => c.setTheme("dark") },
    { id: "set.theme.light", group: "Settings", label: "Theme: Light", icon: Sun, ...(c.theme === "light" ? { disabled: "Already active" } : {}), run: () => c.setTheme("light") },
    { id: "set.theme.system", group: "Settings", label: "Theme: System", icon: Laptop, ...(c.theme === "system" ? { disabled: "Already active" } : {}), run: () => c.setTheme("system") },
  ];
  return list;
}

/** 0 = no match. Label prefix beats word prefix beats substring beats target/keyword match. */
export function score(cmd: Pick<Command, "label" | "target" | "keywords">, q: string): number {
  const s = q.trim().toLowerCase(); if (!s) return 1;
  const l = cmd.label.toLowerCase(); const kw = ` ${(cmd.keywords ?? "").toLowerCase()} `;
  const marks = [
    l.startsWith(s) ? 100 - l.length / 100 : 0,
    l.split(/[\s:/-]+/).some((w) => w.startsWith(s)) ? 60 : 0,
    kw.includes(` ${s} `) ? 50 : 0, // whole keyword or synonym phrase
    l.includes(s) ? 40 : 0,
    kw.includes(` ${s}`) ? 30 : 0,
    (cmd.target ?? "").toLowerCase().includes(s) ? 20 : 0,
    kw.includes(s) ? 10 : 0,
  ];
  return Math.max(...marks);
}

export interface Section { group: Group; items: Command[] }
/** Groups with headings. No query: fixed order, Recent first. With a query: groups and rows sorted by best score. */
export function groupCommands(cmds: Command[], q: string, recent: string[] = []): Section[] {
  const query = q.trim();
  if (!query) {
    const rec = recent.map((id) => cmds.find((c) => c.id === id)).filter((c): c is Command => !!c && !c.disabled);
    const out: Section[] = rec.length ? [{ group: "Recent", items: rec }] : [];
    for (const g of GROUPS) { if (g === "Recent") continue; const items = cmds.filter((c) => c.group === g); if (items.length) out.push({ group: g, items }); }
    return out;
  }
  const scored = cmds.map((c) => ({ c, s: score(c, query) })).filter((x) => x.s > 0).map((x) => ({ ...x, s: x.c.disabled ? x.s - 15 : x.s }));
  const secs = GROUPS.filter((g) => g !== "Recent").map((g) => {
    const rows = scored.filter((x) => x.c.group === g).sort((a, b) => b.s - a.s);
    return { group: g as Group, items: rows.map((x) => x.c), best: rows[0]?.s ?? 0 };
  }).filter((x) => x.items.length).sort((a, b) => b.best - a.best);
  return secs.map(({ group, items }) => ({ group, items }));
}
