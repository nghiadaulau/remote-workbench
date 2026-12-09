import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TauProvider, useTau } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import type { Tab } from "@/tau/data";
import { dedupeTabNames } from "@/tau/projects-logic";
import { bulkMessage, docPath, docSuffixes, hostFilePath, planOpen, selectAfterClose, splitReason } from "@/tau/tabs-logic";

(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView = function () {};
(globalThis as unknown as { DOMRect: unknown }).DOMRect = class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} get left() { return this.x; } get top() { return this.y; } get right() { return this.x + this.width; } get bottom() { return this.y + this.height; } static fromRect(r: { x?: number; y?: number; width?: number; height?: number } = {}) { return new (globalThis as never as { DOMRect: new (...a: number[]) => unknown }).DOMRect(r.x ?? 0, r.y ?? 0, r.width ?? 0, r.height ?? 0); } };
HTMLCanvasElement.prototype.getContext = (() => null) as never;
beforeEach(() => localStorage.clear());

const doc = (id: string, type: "file" | "diff", path: string, extra: Partial<Tab> = {}): Tab =>
  ({ id, projectId: "p", type, name: path.split("/").pop()!, panes: [], layout: "rows", ...(type === "file" ? { filePath: path } : { diffFile: path }), ...extra });
const term = (id: string): Tab => ({ id, projectId: "p", type: "terminal", name: id, panes: [], layout: "rows" });

describe("open or focus", () => {
  const strip = [term("t"), doc("f1", "file", "src/a.ts"), doc("d1", "diff", "src/a.ts"), doc("f2", "file", "README.md", { transient: true })];
  it("focuses the tab that already shows the path, one per path per kind", () => {
    expect(planOpen(strip, "file", "src/a.ts", "preview")).toEqual({ kind: "focus", id: "f1", keep: false });
    expect(planOpen(strip, "diff", "src/a.ts", "keep")).toEqual({ kind: "focus", id: "d1", keep: false });
    expect(planOpen(strip, "diff", "README.md", "keep")).toEqual({ kind: "add", transient: false });
  });
  it("a single click reuses the preview tab; a kept open adds a normal tab", () => {
    expect(planOpen(strip, "file", "src/b.ts", "preview")).toEqual({ kind: "replace", id: "f2" });
    expect(planOpen(strip, "file", "src/b.ts", "keep")).toEqual({ kind: "add", transient: false });
    expect(planOpen([term("t")], "file", "src/b.ts", "preview")).toEqual({ kind: "add", transient: true });
  });
  it("a kept open of the preview tab's own path makes it permanent", () => {
    expect(planOpen(strip, "file", "README.md", "keep")).toEqual({ kind: "focus", id: "f2", keep: true });
    expect(planOpen(strip, "file", "README.md", "preview")).toEqual({ kind: "focus", id: "f2", keep: false });
  });
  it("diff tabs are never previews", () => {
    expect(planOpen([term("t")], "diff", "src/a.ts", "preview")).toEqual({ kind: "add", transient: false });
  });
  it("reads the path of file and diff tabs only", () => {
    expect(docPath(strip[1]!)).toBe("src/a.ts");
    expect(docPath(strip[2]!)).toBe("src/a.ts");
    expect(docPath(term("t"))).toBeUndefined();
    expect(splitReason(strip[1]!)).toBe("File tabs do not split");
  });
});

describe("duplicate file names", () => {
  it("adds the fewest trailing folders that tell the paths apart", () => {
    const tabs = [doc("a", "file", "src/auth/session.ts"), doc("b", "file", "tests/auth/session.ts"), doc("c", "file", "src/index.ts")];
    expect(docSuffixes(tabs)).toEqual({ a: "src/auth", b: "tests/auth" });
    expect(docSuffixes([doc("a", "file", "src/session.ts"), doc("b", "file", "tests/session.ts")])).toEqual({ a: "src", b: "tests" });
  });
  it("a root file gets an empty suffix; the file and diff tab of one path need none", () => {
    expect(docSuffixes([doc("a", "file", "README.md"), doc("b", "file", "docs/README.md")])).toEqual({ a: "", b: "docs" });
    expect(docSuffixes([doc("a", "file", "src/a.ts"), doc("b", "diff", "src/a.ts")])).toEqual({});
    expect(docSuffixes([doc("a", "file", "src/a.ts"), doc("b", "diff", "lib/a.ts")])).toEqual({ a: "src", b: "lib" });
  });
  it("file tabs keep the file name instead of (2)", () => {
    const out = dedupeTabNames([doc("a", "file", "x/a.ts"), doc("b", "file", "y/a.ts"), { ...term("pwsh") }, { ...term("pwsh") }]);
    expect(out.map((t) => t.name)).toEqual(["a.ts", "a.ts", "pwsh", "pwsh (2)"]);
  });
});

describe("selection after a close", () => {
  const strip = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("keeps the current tab, else selects the left neighbour, else the right one", () => {
    expect(selectAfterClose(strip, "b", "c")).toBe("c");
    expect(selectAfterClose(strip, "b", "b")).toBe("a");
    expect(selectAfterClose(strip, "a", "a")).toBe("b");
    expect(selectAfterClose([{ id: "a" }], "a", "a")).toBe("");
  });
});

describe("paths and bulk toasts", () => {
  it("joins the project path the way the host writes paths", () => {
    expect(hostFilePath("C:\\work\\tauminus", "src/App.tsx", true)).toBe("C:\\work\\tauminus\\src\\App.tsx");
    expect(hostFilePath("/srv/app/", "src/a.ts", false)).toBe("/srv/app/src/a.ts");
    expect(hostFilePath("/srv/app", "", false)).toBe("/srv/app");
  });
  it("says how many unsaved files stay open, with correct plurals", () => {
    expect(bulkMessage([term("a")], 1)).toBe("Closed 1 tab. The session keeps running on the host. 1 file with unsaved changes stays open.");
    expect(bulkMessage([], 2)).toBe("Closed no tabs. 2 files with unsaved changes stay open.");
  });
});

/* ---------- In the desktop app ---------- */
let tau: ReturnType<typeof useTau>;
function Probe() { tau = useTau(); return null; }
const app = (pid = "local-tauminus") => { const r = render(<TauProvider><Probe /><Desktop /></TauProvider>); act(() => tau.openProject(pid)); return r; };
/** Edits stay unsaved until Save, as on a production host. */
const manualSave = () => act(() => tau.setPref("files.autoSave", "off"));
const stripNames = () => [...document.querySelectorAll(".td-tab-scroll [role=tab] .td-trunc")].map((e) => e.textContent);
const stripTab = (name: string) => screen.getAllByRole("tab").find((el) => el.closest(".td-tab-scroll") && el.querySelector(".td-trunc")?.textContent === name)!;
const row = (path: string) => document.querySelector<HTMLElement>(`.td-ft [data-path="${path}"]`)!;
const fileTabs = () => tau.tabs["local-tauminus"]!.filter((t) => t.type === "file");

describe("file tabs", () => {
  it("a tree click opens a preview tab in italics; the next click reuses it; double click keeps it", () => {
    app();
    const before = tau.tabs["local-tauminus"]!.length;
    fireEvent.click(row("README.md"));
    expect(tau.tab!.type).toBe("file");
    expect(stripNames()).toContain("README.md");
    expect(stripTab("README.md").querySelector(".td-trunc")).toHaveClass("td-tab-transient");
    expect(screen.getByRole("region", { name: "Editor: README.md" })).toBeInTheDocument();
    const id = tau.tab!.id;
    fireEvent.click(row("package.json"));
    expect(tau.tab!.id).toBe(id);
    expect(tau.tabs["local-tauminus"]!.length).toBe(before + 1);
    expect(stripNames()).not.toContain("README.md");
    fireEvent.doubleClick(stripTab("package.json"));
    expect(stripTab("package.json").querySelector(".td-trunc")).not.toHaveClass("td-tab-transient");
    fireEvent.click(row("README.md"));
    expect(fileTabs().map((t) => t.name)).toEqual(["package.json", "README.md"]);
  });
  it("with Open files with set to Double click, a single click only selects", () => {
    app();
    act(() => tau.setPref("files.open", "double"));
    fireEvent.click(row("README.md"));
    expect(fileTabs()).toHaveLength(0);
    expect(row("README.md")).toHaveClass("selected");
    fireEvent.doubleClick(row("README.md"));
    expect(fileTabs().map((t) => [t.name, !!t.transient])).toEqual([["README.md", false]]);
  });
  it("reopening a file focuses its tab instead of adding one", () => {
    app();
    act(() => { tau.openFile("README.md", { keep: true }); });
    const id = tau.tab!.id; const n = tau.tabs["local-tauminus"]!.length;
    act(() => tau.selectTab(tau.projectTabs[0]!.id));
    fireEvent.keyDown(row("README.md"), { key: "Enter" });
    expect(tau.tab!.id).toBe(id);
    expect(tau.tabs["local-tauminus"]!.length).toBe(n);
  });
  it("has no Back or Close in the editor header, and Escape leaves it open", () => {
    app();
    act(() => { tau.openFile("README.md", { keep: true }); });
    const ed = screen.getByRole("region", { name: "Editor: README.md" });
    expect(within(ed).queryByRole("button", { name: "Back to terminal" })).toBeNull();
    expect(within(ed).queryByRole("button", { name: "Close" })).toBeNull();
    expect(within(ed).getByRole("button", { name: "Reveal in tree" })).toBeInTheDocument();
    fireEvent.keyDown(within(ed).getByRole("textbox"), { key: "Escape" });
    expect(tau.tab!.type).toBe("file");
  });
  it("editing keeps a preview tab and shows an unsaved dot that closes after asking", () => {
    app(); manualSave();
    fireEvent.click(row("README.md"));
    fireEvent.change(screen.getByRole("textbox", { name: "Edit README.md" }), { target: { value: "# Changed\n" } });
    expect(tau.tab!.transient).toBeUndefined();
    const wrap = stripTab("README.md").closest(".td-tab-wrap")!;
    expect(wrap).toHaveClass("dirty");
    const close = within(wrap as HTMLElement).getByRole("button", { name: "Close README.md, unsaved changes" });
    expect(close.querySelector(".td-unsaved")).not.toBeNull();
    fireEvent.click(close);
    const dlg = screen.getByRole("dialog", { name: "Unsaved changes in README.md" });
    fireEvent.click(within(dlg).getByRole("button", { name: "Cancel" }));
    expect(stripNames()).toContain("README.md");
    fireEvent.click(close);
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Don't save" }));
    expect(stripNames()).not.toContain("README.md");
    act(() => { tau.openFile("README.md", { keep: true }); });
    expect(tau.tabDirty(tau.tab!)).toBe(false);
  });
  it("Save in the close prompt writes the file and closes the tab", () => {
    app(); manualSave();
    act(() => { tau.openFile("package.json", { keep: true }); });
    fireEvent.change(screen.getByRole("textbox", { name: "Edit package.json" }), { target: { value: "{}\n" } });
    act(() => tau.requestClose(tau.tab!.id));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Save" }));
    expect(fileTabs()).toHaveLength(0);
    expect(tau.savedText["local-tauminus:package.json"]).toBe("{}\n");
  });
  it("closing a file tab selects the tab on its left; bulk closes keep unsaved files", () => {
    app(); manualSave();
    act(() => { tau.openFile("README.md", { keep: true }); });
    act(() => { tau.openFile("package.json", { keep: true }); });
    act(() => tau.requestClose(tau.tab!.id));
    expect(tau.tab!.name).toBe("README.md");
    fireEvent.change(screen.getByRole("textbox", { name: "Edit README.md" }), { target: { value: "x" } });
    act(() => tau.closeTabs(tau.tab!.id, "all"));
    expect(stripNames()).toEqual(["README.md"]);
    expect(tau.toastMsg).toBe("Closed 3 tabs. Sessions keep running on the host. 1 file with unsaved changes stays open.");
  });
  it("with auto save on, closing saves pending edits instead of asking", () => {
    app();
    act(() => { tau.openFile("README.md", { keep: true }); });
    fireEvent.change(screen.getByRole("textbox", { name: "Edit README.md" }), { target: { value: "# Auto\n" } });
    act(() => tau.requestClose(tau.tab!.id));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fileTabs()).toHaveLength(0);
    expect(tau.savedText["local-tauminus:README.md"]).toBe("# Auto\n");
  });
  it("switching tabs before the pause still auto saves the file", () => {
    app();
    act(() => { tau.openFile("README.md", { keep: true }); });
    fireEvent.change(screen.getByRole("textbox", { name: "Edit README.md" }), { target: { value: "# Away\n" } });
    act(() => tau.selectTab(tau.projectTabs[0]!.id));
    expect(tau.savedText["local-tauminus:README.md"]).toBe("# Away\n");
    expect(tau.tabDirty(fileTabs()[0]!)).toBe(false);
  });
  it("opens one diff tab per file and focuses it again", () => {
    app();
    act(() => { tau.openDiff("src-tauri/src/pty.rs"); });
    const id = tau.tab!.id;
    expect(tau.tab!.type).toBe("diff");
    act(() => { tau.openFile("src-tauri/src/pty.rs", { keep: true }); });
    expect(tau.tab!.type).toBe("file");
    act(() => { tau.openDiff("src-tauri/src/pty.rs"); });
    expect(tau.tab!.id).toBe(id);
    expect(tau.tabs["local-tauminus"]!.filter((t) => t.type === "diff")).toHaveLength(1);
  });
  it("shows the full path as the tooltip and a folder suffix for duplicate names", () => {
    app();
    act(() => { tau.openFile("src/features/inspector/files.tsx", { keep: true }); });
    act(() => { tau.openFile("src/legacy/files.tsx", { keep: true }); });
    const tabs = screen.getAllByRole("tab").filter((el) => el.querySelector(".td-trunc")?.textContent === "files.tsx");
    expect(tabs.map((el) => el.querySelector(".td-tab-suffix")?.textContent)).toEqual(["inspector", "legacy"]);
    expect(tabs[0]).toHaveAttribute("data-tip", "C:\\work\\tauminus\\src\\features\\inspector\\files.tsx");
  });
  it("tints rows of files open in tabs and marks the selected tab's file", () => {
    app();
    act(() => { tau.openFile("README.md", { keep: true }); });
    act(() => { tau.openFile("package.json", { keep: true }); });
    expect(row("package.json")).toHaveClass("is-open");
    expect(row("README.md")).toHaveClass("is-tabbed");
    expect(row("README.md")).not.toHaveClass("is-open");
    act(() => tau.selectTab(tau.projectTabs[0]!.id));
    expect(row("package.json")).toHaveClass("is-tabbed");
    expect(screen.getByRole("button", { name: "Locate opened file" })).toBeDisabled();
  });
  it("tab menu: Rename is disabled with a reason; Copy offers path variants; Pin keeps a preview", () => {
    app();
    fireEvent.click(row("README.md"));
    fireEvent.contextMenu(stripTab("README.md"));
    const m = screen.getByRole("menu", { name: "README.md actions" });
    const item = (label: string) => within(m).getAllByRole("menuitem").find((el) => el.querySelector("span")?.textContent === label)!;
    expect(item("Rename Tab…")).toHaveAttribute("data-reason", "File tabs show the file name");
    expect(item("Split Right")).toHaveAttribute("data-reason", "File tabs do not split");
    expect(item("Close Other Tabs")).not.toBeDisabled();
    fireEvent.click(item("Copy Path/Reference…"));
    const labels = within(screen.getByRole("menu")).getAllByRole("menuitem").map((el) => el.querySelector("span")?.textContent);
    expect(labels).toEqual(["Back", "Copy path", "Copy relative path", "Copy host and path", "Copy file name"]);
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    fireEvent.contextMenu(stripTab("README.md"));
    fireEvent.click(within(screen.getByRole("menu")).getAllByRole("menuitem").find((el) => el.querySelector("span")?.textContent === "Pin Tab")!);
    expect(tau.tab!.pinned).toBe(true);
    expect(tau.tab!.transient).toBeUndefined();
  });
  it("file tabs belong to their project", () => {
    app();
    act(() => { tau.openFile("README.md", { keep: true }); });
    act(() => tau.openProject("local-synapse"));
    expect(tau.projectTabs.some((t) => t.type === "file")).toBe(false);
    act(() => tau.openProject("local-tauminus"));
    expect(tau.tab!.type).toBe("file");
  });
});
