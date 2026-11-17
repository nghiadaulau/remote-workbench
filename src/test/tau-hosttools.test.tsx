import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau } from "@/tau/store";
import { buildCommands, groupCommands, type CommandCtx } from "@/tau/commands";
import { hosts, projects, initialTunnels } from "@/tau/data";
import { conflictsFor, enqueue, jobAction, keepBothName, planTransfer, queueSummary, releaseTab, shareAct, newShare, startTunnel, tick, addTunnelUser, type FsEntry, type Job } from "@/tau/hosttools-logic";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
beforeEach(() => localStorage.clear());
const ctx = (): CommandCtx => ({
  platform: "windows", host: hosts[0]!, project: projects[0]!, hosts, projects, navOpen: true, inspectorOpen: true, theme: "system", attentionCount: 2, canSplit: true,
  newLocalTerminal: vi.fn(), newShellTab: vi.fn(), newAgentTab: vi.fn(), toggleSplit: vi.fn(), setNavOpen: vi.fn(), setInspectorOpen: vi.fn(), openRouteTab: vi.fn(), openProject: vi.fn(), reconnect: vi.fn(), addHost: vi.fn(), openTools: vi.fn(), openAttention: vi.fn(), setTheme: vi.fn(), resetLayout: vi.fn(), rescan: vi.fn(), scanning: {},
});

describe("palette synonyms", () => {
  const cases: [string, string][] = [
    ["add host", "tools.addhost"], ["new host", "tools.addhost"], ["connect", "tools.addhost"], ["ssh", "tools.addhost"],
    ["settings", "set.open"], ["preferences", "set.open"], ["split", "proj.split"], ["pane", "proj.split"],
    ["reset layout", "nav.reset-layout"], ["tmux", "tools.rescan.dev-box"], ["sftp", "tools.sftp"], ["tunnel", "tools.tunnels"], ["snippets", "tools.termtools"],
  ];
  for (const [q, id] of cases) it(`"${q}" returns ${id} first`, () => {
    const first = groupCommands(buildCommands(ctx()), q)[0]!.items[0]!;
    expect(first.id + " " + first.label).toMatch(new RegExp("^" + id));
  });
});

const e = (name: string, size: number, modified: string): FsEntry => ({ name, kind: "file", size, modified, perms: "-rw-r--r--" });
describe("SFTP conflicts", () => {
  const src = [e("release.tar.gz", 200, "2026-11-17 10:58"), e("README.md", 10, "2026-11-10"), e("new.txt", 5, "2026-11-17")];
  const dest = [e("release.tar.gz", 180, "2026-11-16 21:44"), e("README.md", 10, "2026-11-10"), e("release (1).tar.gz", 1, "x")];
  it("finds only same-name files", () => expect(conflictsFor(src, dest).map((c) => c.name)).toEqual(["release.tar.gz", "README.md"]));
  it("replace overwrites the same name", () => expect(planTransfer(src, dest, { "release.tar.gz": "replace", "README.md": "replace" }).copies.find((c) => c.src.name === "release.tar.gz")).toMatchObject({ target: "release.tar.gz", replace: true }));
  it("skip copies nothing for that file", () => { const p = planTransfer(src, dest, { "release.tar.gz": "skip", "README.md": "skip" }); expect(p.skipped).toEqual(["release.tar.gz", "README.md"]); expect(p.copies.map((c) => c.target)).toEqual(["new.txt"]); });
  it("keep both renames past taken names", () => { expect(planTransfer(src, dest, { "release.tar.gz": "keep-both", "README.md": "keep-both" }).copies.map((c) => c.target)).toEqual(["release (2).tar.gz", "README (1).md", "new.txt"]); expect(keepBothName("a.txt", [])).toBe("a (1).txt"); });
  it("a conflict without a choice stays pending and is not copied", () => { const p = planTransfer(src, dest, { "README.md": "skip" }); expect(p.pending).toEqual(["release.tar.gz"]); expect(p.copies.some((c) => c.src.name === "release.tar.gz")).toBe(false); });
});

const job = (id: string, over: Partial<Job> = {}): Job => ({ id, file: id, size: 10_000_000, from: { hostId: "local", path: "C:/x" }, to: { hostId: "dev-box", path: "/home/vinh" }, state: "queued", done: 0, ...over });
describe("transfer queue", () => {
  it("adding jobs never expands a collapsed queue", () => { const q = enqueue({ jobs: [], expanded: false }, [job("a"), job("b")]); expect(q.expanded).toBe(false); expect(q.jobs).toHaveLength(2); });
  it("adding jobs keeps an expanded queue expanded", () => expect(enqueue({ jobs: [], expanded: true }, [job("a")]).expanded).toBe(true));
  it("store: addJobs leaves the queue collapsed", () => {
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    expect(result.current.queue.expanded).toBe(false);
    act(() => result.current.addJobs([job("z")]));
    expect(result.current.queue.expanded).toBe(false);
    expect(result.current.queue.jobs.some((j) => j.id === "z")).toBe(true);
  });
  it("runs two at a time, fails with a reason, retries, pauses and cancels", () => {
    let js = tick([job("a"), job("b"), job("c"), job("d", { failAt: "Permission denied" })], 0.1);
    expect(js.filter((j) => j.state === "active").map((j) => j.id)).toEqual(["a", "b"]);
    js = tick(js, 5); js = tick(js, 0.1); js = tick(js, 0.1);
    expect(js.find((j) => j.id === "d")).toMatchObject({ state: "failed", reason: "Permission denied" });
    js = jobAction(js, "d", "retry"); expect(js.find((j) => j.id === "d")!.state).toBe("queued");
    js = jobAction(js, "c", "pause"); expect(js.find((j) => j.id === "c")!.state).toBe("paused");
    js = jobAction(js, "c", "cancel"); expect(js.find((j) => j.id === "c")!.state).toBe("cancelled");
    expect(queueSummary([job("x", { state: "failed" })]).failed).toBe(1);
  });
});

describe("tunnels", () => {
  it("port conflict on This computer names the process and Use next port starts it", () => {
    let ts = startTunnel(initialTunnels(), "tn4");
    expect(ts.find((t) => t.id === "tn4")).toMatchObject({ state: "conflict", conflict: "4300 is in use by node.exe (pid 18244)" });
    ts = startTunnel(ts, "tn4", 4301);
    expect(ts.find((t) => t.id === "tn4")).toMatchObject({ state: "running", listen: 4301 });
  });
  it("closing a preview tab never stops a tunnel another tab uses", () => {
    let ts = addTunnelUser(addTunnelUser(initialTunnels(), "tn1", "tabA"), "tn1", "tabB");
    ts = releaseTab(ts, "tabA");
    expect(ts.find((t) => t.id === "tn1")).toMatchObject({ state: "running", users: ["tabB"] });
    ts = releaseTab(ts, "tabB");
    expect(ts.find((t) => t.id === "tn1")!.state).toBe("running");
  });
  it("store: closing a preview tab keeps its tunnel running", () => {
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    act(() => result.current.openProject("dev-synapse"));
    let id = ""; act(() => { id = result.current.openRouteTab("preview"); });
    expect(result.current.tunnels.find((t) => t.id === "tn1")!.users).toContain(id);
    act(() => result.current.closeTab(id, "end"));
    expect(result.current.tunnels.find((t) => t.id === "tn1")).toMatchObject({ state: "running", users: [] });
  });
  it("running tunnel and unanswered service are separate", () => expect(initialTunnels().find((t) => t.id === "tn3")).toMatchObject({ state: "running", service: "not responding" }));
});

describe("session sharing", () => {
  it("request, allow, viewer drop and end", () => {
    let s = shareAct(newShare("pane-123456"), { t: "invite", name: "Minh", role: "control" });
    s = shareAct(s, { t: "request", name: "Minh" }); expect(s.requests).toEqual(["Minh"]);
    s = shareAct(s, { t: "allow", name: "Minh" }); expect(s.controller).toBe("Minh");
    s = shareAct(s, { t: "drop", name: "Minh" }); expect(s.controller).toBe("You");
    s = shareAct(s, { t: "end" }); expect(s.active).toBe(false); expect(s.participants).toEqual([]);
  });
});
