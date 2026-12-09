import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import { buildCommands, groupCommands, type CommandCtx } from "@/tau/commands";
import { hosts, projects, initialTunnels } from "@/tau/data";
import { conflictsFor, endedText, enqueue, jobAction, keepBothName, planTransfer, queueSummary, releaseTab, scrollbackLines, scrollbackText, SHARE_SCOPE, shareAct, shareMark, sharingStatus, newShare, startTunnel, tick, addTunnelUser, type FsEntry, type Job } from "@/tau/hosttools-logic";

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

describe("share invites", () => {
  const team = [{ name: "Linh", email: "linh@example.com" }, { name: "Minh", email: "minh.tran@example.com" }, { name: "Thảo", email: "thao.nguyen@example.com" }];
  it("suggests by name or email, ignores accents, skips people already taken", async () => {
    const { inviteMatches } = await import("@/tau/hosttools-logic");
    expect(inviteMatches("tran", team, []).map((m) => m.name)).toEqual(["Minh"]);
    expect(inviteMatches("thao", team, []).map((m) => m.name)).toEqual(["Thảo"]);
    expect(inviteMatches("", team, ["Linh"]).map((m) => m.name)).toEqual(["Minh", "Thảo"]);
  });
  it("resolves a member by name or email and refuses others", async () => {
    const { resolveInvitee } = await import("@/tau/hosttools-logic");
    expect(resolveInvitee("  ", team, [])).toBeNull();
    expect(resolveInvitee("MINH.TRAN@example.com", team, [])).toEqual({ member: team[1] });
    expect(resolveInvitee("Linh", team, ["Linh"])).toEqual({ error: "Linh is already invited" });
    expect(resolveInvitee("guest@other.org", team, [])).toEqual({ error: "Not on this team. Send them the link instead." });
    expect(resolveInvitee("zz", team, [])).toEqual({ error: "No team member matches “zz”" });
    expect(resolveInvitee("n", team, [])).toMatchObject({ error: expect.stringContaining("More than one member") });
    expect(resolveInvitee("tha", team, [])).toEqual({ member: team[2] });
  });
  it("keeps the link expiry in the share", async () => {
    const { newShare, shareAct } = await import("@/tau/hosttools-logic");
    const s = newShare("pane-1"); expect(s.linkExpiry).toBe("1h");
    expect(shareAct(s, { t: "expiry", value: "7d" }).linkExpiry).toBe("7d");
  });
});

describe("share scope and labels", () => {
  it("starts from now with a 1 hour link unless told otherwise", () => {
    expect(newShare("pane-1")).toMatchObject({ scope: "now", linkExpiry: "1h" });
    expect(newShare("pane-1", { scope: "start", linkExpiry: "24h" })).toMatchObject({ scope: "start", linkExpiry: "24h" });
    expect(SHARE_SCOPE).toEqual({ now: "From now on", start: "Whole session" });
  });
  it("counts scrollback rows, not entries", () => {
    expect(scrollbackLines([{ k: "out", t: "a" }, { k: "out", t: "b\nc" }])).toBe(3);
    expect(scrollbackText(1)).toBe("Viewers get the whole scrollback, 1 line.");
    expect(scrollbackText(42)).toBe("Viewers get the whole scrollback, 42 lines.");
    expect(scrollbackText(0)).toBe("Viewers get the whole scrollback. Nothing has been printed yet.");
  });
  it("writes status and end texts with correct plurals", () => {
    expect(sharingStatus(1)).toBe("Sharing 1 session");
    expect(sharingStatus(2)).toBe("Sharing 2 sessions");
    expect(endedText(0)).toBe("Sharing ended. Nobody had joined");
    expect(endedText(1)).toBe("Sharing ended. 1 participant disconnected");
    expect(endedText(3)).toBe("Sharing ended. 3 participants disconnected");
  });
  it("marks a tab only while a pane is shared, with viewers, requests and the full line", () => {
    expect(shareMark([undefined, { ...newShare("p1"), active: false }])).toBeNull();
    expect(shareMark([newShare("p1")])).toEqual({ viewers: 0, pending: false, tip: "Shared. Nobody has joined yet." });
    let s = shareAct(newShare("p1"), { t: "invite", name: "Linh", role: "view" });
    s = shareAct(shareAct(s, { t: "invite", name: "Minh", role: "control" }), { t: "request", name: "Minh" });
    expect(shareMark([s])).toEqual({ viewers: 2, pending: true, tip: "Linh, Minh are viewing. Minh requested control." });
    expect(shareMark([shareAct(s, { t: "drop", name: "Linh" }), newShare("p2")])).toMatchObject({ viewers: 1, pending: true, tip: "2 panes shared. Minh is viewing. Shared. Nobody has joined yet. Minh requested control." });
  });
});

/* ---------- Shared session in the desktop: tab mark, pane bar, start dialog, dividers, status bar ---------- */
(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView = function () {};
(globalThis as unknown as { DOMRect: unknown }).DOMRect = class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} get left() { return this.x; } get top() { return this.y; } get right() { return this.x + this.width; } get bottom() { return this.y + this.height; } static fromRect(r: { x?: number; y?: number; width?: number; height?: number } = {}) { return new (globalThis as never as { DOMRect: new (...a: number[]) => unknown }).DOMRect(r.x ?? 0, r.y ?? 0, r.width ?? 0, r.height ?? 0); } };
HTMLCanvasElement.prototype.getContext = (() => null) as never;
let tau: ReturnType<typeof useTau>;
function Probe() { tau = useTau(); return null; }
const app = () => { render(<TauProvider><Probe /><Desktop /></TauProvider>); act(() => tau.openProject("local-tauminus")); };
const pwsh = () => tau.tabs["local-tauminus"]!.find((x) => x.name === "pwsh")!;
const paneId = () => pwsh().panes[0]!.id;
const stripTab = (name: string) => screen.getAllByRole("tab").find((el) => el.closest(".td-tab-scroll") && el.querySelector(".td-trunc")?.textContent === name)!;
const lastLine = () => pwsh().panes[0]!.lines.at(-1)!;

describe("shared session in the desktop", () => {
  it("shows one live mark in the tab and the tree row, never the share sentence", () => {
    app();
    expect(within(stripTab("pwsh")).queryByTestId("share-mark")).toBeNull();
    act(() => tau.startShare(paneId()));
    const mark = within(stripTab("pwsh")).getByTestId("share-mark");
    expect(mark).toHaveAttribute("data-tip", "Shared. Nobody has joined yet.");
    expect(stripTab("pwsh").textContent).not.toMatch(/Shared|Nobody|viewing/);
    act(() => { tau.share(paneId(), { t: "invite", name: "Minh", role: "control" }); tau.share(paneId(), { t: "invite", name: "Linh", role: "view" }); });
    act(() => tau.share(paneId(), { t: "request", name: "Minh" }));
    expect(mark.textContent).toBe("2");
    expect(mark).toHaveClass("pending");
    expect(mark).toHaveAttribute("aria-label", "Minh, Linh are viewing. Minh requested control.");
    act(() => tau.toggleNode("p:local-tauminus"));
    const row = document.querySelector<HTMLElement>(`[data-tab-id="${pwsh().id}"]`)!;
    expect(within(row).getByTestId("share-mark")).toBeInTheDocument();
  });
  it("puts a bar on the shared pane with Manage and Stop sharing", () => {
    app();
    expect(screen.queryByRole("region", { name: "Session sharing" })).toBeNull();
    act(() => tau.startShare(paneId()));
    const bar = screen.getByRole("region", { name: "Session sharing" });
    expect(bar.closest(".td-pane")).toHaveClass("shared");
    expect(bar).toHaveTextContent("Nobody has joined yet");
    expect(bar).toHaveTextContent("From now on");
    fireEvent.click(within(bar).getByRole("button", { name: "Manage…" }));
    expect(tau.overlay).toEqual({ kind: "share", paneId: paneId() });
    act(() => tau.setOverlay(null));
    act(() => { tau.share(paneId(), { t: "invite", name: "Minh", role: "control" }); });
    act(() => tau.share(paneId(), { t: "request", name: "Minh" }));
    expect(within(bar).getByRole("alert")).toHaveTextContent("Minh requested control");
    fireEvent.click(within(bar).getByRole("button", { name: "Allow" }));
    expect(bar).toHaveTextContent("Minh has control");
    fireEvent.click(within(bar).getByRole("button", { name: "Take back control" }));
    expect(tau.shares[paneId()]!.controller).toBe("You");
    fireEvent.click(within(bar).getByRole("button", { name: "Stop sharing" }));
    expect(tau.shares[paneId()]!.active).toBe(false);
    expect(tau.toastMsg).toBe("Sharing ended. 1 participant disconnected");
    expect(screen.queryByRole("region", { name: "Session sharing" })).toBeNull();
  });
  it("asks what viewers see before starting, from now on by default", () => {
    app();
    act(() => tau.setOverlay({ kind: "share", paneId: paneId() }));
    const now = screen.getByRole("radio", { name: /^From now on/ }); const start = screen.getByRole("radio", { name: /^From the start of the session/ });
    expect(now).toBeChecked(); expect(start).not.toBeChecked();
    const rows = pwsh().panes[0]!.lines.reduce((n, l) => n + l.t.split("\n").length, 0);
    expect(screen.getByText(`Viewers get the whole scrollback, ${rows} lines.`)).toBeInTheDocument();
    expect(screen.getByText(/Earlier output can contain secrets, tokens or prod data/)).toBeInTheDocument();
    fireEvent.click(start);
    expect(start).toBeChecked(); expect(now).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Link expires after" }));
    fireEvent.click(screen.getByRole("option", { name: "24 hours" }));
    fireEvent.click(screen.getByRole("button", { name: /Start sharing/ }));
    expect(tau.shares[paneId()]).toMatchObject({ active: true, scope: "start", linkExpiry: "24h" });
    expect(screen.getByTestId("share-scope")).toHaveTextContent("Viewers see: Whole session");
  });
  it("writes nothing into the pane output when sharing starts and ends", () => {
    app();
    const before = pwsh().panes[0]!.lines.length;
    act(() => tau.startShare(paneId()));
    expect(pwsh().panes[0]!.lines.length).toBe(before);
    act(() => tau.share(paneId(), { t: "end" }));
    expect(pwsh().panes[0]!.lines.length).toBe(before);
    expect(tau.toastMsg).toBe("Sharing ended. Nobody had joined");
  });
  it("counts shared sessions in the status bar and opens the first one", () => {
    app();
    expect(screen.queryByRole("button", { name: /^Sharing \d/ })).toBeNull();
    act(() => tau.startShare(paneId()));
    const oc = tau.tabs["local-tauminus"]!.find((x) => x.name === "OpenCode")!.panes[0]!.id;
    act(() => tau.startShare(oc));
    const item = screen.getByRole("button", { name: "Sharing 2 sessions" });
    act(() => tau.selectTab(tau.tabs["local-tauminus"]!.find((x) => x.name === "OpenCode")!.id));
    fireEvent.click(item);
    expect(tau.overlay).toEqual({ kind: "share", paneId: paneId() });
    expect(tau.tab?.id).toBe(pwsh().id);
  });
});

