import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, deletionImpact, needsTypedConfirm, useTau } from "@/tau/store";
import { allowedModes, groupSessions, hostAxes } from "@/tau/agents";
import { hosts } from "@/tau/data";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());
const H = (id: string) => hosts.find((h) => h.id === id)!;

describe("launch path", () => {
  it("first launch opens a local terminal, never Start", () => {
    const { result } = setup();
    act(() => { result.current.boot({ startup: "restore" }); });
    expect(result.current.startOpen).toBe(false);
    expect(result.current.host.kind).toBe("local");
    expect(result.current.tab?.type).toBe("terminal");
  });
  it("a saved workspace is restored without Start", () => {
    const first = setup();
    act(() => { first.result.current.boot({ startup: "restore" }); });
    act(() => first.result.current.openProject("dev-synapse"));
    first.unmount();
    const { result } = setup();
    act(() => { result.current.boot({ startup: "restore" }); });
    expect(result.current.startOpen).toBe(false);
  });
  it("Herdr space gone shows in the project, not on Start", () => {
    const { result } = setup();
    act(() => result.current.applyDemo("herdr-gone"));
    expect(result.current.startOpen).toBe(false);
    expect(result.current.project.id).toBe("gpu-nlp");
    expect(result.current.goneSpaces.map((g) => g.space)).toEqual(["nlp-sweep"]);
    act(() => result.current.dismissGone("gpu-nlp"));
    expect(result.current.goneDismissed).toContain("gpu-nlp");
  });
});

describe("mock covers every Agents group", () => {
  it("all five groups appear, with Interrupted, Unconfirmed and Unknown sessions", () => {
    const { result } = setup();
    expect(groupSessions(result.current.sessions).map((g) => g.id)).toEqual(["attention", "progress", "completed", "idle", "unknown"]);
    const st = new Set(result.current.sessions.map((s) => s.status));
    for (const k of ["interrupted", "unconfirmed", "unknown"]) expect(st.has(k as never)).toBe(true);
  });
  it("Completed and Failed are unseen until opened", () => {
    const { result } = setup();
    expect(result.current.sessions.find((s) => s.id === "s-nlp-sweep")?.unseen).toBe(true);
    act(() => result.current.goSession("s-nlp-sweep"));
    expect(result.current.sessions.find((s) => s.id === "s-nlp-sweep")?.unseen).toBeUndefined();
  });
});

describe("typed confirmation on production", () => {
  it("applies to high-impact commands on production hosts only", () => {
    expect(needsTypedConfirm(H("prod-web"), "systemctl restart storefront")).toBe(true);
    expect(needsTypedConfirm(H("prod-web"), "git status")).toBe(false);
    expect(needsTypedConfirm(H("dev-box"), "systemctl restart storefront")).toBe(false);
  });
  it("holds an agent's tool call on prod-web until the host name is typed", () => {
    const { result } = setup();
    act(() => result.current.openProject("prod-storefront"));
    const tab = result.current.projectTabs.find((x) => x.type === "agent")!;
    const pane = tab.panes[0]!;
    act(() => result.current.answer(pane.id, 0));
    expect(result.current.overlay).toMatchObject({ kind: "confirm", cmd: "systemctl restart storefront", byAgent: "Claude Code" });
    expect(result.current.findPane(pane.id)?.pane.question).toBeDefined();
    act(() => result.current.answer(pane.id, 0, true));
    expect(result.current.findPane(pane.id)?.pane.question).toBeUndefined();
  });
  it("agents on production run supervised only", () => {
    expect(allowedModes(H("prod-web")).full).toBe(false);
    expect(allowedModes(H("dev-box")).full).toBe(true);
  });
});

describe("hosts", () => {
  it("connection, runtime and freshness are separate axes", () => {
    expect(hostAxes(H("edge-ams-1")).connDetail).toBe("Reconnecting, attempt 3, next try 14:16");
    expect(hostAxes(H("build-mac")).connection).toBe("Needs attention");
    const st = hostAxes(H("staging"), [{ name: "tmux", version: "3.4" }]);
    expect(st.connDetail).toBe("Unreachable since 14:02: no route to host (staging.internal port 22)");
    expect(st.freshness).toBe("Cached at 14:02");
    expect(hostAxes(H("dev-box"), [{ name: "tmux", version: "3.4" }]).runtime).toBe("Running tmux 3.4");
  });
  it("deleting a host lists its open work, then removes it with its tabs", () => {
    const { result } = setup();
    const imp = result.current.hostImpact("dev-box");
    expect(imp.sessions.length).toBeGreaterThan(0);
    expect(imp.tabs.length).toBeGreaterThan(0);
    expect(deletionImpact("nope", { projects: [], tabs: {}, sessions: [], tunnels: [], jobs: [] }).tabs).toEqual([]);
    act(() => result.current.deleteHost("dev-box", "detach"));
    expect(result.current.hosts.some((h) => h.id === "dev-box")).toBe(false);
    expect(result.current.sessions.some((s) => s.hostId === "dev-box")).toBe(false);
  });
});
