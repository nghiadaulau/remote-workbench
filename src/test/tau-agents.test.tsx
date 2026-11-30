import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau } from "@/tau/store";
import { STATUS, agentStatusUnavailable, groupSessions, groupOf, isStale, needsInputCount, offlineText, onConnectionLost, onTabClosed, requestCancel, sortSessions, statusFromProcess, type AgentSession } from "@/tau/agents";
import { hosts } from "@/tau/data";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());
const S = (id: string, status: AgentSession["status"], started: number): AgentSession => ({ id, agent: "Codex", name: id, hostId: "dev-box", projectId: "dev-synapse", status, since: "", started });

describe("agent ordering", () => {
  it("Needs input and Failed first, then Working, Idle, Starting/Unknown, then finished", () => {
    const out = sortSessions([S("done", "completed", 1), S("idle", "idle", 1), S("unk", "unknown", 1), S("work", "working", 1), S("fail", "failed", 2), S("ask", "needs-input", 1)]);
    expect(out.map((x) => x.id)).toEqual(["ask", "fail", "work", "idle", "unk", "done"]);
  });
  it("keeps a stable order by start time inside a group", () => {
    expect(sortSessions([S("b", "working", 20), S("a", "working", 10)]).map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("groups in order Need Attention, In Progress, Completed, Idle and hides empty groups", () => {
    const list = [S("i", "idle", 1), S("c", "completed", 1), S("w", "working", 1), S("f", "failed", 1)];
    expect(groupSessions(list).map((g) => g.label)).toEqual(["Need Attention", "In Progress", "Completed", "Idle"]);
    expect(groupSessions([S("w", "working", 1)]).map((g) => g.label)).toEqual(["In Progress"]);
  });
  it("maps every status to its group; unknown goes to Idle", () => {
    expect(["needs-input", "failed"].map((s) => groupOf(s as never))).toEqual(["attention", "attention"]);
    expect(["starting", "working", "cancelling"].map((s) => groupOf(s as never))).toEqual(["progress", "progress", "progress"]);
    expect(["completed", "cancelled"].map((s) => groupOf(s as never))).toEqual(["completed", "completed"]);
    expect(["idle", "unknown"].map((s) => groupOf(s as never))).toEqual(["idle", "idle"]);
  });
});

describe("counts", () => {
  it("one Needs input number everywhere, not inflated by the offline host", () => {
    const { result } = setup();
    const r = result.current;
    expect(r.needsInput).toBe(3);
    expect(r.attention.length).toBe(r.needsInput);
    expect(needsInputCount(r.sessions)).toBe(3);
    expect(r.connIssues.offline.map((h) => h.name)).toEqual(["staging"]);
  });
  it("mock covers every status, and two Claude Code sessions on dev-box", () => {
    const { result } = setup();
    const seen = new Set(result.current.sessions.map((s) => s.status));
    for (const k of Object.keys(STATUS)) expect(seen.has(k as never)).toBe(true);
    expect(result.current.sessions.filter((s) => s.agent === "Claude Code" && s.hostId === "dev-box").length).toBe(2);
  });
});

describe("honesty rules", () => {
  it("closing a tab keeps the status and the session (detached)", () => {
    const { result } = setup();
    act(() => result.current.openProject("dev-synapse"));
    const tab = result.current.projectTabs.find((x) => x.name === "Codex")!;
    const before = result.current.sessions.find((s) => s.tabId === tab.id)!;
    act(() => result.current.closeTab(tab.id, "detach"));
    const after = result.current.sessions.find((s) => s.id === before.id)!;
    expect(after.status).toBe("completed");
    expect(after.tabId).toBeUndefined();
    expect(onTabClosed(S("a", "working", 1)).status).toBe("working");
  });
  it("a lost connection neither hides nor finishes a session", () => {
    const { result } = setup();
    const n = result.current.sessions.length;
    act(() => result.current.disconnect("dev-box"));
    expect(result.current.sessions.length).toBe(n);
    const s = result.current.sessions.find((x) => x.id === "s-cloudops-claude")!;
    expect(s.status).toBe("working");
    expect(isStale(s, result.current.hosts)).toBe(true);
    expect(onConnectionLost(S("a", "working", 1)).status).toBe("working");
  });
  it("a running process alone is Unknown, and a cancel stays Cancelling until confirmed", () => {
    expect(statusFromProcess(true)).toBe("unknown");
    expect(requestCancel(S("a", "working", 1)).status).toBe("cancelling");
  });
  it("offline staging rows stay, with honest copy; plain SSH host says status is unavailable", () => {
    const { result } = setup();
    expect(result.current.sessions.filter((s) => s.hostId === "staging").length).toBe(2);
    const st = result.current.hosts.find((h) => h.id === "staging")!;
    expect(offlineText(st)).toBe("Disconnected · last seen 14:02 with tmux session `api`; state unknown until reconnect");
    expect(result.current.hosts.filter(agentStatusUnavailable).map((h) => h.name)).toEqual(["edge-ams-1"]);
  });
  it("going to a detached session attaches it once and never starts a new agent", () => {
    vi.useFakeTimers();
    const { result } = setup();
    const total = result.current.sessions.length;
    act(() => result.current.goSession("s-cloudops-claude"));
    expect(result.current.attaching).toBe("s-cloudops-claude");
    act(() => { vi.advanceTimersByTime(900); });
    const s = result.current.sessions.filter((x) => x.id === "s-cloudops-claude");
    expect(s.length).toBe(1);
    expect(s[0]!.paneId).toBe(result.current.focusedPaneId);
    expect(s[0]!.status).toBe("working");
    expect(result.current.sessions.length).toBe(total);
    act(() => result.current.goSession("s-cloudops-claude"));
    expect(result.current.sessions.length).toBe(total);
    vi.useRealTimers();
  });
});

import { sortAttention } from "@/tau/agents";
describe("needs input order", () => {
  it("oldest question first, rows without a time last", () => {
    expect(sortAttention([{ id: "a", since: "14:04" }, { id: "b" }, { id: "c", since: "9:50" }, { id: "d", since: "13:48" }]).map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
  });
});
