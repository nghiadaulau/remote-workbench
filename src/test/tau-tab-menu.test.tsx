import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TauProvider, useTau } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import { hosts as HOSTS, type Pane, type Tab } from "@/tau/data";
import { NAME_MAX, bulkMessage, bulkReason, bulkTargets, checkName, configReason, hostPathRef, mergeInto, moveReason, readConfigs, runtimeSession, selectAfterBulk, splitReason, splitWith, stripOrder, toConfig, workingDir } from "@/tau/tabs-logic";

(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView = function () {};
(globalThis as unknown as { DOMRect: unknown }).DOMRect = class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} get left() { return this.x; } get top() { return this.y; } get right() { return this.x + this.width; } get bottom() { return this.y + this.height; } static fromRect(r: { x?: number; y?: number; width?: number; height?: number } = {}) { return new (globalThis as never as { DOMRect: new (...a: number[]) => unknown }).DOMRect(r.x ?? 0, r.y ?? 0, r.width ?? 0, r.height ?? 0); } };
HTMLCanvasElement.prototype.getContext = (() => null) as never;
beforeEach(() => localStorage.clear());

const pane = (id: string, extra: Partial<Pane> = {}): Pane => ({ id, title: id, kind: "shell", shell: "bash", status: "connected", lines: [], ...extra });
const tab = (id: string, extra: Partial<Tab> = {}): Tab => ({ id, projectId: "p", type: "terminal", name: id, panes: [pane(`${id}-1`)], layout: "rows", ...extra });

describe("strip order and bulk closes", () => {
  const strip = stripOrder([tab("a"), tab("b", { pinned: true }), tab("c"), tab("d", { type: "preview", panes: [] })]);
  it("puts pinned tabs first and keeps the rest in order", () => {
    expect(strip.map((t) => t.id)).toEqual(["b", "a", "c", "d"]);
    const same = [tab("x", { pinned: true }), tab("y")];
    expect(stripOrder(same)).toBe(same);
  });
  it("never includes pinned tabs and follows strip order", () => {
    expect(bulkTargets(strip, "c", "others").map((t) => t.id)).toEqual(["a", "d"]);
    expect(bulkTargets(strip, "c", "all").map((t) => t.id)).toEqual(["a", "c", "d"]);
    expect(bulkTargets(strip, "c", "left").map((t) => t.id)).toEqual(["a"]);
    expect(bulkTargets(strip, "c", "right").map((t) => t.id)).toEqual(["d"]);
    expect(bulkTargets(strip, "missing", "all")).toEqual([]);
  });
  it("names why a bulk close would close nothing", () => {
    expect(bulkReason(strip, "b", "left")).toBe("No tabs to the left");
    expect(bulkReason(strip, "a", "left")).toBe("Only pinned tabs to the left");
    expect(bulkReason(strip, "d", "right")).toBe("No tabs to the right");
    expect(bulkReason(strip, "c", "right")).toBeUndefined();
    expect(bulkReason([tab("a")], "a", "others")).toBe("No other tabs");
    expect(bulkReason([tab("a"), tab("b", { pinned: true })], "a", "others")).toBe("No other unpinned tabs");
    expect(bulkReason([tab("a", { pinned: true })], "a", "all")).toBe("All tabs are pinned");
  });
  it("writes one toast with correct plurals", () => {
    expect(bulkMessage([tab("a", { type: "preview" })])).toBe("Closed 1 tab.");
    expect(bulkMessage([tab("a"), tab("b", { type: "diff" })])).toBe("Closed 2 tabs. The session keeps running on the host.");
    expect(bulkMessage([tab("a"), tab("b", { type: "agent" }), tab("c")])).toBe("Closed 3 tabs. Sessions keep running on the host.");
  });
  it("keeps the selected tab when it stays, else the anchor, else the last tab left", () => {
    expect(selectAfterBulk(strip, ["a"], "c", "d")).toBe("c");
    expect(selectAfterBulk(strip, ["a", "c"], "c", "d")).toBe("d");
    expect(selectAfterBulk(strip, ["a", "c", "d"], "a", "d")).toBe("b");
    expect(selectAfterBulk([tab("a")], ["a"], "a", "a")).toBe("");
  });
});

describe("copy references", () => {
  const local = HOSTS.find((h) => h.kind === "local")!; const dev = HOSTS.find((h) => h.id === "dev-box")!;
  it("uses the focused pane's folder, else the project path", () => {
    const t = tab("a", { panes: [pane("1", { cwd: "/srv/a" }), pane("2")] });
    expect(workingDir(t, "1", "/srv")).toBe("/srv/a");
    expect(workingDir(t, "2", "/srv")).toBe("/srv");
    expect(workingDir(tab("p", { panes: [] }), undefined, "/srv")).toBe("/srv");
  });
  it("writes user@addr:path for SSH hosts and the bare path for This computer", () => {
    expect(hostPathRef(dev, "~/synapse")).toBe("vinh@10.24.0.8:~/synapse");
    expect(hostPathRef(local, "C:\\work\\tauminus")).toBe("C:\\work\\tauminus");
  });
  it("finds a session name only for tmux and Herdr tabs", () => {
    expect(runtimeSession(tab("a", { runtime: { kind: "tmux", session: "ops" } }))).toBe("ops");
    expect(runtimeSession(tab("a", { runtime: { kind: "herdr", session: "eval" } }))).toBe("eval");
    expect(runtimeSession(tab("a", { runtime: { kind: "plain" } }))).toBeUndefined();
    expect(runtimeSession(tab("a"))).toBeUndefined();
  });
});

describe("splits and moves", () => {
  it("adds a pane with the layout of the direction, up to four panes", () => {
    const t = splitWith(tab("a"), pane("n"), "right");
    expect(t.layout).toBe("cols"); expect(t.panes.map((p) => p.id)).toEqual(["a-1", "n"]);
    expect(splitWith(tab("a"), pane("n"), "down").layout).toBe("rows");
    expect(splitReason(tab("a", { type: "preview", panes: [] }))).toBe("Only terminal and agent tabs split");
    expect(splitReason(tab("a", { panes: [pane("1"), pane("2"), pane("3"), pane("4")] }))).toBe("A tab holds up to 4 panes");
    expect(splitReason(tab("a"))).toBeUndefined();
  });
  it("moves panes into the active tab only between two different session tabs", () => {
    const a = tab("a"), b = tab("b", { type: "agent" });
    expect(moveReason(a, a)).toBe("Already the active tab");
    expect(moveReason(a, undefined)).toBe("No active tab in this project");
    expect(moveReason(tab("d", { type: "diff", panes: [] }), a)).toBe("File tabs do not split");
    expect(moveReason(tab("w", { type: "preview", panes: [] }), a)).toBe("Only terminal and agent tabs move");
    expect(moveReason(a, tab("p", { type: "preview", panes: [] }))).toBe("The active tab is not a terminal or agent tab");
    expect(moveReason(a, tab("w", { windows: [{ index: 0, name: "x" }] }))).toBe("Tabs that switch tmux windows stay apart");
    expect(moveReason(tab("big", { panes: [pane("1"), pane("2"), pane("3")] }), tab("c", { panes: [pane("4"), pane("5")] }))).toBe("A tab holds up to 4 panes");
    expect(moveReason(b, a)).toBeUndefined();
    const m = mergeInto(a, b, "down");
    expect(m.layout).toBe("rows"); expect(m.panes.map((p) => p.id)).toEqual(["a-1", "b-1"]);
  });
});

describe("names and launch configs", () => {
  it("trims, refuses empty and taken names, and caps the length", () => {
    expect(checkName("  build  ", "tab name")).toEqual({ ok: true, name: "build" });
    expect(checkName("   ", "tab name")).toEqual({ ok: false, reason: "Enter a tab name" });
    expect(checkName("x".repeat(NAME_MAX + 1), "tab name")).toEqual({ ok: false, reason: "Use 60 characters or fewer" });
    expect(checkName("Dev", "config name", ["dev"])).toEqual({ ok: false, reason: "Dev is already used in this project" });
  });
  it("serializes panes, shells, agents, folders and layout but never output", () => {
    const t = tab("a", { layout: "cols", panes: [pane("1", { shell: "pwsh", title: "PowerShell", lines: [{ k: "out", t: "secret" }] }), pane("2", { kind: "agent", agent: "Codex", title: "Codex", cwd: "/srv/x" })] });
    const c = toConfig(t, "  Dev  ", "/srv", "bash", "c1");
    expect(c).toEqual({ id: "c1", projectId: "p", name: "Dev", type: "terminal", shell: "pwsh", cwd: "/srv", layout: "cols", panes: [
      { kind: "shell", shell: "pwsh", cwd: "/srv", title: "PowerShell" },
      { kind: "agent", agent: "Codex", cwd: "/srv/x", title: "Codex" },
    ] });
    expect(JSON.stringify(c)).not.toContain("secret");
    expect(readConfigs(JSON.stringify([c, { id: 1 }, null]))).toEqual([c]);
    expect(readConfigs("not json")).toEqual([]);
    const dev = HOSTS.find((h) => h.id === "dev-box")!;
    expect(configReason(c, dev)).toBeUndefined();
    expect(configReason(c, { ...dev, agents: [] })).toBe("Codex is not installed on dev-box");
    expect(configReason(c, { ...dev, status: "offline" })).toBe("dev-box is offline");
  });
});

/* ---------- The menu in the desktop tab strip ---------- */
let tau: ReturnType<typeof useTau>;
function Probe() { tau = useTau(); return null; }
const app = (pid = "local-tauminus") => { const r = render(<TauProvider><Probe /><Desktop /></TauProvider>); act(() => tau.openProject(pid)); return r; };
const stripTab = (name: string) => screen.getAllByRole("tab").find((el) => el.closest(".td-tab-scroll") && el.querySelector(".td-trunc")?.textContent === name)!;
const openMenu = (name: string) => { fireEvent.contextMenu(stripTab(name)); return screen.getByRole("menu", { name: `${name} actions` }); };
/** Labels in order, with "|" for each separator. */
const structure = (menu: HTMLElement) => [...menu.children].map((el) => (el.getAttribute("role") === "separator" ? "|" : el.querySelector("span")?.textContent ?? ""));
const item = (menu: HTMLElement, label: string) => within(menu).getAllByRole("menuitem").find((el) => el.querySelector("span")?.textContent === label)!;
const tabsOf = (pid = "local-tauminus") => tau.tabs[pid]!;

describe("tab menu", () => {
  it("groups pane, close, copy, split, pin, rename and config actions in that order", () => {
    app();
    expect(structure(openMenu("pwsh"))).toEqual([
      "Maximize Pane", "Close Pane", "Share Session…", "|",
      "Close", "Close Other Tabs", "Close All Tabs", "Close Tabs to the Left", "Close Tabs to the Right", "|",
      "Copy Path/Reference…", "|",
      "Split Right", "Split and Move Right", "Split Down", "Split and Move Down", "|",
      "Pin Tab", "|", "Rename Tab…", "Rename Pane…", "|", "Save as New Config…",
    ]);
  });
  it("keeps the reason of every disabled item visible", () => {
    app();
    let m = openMenu("pwsh");
    expect(item(m, "Close Tabs to the Left")).toBeDisabled();
    expect(item(m, "Close Tabs to the Left")).toHaveAttribute("data-reason", "No tabs to the left");
    expect(item(m, "Split and Move Right")).toHaveAttribute("data-reason", "Already the active tab");
    expect(item(m, "Split and Move Down")).toHaveTextContent("Already the active tab");
    fireEvent.keyDown(m, { key: "Escape" });
    m = openMenu("Web preview");
    expect(structure(m)[0]).toBe("Close");
    expect(item(m, "Close Tabs to the Right")).toHaveAttribute("data-reason", "No tabs to the right");
    expect(item(m, "Split Right")).toHaveAttribute("data-reason", "Only terminal and agent tabs split");
    expect(item(m, "Split and Move Down")).toHaveAttribute("data-reason", "Only terminal and agent tabs move");
    expect(item(m, "Rename Pane…")).toHaveAttribute("data-reason", "Only terminal and agent tabs have panes");
    expect(item(m, "Save as New Config…")).toHaveAttribute("data-reason", "Only terminal and agent tabs");
  });
  it("opens from Shift+F10 and the ⋮ button; Escape closes and Tab closes", () => {
    app();
    fireEvent.keyDown(stripTab("OpenCode"), { key: "F10", shiftKey: true });
    const m = screen.getByRole("menu", { name: "OpenCode actions" });
    fireEvent.keyDown(m, { key: "Tab" });
    expect(screen.queryByRole("menu", { name: "OpenCode actions" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Actions for OpenCode" }));
    const m2 = screen.getByRole("menu", { name: "OpenCode actions" });
    fireEvent.keyDown(m2, { key: "End" });
    expect(document.activeElement?.textContent).toContain("Save as New Config…");
    fireEvent.keyDown(m2, { key: "Home" });
    // Maximize pane and Close pane are disabled on a one-pane tab, so Home lands on Share session.
    expect(document.activeElement?.textContent).toContain("Share Session…");
    fireEvent.keyDown(m2, { key: "Escape" });
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("pins a tab first, hides its close button, and bulk closes skip it", () => {
    app();
    fireEvent.click(item(openMenu("OpenCode"), "Pin Tab"));
    const names = () => [...document.querySelectorAll(".td-tab-scroll [role=tab] .td-trunc")].map((e) => e.textContent);
    expect(names()).toEqual(["OpenCode", "pwsh", "Web preview"]);
    expect(screen.queryByRole("button", { name: "Close OpenCode" })).toBeNull();
    expect(within(stripTab("OpenCode")).getByRole("img", { name: "Pinned" })).toBeInTheDocument();
    expect(structure(openMenu("OpenCode"))).toContain("Unpin Tab");
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    fireEvent.click(item(openMenu("pwsh"), "Close Other Tabs"));
    expect(tabsOf().map((t) => t.name)).toEqual(["pwsh", "OpenCode"]);
    expect(tau.toastMsg).toBe("Closed 1 tab.");
    expect(item(openMenu("pwsh"), "Close Other Tabs")).toHaveAttribute("data-reason", "No other unpinned tabs");
    fireEvent.click(item(screen.getByRole("menu"), "Close All Tabs"));
    expect(tabsOf().map((t) => t.name)).toEqual(["OpenCode"]);
    expect(tau.toastMsg).toBe("Closed 1 tab. The session keeps running on the host.");
    // Close still works on a pinned tab: preview closes at once, sessions ask first.
    fireEvent.click(item(openMenu("OpenCode"), "Close"));
    expect(tau.overlay).toEqual({ kind: "close-tab", tabId: tabsOf()[0]!.id });
  });
  it("closes tabs to the left and right in strip order, detaching agent sessions", () => {
    app();
    const before = tau.sessions.length;
    fireEvent.click(item(openMenu("OpenCode"), "Close Tabs to the Right"));
    expect(tabsOf().map((t) => t.name)).toEqual(["pwsh", "OpenCode"]);
    fireEvent.click(item(openMenu("pwsh"), "Close Tabs to the Right"));
    expect(tabsOf().map((t) => t.name)).toEqual(["pwsh"]);
    expect(tau.sessions.length).toBe(before);
    expect(tau.sessions.find((s) => s.agent === "OpenCode" && s.projectId === "local-tauminus")?.tabId).toBeUndefined();
  });
  it("Copy Path/Reference opens a second level with Back; ArrowLeft and Escape return", () => {
    app("dev-synapse");
    const m = openMenu("Claude Code");
    item(m, "Copy Path/Reference…").focus();
    fireEvent.keyDown(m, { key: "ArrowRight" });
    const sub = screen.getByRole("menu", { name: "Copy Path/Reference" });
    expect(structure(sub)).toEqual(["Back", "|", "Copy working directory", "Copy host and path", "Copy session name", "Copy tab name"]);
    expect(item(sub, "Copy host and path")).toHaveTextContent("vinh@10.24.0.8:~/synapse");
    expect(item(sub, "Copy session name")).toHaveTextContent("synapse-claude");
    expect(document.activeElement).toBe(item(sub, "Copy working directory"));
    fireEvent.keyDown(sub, { key: "ArrowLeft" });
    const back = screen.getByRole("menu", { name: "Claude Code actions" });
    expect(document.activeElement).toBe(item(back, "Copy Path/Reference…"));
    fireEvent.click(item(back, "Copy Path/Reference…"));
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.getByRole("menu", { name: "Claude Code actions" })).toBeInTheDocument();
    fireEvent.click(item(screen.getByRole("menu"), "Copy Path/Reference…"));
    fireEvent.click(item(screen.getByRole("menu"), "Copy session name"));
    expect(tau.toastMsg).toBe("Copied session name");
    expect(screen.queryByRole("menu")).toBeNull();
  });
  it("disables Copy session name on a plain local tab", () => {
    app();
    fireEvent.click(item(openMenu("pwsh"), "Copy Path/Reference…"));
    const sub = screen.getByRole("menu", { name: "Copy Path/Reference" });
    expect(item(sub, "Copy session name")).toHaveAttribute("data-reason", "Not a tmux or Herdr session");
    expect(item(sub, "Copy host and path")).toHaveTextContent("C:\\work\\tauminus");
    fireEvent.click(item(sub, "Copy working directory"));
    expect(tau.toastMsg).toBe("Copied working directory");
  });
  it("splits a tab right with a new shell pane and moves another tab's panes into the active tab", () => {
    app();
    const oc = tabsOf().find((t) => t.name === "OpenCode")!;
    fireEvent.click(item(openMenu("OpenCode"), "Split Right"));
    let t = tabsOf().find((x) => x.id === oc.id)!; const split = t;
    expect(t.layout).toBe("cols"); expect(t.panes.map((p) => p.kind)).toEqual(["agent", "shell"]);
    expect(tau.tab?.id).toBe(oc.id); expect(tau.focusedPaneId).toBe(t.panes[1]!.id);
    act(() => tau.selectTab(tabsOf()[0]!.id));
    fireEvent.click(item(openMenu("OpenCode"), "Split and Move Down"));
    expect(tabsOf().map((x) => x.name)).toEqual(["pwsh", "Web preview"]);
    t = tabsOf()[0]!;
    // Two panes side by side, then two more moved in below: the split goes across the row, so the tab becomes a Grid.
    expect(t.layout).toBe("grid"); expect(t.panes).toHaveLength(4);
    expect(tau.tab?.id).toBe(t.id); expect(tau.focusedPaneId).toBe(split.panes[1]!.id);
    expect(tau.sessions.find((s) => s.paneId === oc.panes[0]!.id)?.tabId).toBe(t.id);
    expect(item(openMenu("pwsh"), "Split Down")).toHaveAttribute("data-reason", "A tab holds up to 4 panes");
  });
  it("renames a tab: prefilled, empty refused inline, trimmed, Escape cancels", () => {
    app();
    fireEvent.click(item(openMenu("pwsh"), "Rename Tab…"));
    const dlg = screen.getByRole("dialog", { name: "Rename tab" });
    const input = within(dlg).getByLabelText("Tab name") as HTMLInputElement;
    expect(input.value).toBe("pwsh"); expect(input.maxLength).toBe(60);
    fireEvent.change(input, { target: { value: "   " } });
    expect(within(dlg).getByRole("alert")).toHaveTextContent("Enter a tab name");
    expect(within(dlg).getByRole("button", { name: "Rename" })).toBeDisabled();
    fireEvent.change(input, { target: { value: "OpenCode" } });
    expect(within(dlg).getByRole("alert")).toHaveTextContent("OpenCode is already used in this project");
    fireEvent.change(input, { target: { value: "  build  " } });
    fireEvent.submit(input.closest("form")!);
    expect(tabsOf()[0]!.name).toBe("build");
    expect(tau.toastMsg).toBe("Renamed tab to build");
    fireEvent.click(item(openMenu("build"), "Rename Tab…"));
    const again = screen.getByRole("dialog", { name: "Rename tab" });
    fireEvent.change(within(again).getByLabelText("Tab name"), { target: { value: "other" } });
    fireEvent.keyDown(again, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(tabsOf()[0]!.name).toBe("build");
  });
  it("renames the focused pane", () => {
    app();
    const t = tabsOf()[0]!;
    act(() => tau.focusPane(t.id, t.panes[1]!.id));
    fireEvent.click(item(openMenu("pwsh"), "Rename Pane…"));
    const input = screen.getByLabelText("Pane name") as HTMLInputElement;
    expect(input.value).toBe("Tests");
    fireEvent.change(input, { target: { value: "Unit tests" } });
    fireEvent.click(screen.getByRole("button", { name: "Rename" }));
    expect(tabsOf()[0]!.panes.map((p) => p.title)).toEqual(["PowerShell", "Unit tests"]);
  });
  it("saves a config with a unique name and opens it from New tab with fresh panes", () => {
    app();
    expect(document.querySelector(".td-launcher")).toBeNull();
    fireEvent.click(item(openMenu("pwsh"), "Save as New Config…"));
    let dlg = screen.getByRole("dialog", { name: "Save as new config" });
    expect((within(dlg).getByLabelText("Config name") as HTMLInputElement).value).toBe("pwsh");
    expect(within(dlg).getByRole("list", { name: "Panes in this config" }).children).toHaveLength(2);
    fireEvent.change(within(dlg).getByLabelText("Config name"), { target: { value: " Dev and tests " } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Save config" }));
    expect(tau.toastMsg).toBe("Saved config Dev and tests");
    expect(tau.configs).toMatchObject([{ name: "Dev and tests", projectId: "local-tauminus", layout: "cols", type: "terminal", panes: [{ kind: "shell", shell: "pwsh", title: "PowerShell" }, { kind: "shell", shell: "bash", title: "Tests" }] }]);
    expect(JSON.parse(localStorage.getItem("tau.v2.configs") ?? "[]")).toHaveLength(1);
    fireEvent.click(item(openMenu("pwsh"), "Save as New Config…"));
    dlg = screen.getByRole("dialog", { name: "Save as new config" });
    fireEvent.change(within(dlg).getByLabelText("Config name"), { target: { value: "dev and tests" } });
    expect(within(dlg).getByRole("alert")).toHaveTextContent("dev and tests is already used in this project");
    fireEvent.keyDown(dlg, { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: "New tab" }));
    // jsdom has no layout, so the anchored launcher never gets a position and stays visibility:hidden.
    const launcher = document.querySelector<HTMLElement>(".td-launcher [role=menu]")!;
    expect(launcher).toHaveAttribute("aria-label", "New tab on This computer");
    expect(within(launcher).getByText("Saved configs")).toBeInTheDocument();
    const cfg = within(launcher).getByText("Dev and tests").closest("button")!;
    expect(cfg).toHaveAttribute("role", "menuitem"); expect(cfg).toHaveTextContent("2 panes");
    fireEvent.click(cfg);
    const opened = tabsOf().find((t) => t.name === "Dev and tests")!;
    expect(opened.layout).toBe("cols");
    expect(opened.panes.map((p) => p.title)).toEqual(["PowerShell", "Tests"]);
    expect(opened.panes[1]!.lines).toEqual([]);
    expect(tau.tab?.id).toBe(opened.id);
  });
  it("shows no Saved configs section in a project without configs", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "New tab" }));
    expect(document.querySelector(".td-launcher [role=menu]")).toHaveAttribute("aria-label", "New tab on This computer");
    expect(screen.queryByText("Saved configs")).toBeNull();
  });
});
