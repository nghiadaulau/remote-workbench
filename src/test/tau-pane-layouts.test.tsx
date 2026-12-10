import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TauProvider, readLayout, useTau } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import type { Pane, Tab } from "@/tau/data";
import {
  LAYOUT_CHOICES, currentChoice, defaultLayout, equalSizes, fitLayout, fitsLayout, initialSizes, isPaneLayout, layoutAfterAdd, layoutLabel,
  layoutReason, layoutTree, mergeInto, nextLayout, readConfigs, readSizes, splitWith,
} from "@/tau/tabs-logic";

(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView = function () {};
(globalThis as unknown as { DOMRect: unknown }).DOMRect = class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} get left() { return this.x; } get top() { return this.y; } get right() { return this.x + this.width; } get bottom() { return this.y + this.height; } static fromRect(r: { x?: number; y?: number; width?: number; height?: number } = {}) { return new (globalThis as never as { DOMRect: new (...a: number[]) => unknown }).DOMRect(r.x ?? 0, r.y ?? 0, r.width ?? 0, r.height ?? 0); } };
HTMLCanvasElement.prototype.getContext = (() => null) as never;
beforeEach(() => localStorage.clear());

const pane = (id: string): Pane => ({ id, title: id, kind: "shell", shell: "bash", status: "connected", lines: [] });
const tab = (n: number, layout: Tab["layout"] = "rows"): Tab => ({ id: "t", projectId: "p", type: "terminal", name: "t", layout, panes: Array.from({ length: n }, (_, i) => pane(String(i + 1))) });

describe("which layouts fit a tab", () => {
  it("names the menu choices in Title Case, in menu order", () => {
    expect(LAYOUT_CHOICES.map((c) => c.label)).toEqual(["Single", "Side by Side", "Stacked", "Grid", "Main and Side"]);
    expect(layoutLabel("main")).toBe("Main and Side");
  });
  it("disables what does not fit the pane count, with the reason", () => {
    expect(layoutReason("single", 1)).toBeUndefined();
    expect(layoutReason("cols", 1)).toBe("Needs 2 or more panes");
    expect(layoutReason("rows", 2)).toBeUndefined();
    expect(layoutReason("grid", 2)).toBe("Needs 3 or more panes");
    expect(layoutReason("main", 2)).toBe("Needs 3 or more panes");
    expect(fitsLayout("grid", 3)).toBe(true); expect(fitsLayout("main", 4)).toBe(true);
  });
  it("defaults to Side by Side for two panes and Grid from three, and shows a stored layout only while it fits", () => {
    expect([1, 2, 3, 4].map(defaultLayout)).toEqual(["rows", "cols", "grid", "grid"]);
    expect(fitLayout("grid", 2)).toBe("cols");
    expect(fitLayout("main", 3)).toBe("main");
    expect(fitLayout("rows", 4)).toBe("rows");
    expect(fitLayout("grid", 1)).toBe("grid");
    expect(fitLayout("diagonal" as Tab["layout"], 3)).toBe("grid");
    expect(isPaneLayout("cols")).toBe(true); expect(isPaneLayout("single")).toBe(false);
  });
  it("marks Single with one pane or while maximized, else the layout shown", () => {
    expect(currentChoice("cols", 1, false)).toBe("single");
    expect(currentChoice("cols", 2, true)).toBe("single");
    expect(currentChoice("grid", 2, false)).toBe("cols");
    expect(currentChoice("main", 3, false)).toBe("main");
  });
  it("cycles through the layouts that fit for the split shortcut", () => {
    expect(nextLayout("cols", 2)).toBe("rows");
    expect(nextLayout("rows", 2)).toBe("cols");
    expect(["cols", "rows", "grid", "main"].map((l) => nextLayout(l as Tab["layout"], 3))).toEqual(["rows", "grid", "main", "cols"]);
    expect(nextLayout("rows", 1)).toBe("rows");
  });
});

describe("layout after a split or a move", () => {
  it("follows the direction from one pane, grows a matching row or column, keeps Grid and Main and Side, and turns a cross split into Grid", () => {
    expect(layoutAfterAdd("rows", "right", 1)).toBe("cols");
    expect(layoutAfterAdd("cols", "down", 1)).toBe("rows");
    expect(layoutAfterAdd("cols", "right", 2)).toBe("cols");
    expect(layoutAfterAdd("rows", "down", 3)).toBe("rows");
    expect(layoutAfterAdd("cols", "down", 2)).toBe("grid");
    expect(layoutAfterAdd("rows", "right", 2)).toBe("grid");
    expect(layoutAfterAdd("main", "down", 3)).toBe("main");
    expect(layoutAfterAdd("grid", "right", 3)).toBe("grid");
  });
  it("applies it in splitWith and mergeInto", () => {
    expect(splitWith(tab(2, "cols"), pane("n"), "right").layout).toBe("cols");
    expect(splitWith(tab(2, "cols"), pane("n"), "down").layout).toBe("grid");
    expect(mergeInto(tab(1), tab(2), "right").layout).toBe("cols");
    expect(mergeInto(tab(2, "rows"), tab(1), "right").layout).toBe("grid");
  });
});

describe("layout tree", () => {
  const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
  it("renders one pane alone and rows or columns as one group", () => {
    expect(layoutTree("grid", ["p1"])).toBe("p1");
    expect(layoutTree("rows", [])).toBeUndefined();
    expect(layoutTree("cols", ids(3))).toEqual({ dir: "h", kids: ["p1", "p2", "p3"] });
    expect(layoutTree("rows", ids(2))).toEqual({ dir: "v", kids: ["p1", "p2"] });
  });
  it("draws Grid as two rows of two, with a third pane filling the bottom row", () => {
    expect(layoutTree("grid", ids(4))).toEqual({ dir: "v", kids: [{ dir: "h", kids: ["p1", "p2"] }, { dir: "h", kids: ["p3", "p4"] }] });
    expect(layoutTree("grid", ids(3))).toEqual({ dir: "v", kids: [{ dir: "h", kids: ["p1", "p2"] }, "p3"] });
  });
  it("draws Main and Side as the first pane left and the rest stacked right", () => {
    expect(layoutTree("main", ids(3))).toEqual({ dir: "h", kids: ["p1", { dir: "v", kids: ["p2", "p3"] }] });
    expect(layoutTree("main", ids(4))).toEqual({ dir: "h", kids: ["p1", { dir: "v", kids: ["p2", "p3", "p4"] }] });
  });
  it("falls back to the default when the stored layout no longer fits", () => {
    expect(layoutTree("main", ids(2))).toEqual({ dir: "h", kids: ["p1", "p2"] });
  });
});

describe("panel sizes", () => {
  it("starts equal, with the main pane of Main and Side at 60%", () => {
    expect(equalSizes(4)).toEqual([25, 25, 25, 25]);
    expect(initialSizes("main", true, 2)).toEqual([60, 40]);
    expect(initialSizes("main", false, 3)).toEqual(equalSizes(3));
    expect(initialSizes("grid", true, 2)).toEqual([50, 50]);
  });
  it("keeps saved sizes only when they still describe the group", () => {
    expect(readSizes([30, 70], 2)).toEqual([30, 70]);
    expect(readSizes([33.3, 33.3, 33.4], 3)).toEqual([33.3, 33.3, 33.4]);
    expect(readSizes([30, 70], 3)).toBeUndefined();
    expect(readSizes([2, 98], 2)).toBeUndefined();
    expect(readSizes([40, 40], 2)).toBeUndefined();
    expect(readSizes("50,50", 2)).toBeUndefined();
  });
  it("drops malformed saved split sizes and keeps the valid ones", () => {
    const l = readLayout(JSON.stringify({ splits: { "t:grid:g0": [50, 50], bad: [1, 2], worse: "x" } }));
    expect(l.splits).toEqual({ "t:grid:g0": [50, 50] });
  });
  it("reads a saved config with an unknown layout as Stacked", () => {
    const c = { id: "c", projectId: "p", name: "x", type: "terminal", shell: "bash", cwd: "/", layout: "diagonal", panes: [{ kind: "shell", cwd: "/", title: "a" }] };
    expect(readConfigs(JSON.stringify([c]))[0]!.layout).toBe("rows");
  });
});

/* ---------- The layout menu and the pane controls in the desktop work area ---------- */
let tau: ReturnType<typeof useTau>;
function Probe() { tau = useTau(); return null; }
const app = (pid = "local-tauminus") => { const r = render(<TauProvider><Probe /><Desktop /></TauProvider>); act(() => tau.openProject(pid)); return r; };
const current = () => tau.tab!;
const layoutBtn = () => screen.getByRole("button", { name: "Pane layout" });
const openLayout = () => { fireEvent.click(layoutBtn()); return screen.getByRole("menu", { name: "Pane layout" }); };
const choice = (m: HTMLElement, label: string) => within(m).getAllByRole("menuitemradio").find((el) => el.querySelector(":scope > span:not(.td-layout-prev)")?.textContent === label)!;
const action = (m: HTMLElement, label: string) => within(m).getAllByRole("menuitem").find((el) => el.querySelector("span")?.textContent === label)!;

describe("layout menu", () => {
  it("opens from the layout button with the layouts, then Split Right, Split Down and Equalize Sizes", () => {
    app();
    expect(layoutBtn()).toHaveAttribute("aria-haspopup", "menu");
    const m = openLayout();
    expect(layoutBtn()).toHaveAttribute("aria-expanded", "true");
    expect(within(m).getAllByRole("menuitemradio").map((el) => el.textContent?.replace(/Needs.*$/, ""))).toEqual(["Single", "Side by Side", "Stacked", "Grid", "Main and Side"]);
    expect(within(m).getAllByRole("menuitem").map((el) => el.textContent)).toEqual(["Split Right", "Split Down", "Equalize Sizes"]);
    expect(within(m).getByRole("separator")).toBeInTheDocument();
    // Two panes side by side: Side by Side is checked and focused; Grid and Main and Side need a third pane.
    expect(choice(m, "Side by Side")).toHaveAttribute("aria-checked", "true");
    expect(document.activeElement).toBe(choice(m, "Side by Side"));
    expect(choice(m, "Grid")).toBeDisabled();
    expect(choice(m, "Grid")).toHaveAttribute("data-reason", "Needs 3 or more panes");
    expect(choice(m, "Main and Side")).toHaveTextContent("Needs 3 or more panes");
  });
  it("moves with the arrow keys, skips disabled items and closes on Escape, returning focus to the button", () => {
    app();
    const m = openLayout();
    fireEvent.keyDown(m, { key: "ArrowDown" });
    expect(document.activeElement).toBe(choice(m, "Stacked"));
    fireEvent.keyDown(m, { key: "ArrowDown" });
    expect(document.activeElement).toBe(action(m, "Split Right"));
    fireEvent.keyDown(m, { key: "Home" });
    expect(document.activeElement).toBe(choice(m, "Single"));
    fireEvent.keyDown(m, { key: "ArrowUp" });
    expect(document.activeElement).toBe(action(m, "Equalize Sizes"));
    fireEvent.keyDown(m, { key: "Escape" });
    expect(screen.queryByRole("menu", { name: "Pane layout" })).toBeNull();
    expect(document.activeElement).toBe(layoutBtn());
  });
  it("changes the tab's layout, and Single maximizes the focused pane with the others kept", () => {
    app();
    fireEvent.click(choice(openLayout(), "Stacked"));
    expect(current().layout).toBe("rows");
    expect(screen.queryByRole("menu", { name: "Pane layout" })).toBeNull();
    expect(screen.getAllByRole("separator", { name: "Resize panes top and bottom" })).toHaveLength(1);
    fireEvent.click(choice(openLayout(), "Single"));
    expect(tau.maximized).toBe(current().id);
    expect(current().panes).toHaveLength(2);
    expect(choice(openLayout(), "Single")).toHaveAttribute("aria-checked", "true");
    fireEvent.click(choice(screen.getByRole("menu", { name: "Pane layout" }), "Side by Side"));
    expect(tau.maximized).toBeNull(); expect(current().layout).toBe("cols");
  });
  it("splits from the menu, then offers Grid and Main and Side for three panes and renders them", () => {
    app();
    fireEvent.click(action(openLayout(), "Split Right"));
    expect(current().panes).toHaveLength(3); expect(current().layout).toBe("cols");
    let m = openLayout();
    expect(choice(m, "Grid")).toBeEnabled();
    fireEvent.click(choice(m, "Grid"));
    expect(current().layout).toBe("grid");
    // Grid of three: a stacked outer group, two panes side by side on top, the third filling the bottom row.
    const root = document.querySelector(".td-split-root > .td-split-group")!;
    expect(root.querySelectorAll(".td-split-group")).toHaveLength(1);
    expect(root.querySelectorAll(".td-pane")).toHaveLength(3);
    expect(root.querySelector(":scope > .td-sep")).toHaveAccessibleName("Resize panes top and bottom");
    m = openLayout();
    fireEvent.click(choice(m, "Main and Side"));
    expect(current().layout).toBe("main");
    // Main and Side: the main pane left of a stacked group of two.
    const main = document.querySelector(".td-split-root > .td-split-group")!;
    expect(main.querySelector(":scope > .td-sep")).toHaveAccessibleName("Resize panes side by side");
    expect(main.querySelector(":scope .td-split-group > .td-sep")).toHaveAccessibleName("Resize panes top and bottom");
  });
  it("Equalize Sizes clears this tab's saved sizes and is disabled with one pane", () => {
    app();
    const id = current().id;
    act(() => tau.setPaneRatio(id, 30));
    act(() => tau.setSplitSizes(`${id}:grid:g0`, [40, 60]));
    fireEvent.click(action(openLayout(), "Equalize Sizes"));
    expect(tau.layout.panes[id]).toBeUndefined();
    expect(tau.layout.splits?.[`${id}:grid:g0`]).toBeUndefined();
    expect(tau.paneRev[id]).toBe(1);
    act(() => tau.selectTab(tau.projectTabs.find((x) => x.name === "OpenCode")!.id));
    const m = openLayout();
    expect(action(m, "Equalize Sizes")).toHaveAttribute("data-reason", "Only one pane in this tab");
    expect(choice(m, "Single")).toHaveAttribute("aria-checked", "true");
    expect(choice(m, "Side by Side")).toHaveAttribute("data-reason", "Needs 2 or more panes");
  });
  it("is disabled on tabs without panes", () => {
    app();
    act(() => tau.selectTab(tau.projectTabs.find((x) => x.name === "Web preview")!.id));
    expect(layoutBtn()).toBeDisabled();
  });
});

describe("pane controls", () => {
  it("each pane of a split tab has Maximize pane and Close pane; Close pane closes that pane only", () => {
    app();
    const [a, b] = current().panes;
    const panes = document.querySelectorAll(".td-pane");
    expect(panes).toHaveLength(2);
    expect(within(panes[1] as HTMLElement).getByRole("button", { name: "Maximize pane" })).toBeInTheDocument();
    fireEvent.click(within(panes[1] as HTMLElement).getByRole("button", { name: "Close pane" }));
    expect(current().panes.map((p) => p.id)).toEqual([a!.id]);
    expect(current().panes.some((p) => p.id === b!.id)).toBe(false);
    expect(screen.queryByRole("button", { name: "Close pane" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Maximize pane" })).toBeNull();
  });
  it("are absent on single-pane tabs", () => {
    app();
    act(() => tau.selectTab(tau.projectTabs.find((x) => x.name === "OpenCode")!.id));
    expect(document.querySelectorAll(".td-pane")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Close pane" })).toBeNull();
  });
  it("Maximize pane maximizes that pane and turns into Restore panes; the other pane stays mounted but inert", () => {
    app();
    const panes = document.querySelectorAll<HTMLElement>(".td-pane");
    fireEvent.click(within(panes[1]!).getByRole("button", { name: "Maximize pane" }));
    expect(tau.maximized).toBe(current().id); expect(tau.focusedPaneId).toBe(current().panes[1]!.id);
    expect(panes[1]).toHaveClass("is-max");
    expect(panes[0]).toHaveAttribute("inert");
    expect(document.querySelector(".td-split-root")).toHaveClass("max");
    fireEvent.click(within(panes[1]!).getByRole("button", { name: "Restore panes" }));
    expect(tau.maximized).toBeNull();
  });
  it("closing a pane from a Grid of three leaves two panes side by side", () => {
    app();
    fireEvent.click(action(openLayout(), "Split Down"));
    expect(current().layout).toBe("grid");
    const third = document.querySelectorAll<HTMLElement>(".td-pane")[2]!;
    fireEvent.click(within(third).getByRole("button", { name: "Close pane" }));
    expect(current().panes).toHaveLength(2); expect(current().layout).toBe("cols");
  });
});
