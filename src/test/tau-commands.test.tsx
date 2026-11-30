import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, canLaunchAgent, useTau } from "@/tau/store";
import { buildCommands, groupCommands, type CommandCtx } from "@/tau/commands";
import { hosts, projects } from "@/tau/data";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
beforeEach(() => localStorage.clear());

const ctx = (over: Partial<CommandCtx> = {}): CommandCtx => ({
  platform: "windows", host: hosts[0]!, project: projects[0]!, hosts, projects, navOpen: true, inspectorOpen: true, theme: "system", attentionCount: 2, canSplit: true,
  newLocalTerminal: vi.fn(), newShellTab: vi.fn(), newAgentTab: vi.fn(), toggleSplit: vi.fn(), setNavOpen: vi.fn(), setInspectorOpen: vi.fn(), openRouteTab: vi.fn(), openProject: vi.fn(), reconnect: vi.fn(), addHost: vi.fn(), openTools: vi.fn(), openAttention: vi.fn(), setTheme: vi.fn(), ...over,
});

describe("command palette", () => {
  it("without a query lists groups in fixed order, Recent first when present", () => {
    const g = groupCommands(buildCommands(ctx()), "", ["term.local"]).map((s) => s.group);
    expect(g).toEqual(["Recent", "Project & sessions", "Terminal & agents", "Navigate", "Host tools", "Settings"]);
  });
  it("without history the palette starts with Project & sessions, not Hide sidebar", () => {
    const secs = groupCommands(buildCommands(ctx()), "", []);
    expect(secs[0]!.group).toBe("Project & sessions");
    expect(secs[0]!.items[0]!.label).not.toBe("Hide sidebar");
  });
  it("a query keeps headings and puts the best-matching group first", () => {
    const secs = groupCommands(buildCommands(ctx()), "terminal");
    expect(secs[0]!.group).toBe("Terminal & agents");
    expect(secs[0]!.items[0]!.label).toBe("New local terminal");
  });
  it("matches projects by host name without gluing the path into the label", () => {
    const secs = groupCommands(buildCommands(ctx()), "gpu-lab");
    const nav = secs.find((s) => s.group === "Project & sessions")!;
    expect(nav.items.map((c) => c.label)).toContain("NLP");
    expect(nav.items.find((c) => c.label === "NLP")!.target).toBe("~/NLP on gpu-lab");
  });
  it("no match returns no sections", () => {
    expect(groupCommands(buildCommands(ctx()), "xyzzy")).toEqual([]);
  });
  it("reconnect is disabled while a reconnect runs and for connected hosts", () => {
    const hs = hosts.map((h) => (h.id === "staging" ? { ...h, status: "reconnecting" as const } : h));
    const cmds = buildCommands(ctx({ hosts: hs }));
    expect(cmds.find((c) => c.id === "proj.reconnect.staging")!.disabled).toBe("Reconnect already running");
    expect(cmds.find((c) => c.id === "proj.reconnect.dev-box")!.disabled).toBe("Already connected");
  });
  it("shortcuts follow the platform", () => {
    expect(buildCommands(ctx()).find((c) => c.id === "term.local")!.shortcut).toBe("Ctrl+Shift+T");
    expect(buildCommands(ctx({ platform: "mac" })).find((c) => c.id === "term.local")!.shortcut).toBe("⌘T");
  });
});

describe("agents", () => {
  it("an agent not installed on the host is disabled with a reason and cannot launch", () => {
    const local = hosts[0]!; // This computer: Claude Code, Codex, OpenCode
    expect(canLaunchAgent(local, "Hermes")).toBe(false);
    expect(buildCommands(ctx()).find((c) => c.id === "agent.Hermes")!.disabled).toBe("Not installed on This computer");
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    const before = result.current.projectTabs.length;
    let r: unknown = "x";
    act(() => { r = result.current.newAgentTab("Hermes"); });
    expect(r).toBeNull();
    expect(result.current.projectTabs.length).toBe(before);
    act(() => { r = result.current.newAgentTab("Codex"); });
    expect(result.current.projectTabs.length).toBe(before + 1);
  });
});

describe("inspector", () => {
  it("opens on Files for a folder without Git", () => {
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    expect(result.current.inspector).toBe("Files");
    act(() => result.current.setInspector("Changes"));
    act(() => result.current.openProject("local-home"));
    expect(result.current.inspector).toBe("Files");
  });
});
