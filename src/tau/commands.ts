import { LayoutTemplate, Bot, Columns2, Folder, Globe, KeyRound, Laptop, MessageSquareDot, Moon, PanelLeft, PanelRight, RefreshCw, Server, Settings2, Sun, Terminal as TerminalIcon, Wrench, type LucideIcon } from "lucide-react";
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
  /** Agent sessions on every host; going to one never starts a new agent. */
  rescan?: (hostId: string) => void; scanning?: Record<string, boolean>;
  sessions?: { id: string; name: string; agent: string; target: string; status: string; disabled?: string }[]; goSession?: (id: string) => void;
  newLocalTerminal: () => void; newShellTab: (s?: string) => void; newAgentTab: (a: string) => unknown; toggleSplit: () => void; setNavOpen: (v: boolean) => void; setInspectorOpen: (v: boolean) => void;
  openRouteTab: (k: "preview" | "settings") => void; openProject: (id: string, tabId?: string) => void; reconnect: (id: string) => void; addHost: () => void; openTools: (s: ToolSection) => void; openAttention: () => void; setTheme: (t: ThemePref) => void;
}

export function buildCommands(c: CommandCtx): Command[] {
  const hn = (id: string) => c.hosts.find((h) => h.id === id)?.name ?? "";
  const list: Command[] = [
    { id: "nav.sidebar", group: "Navigate", label: c.navOpen ? "Hide sidebar" : "Show sidebar", shortcut: shortcutLabel("nav", c.platform), icon: PanelLeft, run: () => c.setNavOpen(!c.navOpen) },
    { id: "nav.inspector", group: "Navigate", label: c.inspectorOpen ? "Hide files and changes" : "Show files and changes", icon: PanelRight, run: () => c.setInspectorOpen(!c.inspectorOpen) },
    { id: "nav.attention", group: "Navigate", label: "Needs input", target: `${c.attentionCount} waiting for a reply`, icon: MessageSquareDot, run: c.openAttention },
    ...(c.openStart ? [{ id: "nav.start", group: "Navigate" as const, label: "Open start screen", target: "Local terminal, hosts, recent work", keywords: "home welcome start", icon: LayoutTemplate, run: c.openStart }] : []),
    { id: "nav.reset-layout", group: "Navigate", label: "Reset layout", target: "Sidebar, inspector and split sizes", keywords: "resize width default", icon: LayoutTemplate, run: () => c.resetLayout?.() },
    ...(c.openTabs ?? []).map((x): Command => ({ id: `nav.tab.${x.id}`, group: "Project & sessions", label: x.name, target: x.target, keywords: "tab session", icon: TerminalIcon, run: () => c.openProject(x.projectId, x.id) })),
    ...c.projects.map((p): Command => ({ id: `nav.project.${p.id}`, group: "Project & sessions", label: p.name, target: `${hn(p.hostId)} · ${p.path}`, keywords: "project open switch", icon: Folder, run: () => c.openProject(p.id) })),
    ...(c.sessions ?? []).map((x): Command => ({ id: `agent.session.${x.id}`, group: "Terminal & agents", label: x.name, target: `${x.agent} · ${x.target} · ${x.status}`, keywords: "agent session go", icon: Bot, ...(x.disabled ? { disabled: x.disabled } : {}), run: () => c.goSession?.(x.id) })),
    { id: "term.local", group: "Terminal & agents", label: "New local terminal", target: "This computer", shortcut: shortcutLabel("newTerminal", c.platform), icon: TerminalIcon, run: c.newLocalTerminal },
    ...(c.host.kind !== "local" ? [{ id: "term.host", group: "Terminal & agents" as const, label: "New terminal", target: `${c.host.name} · ${c.project.path}`, icon: TerminalIcon, ...(c.host.status !== "connected" ? { disabled: `${c.host.name} is ${c.host.status}` } : {}), run: () => c.newShellTab() }] : []),
    ...AGENTS.map((a): Command => {
      const ok = canLaunchAgent(c.host, a);
      const reason = !c.host.agents.includes(a) ? `Not installed on ${c.host.name}` : `${c.host.name} is ${c.host.status}`;
      return { id: `agent.${a}`, group: "Terminal & agents", label: `Start ${a}`, target: `${c.host.name} · ${c.project.name}`, keywords: "agent", icon: Bot, ...(ok ? {} : { disabled: reason }), run: () => { c.newAgentTab(a); } };
    }),
    { id: "proj.split", group: "Project & sessions", label: "Split or change layout", target: c.project.name, shortcut: shortcutLabel("split", c.platform), icon: Columns2, ...(c.canSplit ? {} : { disabled: "Open a terminal or agent tab first" }), run: c.toggleSplit },
    { id: "proj.preview", group: "Project & sessions", label: "Open web preview", target: c.project.name, icon: Globe, run: () => c.openRouteTab("preview") },
    ...c.hosts.filter((h) => h.kind !== "local").map((h): Command => ({
      id: `proj.reconnect.${h.id}`, group: "Project & sessions", label: `Reconnect ${h.name}`, target: h.runtime, icon: RefreshCw,
      ...(h.status === "reconnecting" ? { disabled: "Reconnect already running" } : h.status === "connected" ? { disabled: "Already connected" } : {}), run: () => c.reconnect(h.id),
    })),
    ...(c.rescan ? c.hosts.filter((h) => h.kind !== "local").map((h): Command => ({ id: `tools.rescan.${h.id}`, group: "Host tools", label: `Rescan sessions on ${h.name}`, target: "tmux / Herdr", keywords: "discover tmux herdr preflight", icon: RefreshCw, ...(c.scanning?.[h.id] ? { disabled: "Scan already running" } : h.status !== "connected" ? { disabled: `${h.name} is ${h.status}` } : {}), run: () => c.rescan?.(h.id) })) : []),
    { id: "tools.hosts", group: "Host tools", label: "Host tools", icon: Wrench, run: () => c.openTools("Hosts") },
    { id: "tools.addhost", group: "Host tools", label: "Connect SSH host…", icon: Server, run: c.addHost },
    { id: "tools.sftp", group: "Host tools", label: "SFTP transfers", icon: Server, run: () => c.openTools("SFTP") },
    { id: "tools.keys", group: "Host tools", label: "Keys & vaults", icon: KeyRound, run: () => c.openTools("Keys & vaults") },
    { id: "tools.tunnels", group: "Host tools", label: "Tunnels", icon: Server, run: () => c.openTools("Tunnels") },
    { id: "set.host", group: "Settings", label: "Host settings", target: c.host.name, icon: Settings2, run: () => c.openRouteTab("settings") },
    { id: "set.theme.dark", group: "Settings", label: "Theme: Dark", icon: Moon, ...(c.theme === "dark" ? { disabled: "Already active" } : {}), run: () => c.setTheme("dark") },
    { id: "set.theme.light", group: "Settings", label: "Theme: Light", icon: Sun, ...(c.theme === "light" ? { disabled: "Already active" } : {}), run: () => c.setTheme("light") },
    { id: "set.theme.system", group: "Settings", label: "Theme: System", icon: Laptop, ...(c.theme === "system" ? { disabled: "Already active" } : {}), run: () => c.setTheme("system") },
  ];
  return list;
}

/** 0 = no match. Label prefix beats word prefix beats substring beats target/keyword match. */
export function score(cmd: Pick<Command, "label" | "target" | "keywords">, q: string): number {
  const s = q.trim().toLowerCase(); if (!s) return 1;
  const l = cmd.label.toLowerCase();
  if (l.startsWith(s)) return 100 - l.length / 100;
  if (l.split(/[\s:/·-]+/).some((w) => w.startsWith(s))) return 60;
  if (l.includes(s)) return 40;
  if ((cmd.target ?? "").toLowerCase().includes(s)) return 20;
  if ((cmd.keywords ?? "").toLowerCase().includes(s)) return 10;
  return 0;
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
  const scored = cmds.map((c) => ({ c, s: score(c, query) })).filter((x) => x.s > 0);
  const secs = GROUPS.filter((g) => g !== "Recent").map((g) => {
    const rows = scored.filter((x) => x.c.group === g).sort((a, b) => b.s - a.s);
    return { group: g as Group, items: rows.map((x) => x.c), best: rows[0]?.s ?? 0 };
  }).filter((x) => x.items.length).sort((a, b) => b.best - a.best);
  return secs.map(({ group, items }) => ({ group, items }));
}
