import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, isDestructive, startupAction, useTau } from "@/tau/store";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());

describe("startup", () => {
  it("restores when saved, else opens a new local terminal; Home/tools only when chosen", () => {
    expect(startupAction("restore", true)).toBe("restore");
    expect(startupAction("restore", false)).toBe("new");
    expect(startupAction("new", true)).toBe("new");
    expect(startupAction("tools", true)).toBe("tools");
  });
  it("first launch opens the local shell in the home project", () => {
    const { result } = setup();
    act(() => { result.current.boot({ startup: "restore" }); });
    expect(result.current.host.kind).toBe("local");
    expect(result.current.project.id).toBe("local-home");
    expect(result.current.tab?.type).toBe("terminal");
    expect(result.current.tools).toBeNull();
  });
});

describe("store", () => {
  it("⌘T always creates a local terminal, even from an SSH project", () => {
    const { result } = setup();
    act(() => result.current.openProject("dev-synapse"));
    act(() => { result.current.newLocalTerminal(); });
    expect(result.current.host.kind).toBe("local");
    expect(result.current.tab?.type).toBe("terminal");
  });
  it("switching projects preserves each project's tabs", () => {
    const { result } = setup();
    act(() => result.current.openProject("dev-synapse"));
    const n = result.current.projectTabs.length;
    act(() => { result.current.newShellTab("zsh"); });
    act(() => result.current.openProject("gpu-nlp"));
    act(() => result.current.openProject("dev-synapse"));
    expect(result.current.projectTabs.length).toBe(n + 1);
  });
  it("preview and settings tabs are single per project", () => {
    const { result } = setup();
    act(() => result.current.openProject("dev-synapse"));
    act(() => { result.current.openRouteTab("preview"); });
    act(() => { result.current.openRouteTab("preview"); });
    expect(result.current.projectTabs.filter((t) => t.type === "preview")).toHaveLength(1);
  });
  it("destructive commands on production ask for confirmation", () => {
    expect(isDestructive("systemctl restart app")).toBe(true);
    expect(isDestructive("git status")).toBe(false);
    const { result } = setup();
    act(() => result.current.openProject("prod-storefront"));
    const pane = result.current.tab!.panes[0]!.id;
    let r = "";
    act(() => { r = result.current.runCommand(pane, "systemctl restart storefront"); });
    expect(r).toBe("confirm");
    expect(result.current.overlay?.kind).toBe("confirm");
  });
  it("answering an agent question removes it from Needs you", () => {
    const { result } = setup();
    const before = result.current.attention.filter((a) => a.kind === "input").length;
    const a = result.current.attention.find((x) => x.kind === "input")!;
    act(() => result.current.answer(a.paneId!, 0));
    expect(result.current.attention.filter((x) => x.kind === "input").length).toBe(before - 1);
  });
  it("reconnect never applies to the local host and reattaches SSH hosts", () => {
    vi.useFakeTimers();
    const { result } = setup();
    act(() => result.current.reconnect("local"));
    expect(result.current.hosts.find((h) => h.id === "local")!.status).toBe("connected");
    act(() => result.current.reconnect("staging"));
    expect(result.current.hosts.find((h) => h.id === "staging")!.status).toBe("reconnecting");
    act(() => { vi.advanceTimersByTime(2000); });
    expect(result.current.hosts.find((h) => h.id === "staging")!.status).toBe("connected");
    vi.useRealTimers();
  });
});
