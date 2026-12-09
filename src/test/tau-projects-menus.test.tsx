import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau } from "@/tau/store";
import { HOME_PROJECT, hosts as HOSTS, projects as PROJECTS } from "@/tau/data";
import { checkProjectPath, projectNameFrom } from "@/tau/projects-logic";
import { Overlays, Sidebar } from "@/tau/parts";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
beforeEach(() => localStorage.clear());
const host = (id: string) => HOSTS.find((h) => h.id === id)!;

describe("project paths", () => {
  it("names a project after its folder on both kinds of host", () => {
    expect(projectNameFrom("/srv/app/")).toBe("app");
    expect(projectNameFrom("C:\\work\\api")).toBe("api");
    expect(projectNameFrom("~")).toBe("~");
  });
  it("needs a full path, one project per folder, and a host that answers", () => {
    expect(checkProjectPath(host("dev-box"), "", PROJECTS)).toMatchObject({ ok: false, reason: "Enter a folder path" });
    expect(checkProjectPath(host("dev-box"), "srv/app", PROJECTS).ok).toBe(false);
    expect(checkProjectPath(host("local"), "C:\\work\\new", PROJECTS).ok).toBe(true);
    expect(checkProjectPath(host("dev-box"), "/srv/new-app", PROJECTS).ok).toBe(true);
    const taken = PROJECTS.find((p) => p.hostId === "dev-box")!;
    expect(checkProjectPath(host("dev-box"), `${taken.path}/`, PROJECTS)).toMatchObject({ ok: false, existing: taken.id });
    expect(checkProjectPath(host("dev-box"), taken.path, PROJECTS, taken.id).ok).toBe(true);
    expect(checkProjectPath(host("staging"), "/srv/api2", PROJECTS)).toMatchObject({ ok: false, reason: "Cannot check the folder: staging is offline" });
  });
});

describe("project actions in the store", () => {
  it("adds, renames, moves and removes a project without touching tabs elsewhere", () => {
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    let id = "";
    act(() => { id = result.current.addProject("dev-box", "/srv/new-app", "new-app"); });
    expect(result.current.projects.find((p) => p.id === id)).toMatchObject({ hostId: "dev-box", path: "/srv/new-app", source: "manual" });
    expect(result.current.project.id).toBe(id);
    act(() => result.current.updateProject(id, { name: "New app" }));
    act(() => result.current.updateProject(id, { path: "/srv/new" }));
    expect(result.current.projects.find((p) => p.id === id)).toMatchObject({ name: "New app", path: "/srv/new" });
    act(() => result.current.removeProject(id));
    expect(result.current.projects.some((p) => p.id === id)).toBe(false);
    expect(result.current.project.id).toBe(HOME_PROJECT);
  });
  it("keeps This computer first, moves projects only within their host, and puts a new host right after This computer", () => {
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    act(() => result.current.moveHost("staging", "local"));
    expect(result.current.hosts[0]!.kind).toBe("local");
    act(() => result.current.moveHost("staging", "local", true));
    expect(result.current.hosts[1]!.id).toBe("staging");
    const dev = result.current.projects.filter((p) => p.hostId === "dev-box").map((p) => p.id);
    const other = result.current.projects.find((p) => p.hostId === "gpu-lab")!.id;
    act(() => result.current.moveProject(dev[1]!, other));
    expect(result.current.projects.filter((p) => p.hostId === "dev-box").map((p) => p.id)).toEqual(dev);
    act(() => result.current.moveProject(dev[1]!, dev[0]!));
    expect(result.current.projects.filter((p) => p.hostId === "dev-box").map((p) => p.id)).toEqual([dev[1], dev[0], ...dev.slice(2)]);
    act(() => { result.current.addHost({ name: "new-box", user: "u", addr: "10.0.0.9", runtime: "ssh", shell: "bash" }); });
    expect(result.current.hosts[1]!.name).toBe("new-box");
    expect(result.current.hosts[1]!.group).toBeUndefined();
  });
  it("never removes Home", () => {
    const { result } = renderHook(() => useTau(), { wrapper: wrap });
    act(() => result.current.removeProject(HOME_PROJECT));
    expect(result.current.projects.some((p) => p.id === HOME_PROJECT)).toBe(true);
  });
});

describe("sidebar menus", () => {
  const app = () => render(<TauProvider><div className="tm"><Sidebar /><Overlays /></div></TauProvider>);
  it("lists hosts flat with This computer first and no group headings", () => {
    const { container } = app();
    const rows = [...container.querySelectorAll(".td-host-name")].map((e) => e.textContent);
    expect(rows[0]).toBe("This computer");
    expect(rows.length).toBe(HOSTS.length);
    expect(container.querySelector(".td-tree-section-label")).toBeNull();
  });
  it("Alt+Down moves a host down; This computer cannot move", () => {
    const { container } = app();
    const names = () => [...container.querySelectorAll(".td-host-name")].map((e) => e.textContent);
    const before = names();
    fireEvent.keyDown(screen.getByRole("button", { name: /projects on dev-box/ }), { key: "ArrowDown", altKey: true });
    expect(names().slice(1, 3)).toEqual([before[2], "dev-box"]);
    fireEvent.keyDown(screen.getByRole("button", { name: /projects on This computer/ }), { key: "ArrowDown", altKey: true });
    expect(names()[0]).toBe("This computer");
  });
  it("right-click on a host opens its actions; This computer has no Delete", () => {
    app();
    fireEvent.contextMenu(screen.getByRole("button", { name: /projects on dev-box/ }));
    const m = screen.getByRole("menu", { name: "dev-box actions" });
    for (const l of ["Add project…", "New terminal", "Disconnect", "Rescan sessions", "Copy address", "Host settings", "Delete host…"]) expect(within(m).getByRole("menuitem", { name: new RegExp(`^${l.replace("…", "…")}`) })).toBeTruthy();
    fireEvent.keyDown(m, { key: "Escape" });
    fireEvent.contextMenu(screen.getByRole("button", { name: /projects on This computer/ }));
    const lm = screen.getByRole("menu", { name: "This computer actions" });
    expect(within(lm).queryByRole("menuitem", { name: /Delete host/ })).toBeNull();
  });
  it("right-click on a project offers rename, change path and remove; Home cannot be removed", () => {
    app();
    fireEvent.contextMenu(screen.getByRole("button", { name: "Home" }).closest(".td-project-row")!);
    const m = screen.getByRole("menu", { name: "Home actions" });
    expect(within(m).getByRole("menuitem", { name: /Rename/ })).toBeTruthy();
    expect((within(m).getByRole("menuitem", { name: /Remove from workspace/ }) as HTMLButtonElement).disabled).toBe(true);
  });
  it("Shift+F10 opens the same project menu from the keyboard", () => {
    app();
    fireEvent.keyDown(screen.getByRole("button", { name: "tauminus" }), { key: "F10", shiftKey: true });
    expect(screen.getByRole("menu", { name: "tauminus actions" })).toBeTruthy();
  });
  it("adds a project from the + on This computer", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Add project on This computer" }));
    const dlg = screen.getByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Folder"), { target: { value: "C:\\work\\scratch" } });
    expect(within(dlg).getByText(/Folder found on This computer/)).toBeTruthy();
    fireEvent.click(within(dlg).getByRole("button", { name: "Add project" }));
    expect(screen.getByRole("button", { name: "scratch" })).toBeTruthy();
  });
});

import { absPath, crumbs, listFolders, parentPath } from "@/tau/projects-logic";
describe("folder browser logic", () => {
  const dev = host("dev-box"), local = host("local");
  it("normalises paths per host", () => {
    expect(absPath(dev, "~/projects/")).toBe("/home/vinh/projects");
    expect(absPath(local, "~/work")).toBe("C:\\Users\\vinh\\work");
    expect(absPath(local, "C:\\")).toBe("C:\\");
    expect(parentPath(dev, "/srv")).toBe("/");
    expect(parentPath(dev, "/")).toBeNull();
    expect(parentPath(local, "C:\\Users")).toBe("C:\\");
    expect(parentPath(local, "C:\\")).toBeNull();
  });
  it("builds breadcrumbs from the root", () => {
    expect(crumbs(dev, "/home/vinh").map((c) => c.name)).toEqual(["/", "home", "vinh"]);
    expect(crumbs(local, "C:\\Users\\vinh").map((c) => c.path)).toEqual(["C:\\", "C:\\Users", "C:\\Users\\vinh"]);
  });
  it("lists sub-folders by name, marks folders that are projects and folders without access", () => {
    const root = listFolders(dev, "/", PROJECTS).map((r) => r.name);
    expect(root).toEqual([...root].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" })));
    expect(root).toEqual(expect.arrayContaining(["home", "srv", "root"]));
    expect(listFolders(dev, "/", PROJECTS).find((r) => r.name === "root")?.denied).toBe("Permission denied");
    const p = PROJECTS.find((x) => x.hostId === "dev-box")!;
    const parent = parentPath(dev, p.path)!;
    expect(listFolders(dev, parent, PROJECTS).find((r) => r.path === absPath(dev, p.path))?.project).toBe(p.name);
  });
});

describe("add project with the browser", () => {
  it("picks a host from the app's listbox and a folder by clicking, then adds it", () => {
    render(<TauProvider><div className="tm"><Sidebar /><Overlays /></div></TauProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Add project on This computer" }));
    const dlg = screen.getByRole("dialog");
    expect(within(dlg).queryByRole("combobox")).toBeNull();
    fireEvent.click(within(dlg).getByRole("button", { name: /^Host:/ }));
    fireEvent.click(within(dlg).getByRole("option", { name: /dev-box/ }));
    fireEvent.click(within(dlg).getByRole("option", { name: /^scratch/ }));
    expect((within(dlg).getByRole("textbox", { name: /^Folder/ }) as HTMLInputElement).value).toBe("/home/vinh/scratch");
    fireEvent.click(within(dlg).getByRole("button", { name: "Add project" }));
    expect(screen.getByRole("button", { name: "scratch" })).toBeTruthy();
  });
  it("says why it cannot browse a host that is not connected", () => {
    render(<TauProvider><div className="tm"><Sidebar /><Overlays /></div></TauProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Add project on This computer" }));
    const dlg = screen.getByRole("dialog");
    fireEvent.click(within(dlg).getByRole("button", { name: /^Host:/ }));
    fireEvent.click(within(dlg).getByRole("option", { name: /staging/ }));
    expect(within(dlg).getByText(/Cannot browse folders: staging is offline/)).toBeTruthy();
  });
});

import { Select } from "@/tau/select";
describe("app dropdown", () => {
  const Harness = ({ onPick }: { onPick: (v: string) => void }) => (
    <div className="tm"><Select aria-label="Fruit" value="b" onChange={(e) => onPick(e.target.value)}><option value="a">Apple</option><option value="b">Banana</option><option value="c" disabled>Cherry</option><option value="d">Date</option></Select></div>
  );
  it("shows the chosen label and no native select", () => {
    const { container } = render(<Harness onPick={() => {}} />);
    expect(container.querySelector("select")).toBeNull();
    expect(screen.getByRole("button", { name: "Fruit" }).textContent).toContain("Banana");
  });
  it("picks with the mouse and skips disabled options with the keyboard", () => {
    const picked: string[] = [];
    render(<Harness onPick={(v) => picked.push(v)} />);
    fireEvent.click(screen.getByRole("button", { name: "Fruit" }));
    fireEvent.click(screen.getByRole("option", { name: "Apple" }));
    expect(picked).toEqual(["a"]);
    fireEvent.click(screen.getByRole("button", { name: "Fruit" }));
    const list = screen.getByRole("listbox");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "Enter" });
    expect(picked).toEqual(["a", "d"]);
  });
  it("closes on Escape without changing the value", () => {
    const picked: string[] = [];
    render(<Harness onPick={(v) => picked.push(v)} />);
    fireEvent.click(screen.getByRole("button", { name: "Fruit" }));
    fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(picked).toEqual([]);
  });
});

import { isBinaryPath, textOf } from "@/tau/files-data";
describe("file text in the editor", () => {
  it("opens every text file and only refuses binary formats", () => {
    expect(textOf("src/index.ts")).toContain("export");
    expect(textOf("tests/fixtures/token-response-001.json")).toContain("{");
    expect(textOf("Makefile")).toContain("test:");
    expect(textOf("src/auth/session.ts")).toContain("refreshPromise");
    expect(textOf("release.tar.gz")).toBeNull();
    expect(isBinaryPath("db-dump-2026-11-15.sql.gz")).toBe(true);
    expect(isBinaryPath("nginx.conf")).toBe(false);
  });
});

import { changeGroups } from "@/tau/files-logic";
describe("changes groups", () => {
  const C = [
    { path: "src/b.ts", status: "M" as const, add: 2, del: 1 },
    { path: "src/a.ts", status: "M" as const, add: 1, del: 0 },
    { path: "new.md", status: "?" as const, add: 4, del: 0 },
    { path: "x.ts", status: "U" as const, add: 0, del: 0 },
    { path: "old.ts", status: "D" as const, add: 0, del: 9 },
    { path: "lib.rs", status: "A" as const, add: 3, del: 0 },
  ];
  it("puts conflicts first, then tracked changes, then unversioned files, with totals", () => {
    const g = changeGroups(C);
    expect(g.map((x) => x.id)).toEqual(["conflicts", "changes", "unversioned"]);
    expect(g.map((x) => x.label)).toEqual(["Merge Conflicts", "Changes", "Unversioned Files"]);
    expect(g.find((x) => x.id === "changes")!.items.map((c) => c.path)).toEqual(["lib.rs", "old.ts", "src/a.ts", "src/b.ts"]);
    expect(g.find((x) => x.id === "changes")).toMatchObject({ add: 6, del: 10 });
  });
  it("keeps an added (tracked) file in Changes and drops empty groups", () => {
    expect(changeGroups([C[5]!]).map((x) => x.id)).toEqual(["changes"]);
    expect(changeGroups([])).toEqual([]);
  });
});

import { enterIndent, highlightLine, languageOf, rulesFor } from "@/tau/highlight";
import { browse, nextWord, remember, suggestion } from "@/tau/suggest";
describe("syntax highlighting", () => {
  const kinds = (line: string, file: string) => highlightLine(line, rulesFor(file)).filter((t) => t.k !== "txt").map((t) => `${t.k}:${t.t}`);
  it("tells TypeScript, Python and Rust apart", () => {
    expect(kinds("const x: Promise<string> = load();", "a.ts")).toEqual(expect.arrayContaining(["kw:const", "type:Promise", "type:string", "fn:load"]));
    expect(kinds("def train(cfg): return None  # go", "a.py")).toEqual(expect.arrayContaining(["kw:def", "fn:train", "kw:return", "const:None", "com:# go"]));
    expect(kinds("pub fn main() { println!(\"hi\"); }", "a.rs")).toEqual(expect.arrayContaining(["kw:pub", "kw:fn", "fn:println!", "str:\"hi\""]));
    expect(kinds('  "name": "synapse",', "package.json")).toEqual(expect.arrayContaining(['prop:"name"', 'str:"synapse"']));
    expect(kinds("lr: 2.0e-5", "distill.yaml")).toEqual(expect.arrayContaining(["prop:lr", "num:2.0e-5"]));
    expect(languageOf("train.py")).toBe("Python");
    expect(rulesFor("notes.txt")).toBeNull();
  });
  it("keeps every character of the line", () => {
    const line = "export async function refreshSession() { return x?.y ?? 'z'; }";
    expect(highlightLine(line, rulesFor("a.ts")).map((t) => t.t).join("")).toBe(line);
  });
});
describe("auto-indent on Enter", () => {
  it("keeps the indent, adds a level after an opener, splits a bracket pair", () => {
    expect(enterIndent("  foo();", 8, "  ", "TypeScript").insert).toBe("\n  ");
    expect(enterIndent("if (a) {", 8, "  ", "TypeScript").insert).toBe("\n  ");
    expect(enterIndent("f({})", 3, "  ", "TypeScript")).toEqual({ insert: "\n  \n", caret: 3 });
    expect(enterIndent("def f():", 8, "    ", "Python").insert).toBe("\n    ");
  });
});
describe("terminal autosuggestions", () => {
  const H = ["git status", "pnpm test", "git push -u origin main", "pnpm test -- src/auth"];
  it("suggests the newest matching history entry, then a common command", () => {
    expect(suggestion("pnpm t", H)).toBe("est -- src/auth");
    expect(suggestion("git p", H)).toBe("ush -u origin main");
    expect(suggestion("docker p", [])).toBe("s");
    expect(suggestion("", H)).toBe("");
    expect(suggestion("git status", H)).toBe("");
  });
  it("remembers without duplicates and walks history by prefix", () => {
    expect(remember(H, "git status")).toEqual(["pnpm test", "git push -u origin main", "pnpm test -- src/auth", "git status"]);
    expect(remember(["a", "b"], "c", 2)).toEqual(["b", "c"]);
    expect(browse(H, "pnpm", H.length, -1)).toEqual({ at: 3, cmd: "pnpm test -- src/auth" });
    expect(browse(H, "pnpm", 3, -1)).toEqual({ at: 1, cmd: "pnpm test" });
    expect(browse(H, "pnpm", 1, -1)).toBeNull();
    expect(browse(H, "pnpm", 3, 1)).toEqual({ at: 4, cmd: "pnpm" });
    expect(nextWord(" -u origin main")).toBe(" -u");
  });
});

import { tunnelRoute, tunnelStatus, type Tunnel } from "@/tau/hosttools-logic";
describe("tunnel rows", () => {
  const base: Tunnel = { id: "t", name: "Web", hostId: "dev-box", kind: "Local", listen: 4310, target: "127.0.0.1:3000", state: "running", service: "answering", users: [] };
  it("shows the route in one short line for each kind", () => {
    expect(tunnelRoute(base)).toBe("localhost:4310 → dev-box:3000");
    expect(tunnelRoute({ ...base, target: "db.internal:5432" })).toBe("localhost:4310 → dev-box → db.internal:5432");
    expect(tunnelRoute({ ...base, kind: "Remote" })).toBe("dev-box:4310 → localhost:3000");
    expect(tunnelRoute({ ...base, kind: "Dynamic" })).toBe("SOCKS localhost:4310 via dev-box");
  });
  it("keeps the tunnel's state and the service's apart", () => {
    expect(tunnelStatus(base)).toEqual({ tone: "ok", label: "Running" });
    expect(tunnelStatus({ ...base, service: "not responding" })).toMatchObject({ tone: "warn", label: "Running", hint: "No reply from the service" });
    expect(tunnelStatus({ ...base, state: "stopped" })).toEqual({ tone: "off", label: "Stopped" });
    expect(tunnelStatus({ ...base, state: "conflict", conflict: "4310 is in use by node.exe" })).toMatchObject({ tone: "err", label: "Port in use" });
  });
});
