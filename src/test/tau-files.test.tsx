import { describe, expect, it } from "vitest";
import { aggregate, closeGuard, commitCheck, flatten, revealPath, sideBySide, toggleOpen, trySave } from "@/tau/files-logic";
import { gitMarks, saveDenied, trees } from "@/tau/files-data";

const cloud = trees["dev-cloudops"]!;
describe("file tree", () => {
  it("collapsed by default, opening a folder shows its children", () => {
    expect(flatten(cloud, []).map((r) => r.path)).toEqual(["src", "package.json", "tsconfig.json"]);
    const rows = flatten(cloud, toggleOpen([], "src")).map((r) => r.path);
    expect(rows).toContain("src/runbooks");
  });
  it("collapsing a parent also forgets its open descendants", () => {
    const open = revealPath([], "src/runbooks/providers/aws/ec2-instance-restart-with-health-check.ts");
    expect(open).toEqual(["src", "src/runbooks", "src/runbooks/providers", "src/runbooks/providers/aws"]);
    expect(toggleOpen(open, "src/runbooks")).toEqual(["src"]);
  });
  it("five levels deep renders with depth 4 for the long file", () => {
    const rows = flatten(cloud, revealPath([], "src/runbooks/providers/aws/x"));
    expect(rows.find((r) => r.name === "ec2-instance-restart-with-health-check.ts")!.depth).toBe(4);
  });
  it("hidden files only appear when asked", () => {
    const home = trees["local-home"]!;
    expect(flatten(home, []).some((r) => r.name === ".gitconfig")).toBe(false);
    expect(flatten(home, [], { showHidden: true }).some((r) => r.name === ".gitconfig")).toBe(true);
  });
});

describe("git aggregate on folders", () => {
  const m = gitMarks["dev-cloudops"]!;
  it("counts every changed file below a folder", () => {
    expect(aggregate("src/runbooks", m)).toBe(5);
    expect(aggregate("src/runbooks/providers", m)).toBe(2);
    expect(aggregate("src/runbooks/providers/gcp", m)).toBe(1);
  });
  it("does not count sibling folders with a shared prefix", () => expect(aggregate("src/run", { "src/runbooks/a.ts": "M" })).toBe(0));
  it("flatten exposes the aggregate on folder rows", () => expect(flatten(cloud, [], { marks: m }).find((r) => r.path === "src")!.agg).toBe(5));
});

describe("editor", () => {
  it("closing with unsaved text asks; clean closes", () => {
    expect(closeGuard({ text: "a2" }, "a")).toBe("ask");
    expect(closeGuard({ text: "a" }, "a")).toBe("close");
    expect(closeGuard(undefined, "a")).toBe("close");
  });
  it("save error keeps the edits and records the real error", () => {
    const deny = saveDenied["prod-storefront:current/.env.production"]!;
    const r = trySave({ text: "WORKERS=10" }, deny);
    expect(r.saved).toBeUndefined();
    expect(r.edit).toEqual({ text: "WORKERS=10", error: "Permission denied: /srv/storefront/current/.env.production" });
  });
  it("successful save clears the error", () => expect(trySave({ text: "x", error: "old" }, undefined)).toEqual({ saved: "x", edit: { text: "x" } }));
});

describe("diff and commit", () => {
  it("pairs deletions with additions side by side", () => {
    const r = sideBySide([{ k: "del", t: "a", o: 1 }, { k: "add", t: "b", n: 1 }, { k: "add", t: "c", n: 2 }]);
    expect(r).toEqual([{ l: { k: "del", t: "a", o: 1 }, r: { k: "add", t: "b", n: 1 } }, { r: { k: "add", t: "c", n: 2 } }]);
  });
  it("commit needs included files and a message", () => {
    expect(commitCheck([], "x")).toBe("Select at least one file to commit");
    expect(commitCheck(["a"], " ")).toBe("Write a commit message");
    expect(commitCheck(["a"], "fix")).toBeNull();
  });
});

import { byDirectory, changeGroups, changeRows, changesKey, checkState, defaultIncluded, folderStatus, isShut, nodeKeys, pushCheck, rollbackCheck, setIncluded, treeKey, VCS_STATUS, VCS_WORD, withRoot } from "@/tau/files-logic";
import { fileChanges } from "@/tau/files-data";

describe("status colours and words", () => {
  it("maps every Git mark to a status class and a spoken word", () => {
    expect(VCS_STATUS).toEqual({ M: "modified", A: "added", D: "deleted", R: "renamed", "?": "unversioned", U: "conflicted" });
    expect(Object.values(VCS_STATUS).map((s) => VCS_WORD[s])).toEqual(["Modified", "Added", "Deleted", "Renamed", "Unversioned", "Conflicted"]);
  });
  it("tints a folder modified when a tracked change is below, unversioned when only untracked files are", () => {
    const m = { "src/a.ts": "M" as const, "docs/x.md": "?" as const, "docs/y.md": "?" as const, "lib/z.rs": "A" as const, "lib/w.md": "?" as const };
    expect(folderStatus("src", m)).toBe("modified");
    expect(folderStatus("docs", m)).toBe("unversioned");
    expect(folderStatus("lib", m)).toBe("modified");
    expect(folderStatus("bin", m)).toBeNull();
    expect(folderStatus("", m)).toBe("modified");
    expect(folderStatus("do", m)).toBeNull();
  });
});

describe("file tree root and ignored files", () => {
  const tau = trees["local-tauminus"]!;
  it("puts the project root first and shifts children one level", () => {
    const rows = withRoot(flatten(tau, []), "tauminus", true);
    expect(rows[0]).toMatchObject({ path: "", name: "tauminus", depth: 0, open: true });
    expect(rows.slice(1).every((r) => r.depth === 1)).toBe(true);
    expect(withRoot(flatten(tau, []), "tauminus", false)).toHaveLength(1);
  });
  it("Left from a top-level item goes to the root row", () => {
    const rows = withRoot(flatten(tau, []), "tauminus", true);
    const i = rows.findIndex((r) => r.path === "src");
    expect(treeKey(rows, i, "ArrowLeft")).toEqual({ kind: "focus", i: 0 });
    expect(treeKey(rows, 0, "Enter")).toEqual({ kind: "toggle", i: 0 });
  });
  it("marks ignored folders and everything inside them", () => {
    const rows = flatten(tau, ["src-tauri", "src-tauri/target"]);
    expect(rows.find((r) => r.path === "src-tauri/target")!.ignored).toBe(true);
    expect(rows.find((r) => r.path === "src-tauri/target/debug")!.ignored).toBe(true);
    expect(rows.find((r) => r.path === "src-tauri/src")!.ignored).toBeUndefined();
  });
});

describe("commit panel", () => {
  const ch = fileChanges["local-tauminus"]!;
  it("the tauminus sample has a realistic mix of statuses", () => {
    const n = (s: string) => ch.filter((c) => c.status === s).length;
    expect([n("M"), n("A"), n("D"), n("R"), n("?")]).toEqual([5, 2, 1, 1, 3]);
  });
  it("includes tracked changes by default, never untracked or conflicted files", () => {
    const inc = defaultIncluded([...ch, { path: "c.ts", status: "U", add: 0, del: 0, diff: [] }]);
    expect(inc).toHaveLength(9);
    expect(inc).not.toContain("scripts/bench-pty.sh");
    expect(inc).not.toContain("c.ts");
  });
  it("tri-state follows how many paths are included", () => {
    expect(checkState(["a", "b"], ["a", "b", "z"])).toBe("on");
    expect(checkState(["a", "b"], ["b"])).toBe("mixed");
    expect(checkState(["a", "b"], [])).toBe("off");
    expect(checkState([], ["a"])).toBe("off");
  });
  it("toggling inclusion adds without duplicates and removes only the given paths", () => {
    expect(setIncluded(["a"], ["a", "b"], true)).toEqual(["a", "b"]);
    expect(setIncluded(["a", "b", "c"], ["a", "c"], false)).toEqual(["b"]);
  });
  it("groups by parent folder with root files first", () => {
    const d = byDirectory(changeGroups(ch).find((g) => g.id === "changes")!.items);
    expect(d.map((x) => x.dir)).toEqual(["", "src", "src-tauri/src", "src/features/inspector", "src/features/workspace"]);
    expect(d.find((x) => x.dir === "src-tauri/src")!.items.map((c) => c.path)).toEqual(["src-tauri/src/pty.rs", "src-tauri/src/session.rs", "src-tauri/src/vcs.rs"]);
  });
  it("Unversioned Files starts collapsed; rows nest under folders when grouped", () => {
    const g = changeGroups(ch);
    const flat = changeRows(g, { byDir: false, shut: {} });
    expect(flat.filter((r) => r.kind === "group").map((r) => [r.label, r.open])).toEqual([["Changes", true], ["Unversioned Files", false]]);
    expect(flat).toHaveLength(1 + 9 + 1);
    expect(isShut({}, "g:unversioned")).toBe(true);
    const grouped = changeRows(g, { byDir: true, shut: { "g:unversioned": false } });
    const pty = grouped.find((r) => r.change?.path === "src-tauri/src/pty.rs")!;
    expect(pty).toMatchObject({ depth: 2, parent: "d:changes:src-tauri/src" });
    expect(grouped.find((r) => r.change?.path === "package.json")).toMatchObject({ depth: 1, parent: "g:changes" });
    expect(grouped.find((r) => r.key === "d:changes:src-tauri/src")!.paths).toHaveLength(3);
  });
  it("Expand all and Collapse all reach every list and folder node", () => {
    expect(nodeKeys(changeGroups(ch))).toEqual(["g:changes", "d:changes:src", "d:changes:src-tauri/src", "d:changes:src/features/inspector", "d:changes:src/features/workspace", "g:unversioned", "d:unversioned:docs/drafts", "d:unversioned:scripts", "d:unversioned:src/features/inspector"]);
  });
  it("keyboard: arrows move and fold, Space checks, Enter opens a file or toggles a list", () => {
    const rows = changeRows(changeGroups(ch), { byDir: false, shut: {} });
    expect(changesKey(rows, 0, "ArrowDown")).toEqual({ kind: "focus", i: 1 });
    expect(changesKey(rows, 0, "ArrowRight")).toEqual({ kind: "focus", i: 1 });
    expect(changesKey(rows, 0, "ArrowLeft")).toEqual({ kind: "toggle", i: 0 });
    expect(changesKey(rows, 3, "ArrowLeft")).toEqual({ kind: "focus", i: 0 });
    expect(changesKey(rows, 3, " ")).toEqual({ kind: "check", i: 3 });
    expect(changesKey(rows, 3, "Enter")).toEqual({ kind: "open", i: 3 });
    expect(changesKey(rows, 0, "Enter")).toEqual({ kind: "toggle", i: 0 });
    const last = rows.length - 1;
    expect(changesKey(rows, last, "ArrowRight")).toEqual({ kind: "toggle", i: last });
    expect(changesKey(rows, last, "x")).toBeNull();
  });
  it("Commit and Push refuses to amend a commit that is already pushed", () => {
    expect(pushCheck(["a"], "fix", false, 0)).toBeNull();
    expect(pushCheck(["a"], "fix", true, 1)).toBeNull();
    expect(pushCheck(["a"], "fix", true, 0)).toMatch(/force push/);
    expect(pushCheck([], "fix", true, 0)).toBe("Select at least one file to commit");
  });
  it("roll back needs a selection and skips untracked and conflicted files", () => {
    const rows = changeRows(changeGroups(ch), { byDir: false, shut: { "g:unversioned": false } });
    expect(rollbackCheck(undefined, ch).reason).toMatch(/Select/);
    expect(rollbackCheck(rows[0], ch).paths).toHaveLength(9);
    const un = rows.find((r) => r.change?.status === "?")!;
    expect(rollbackCheck(un, ch)).toEqual({ paths: [], reason: "Unversioned files have no committed version to roll back to" });
  });
});

describe("folderError", () => {
  it("turns ls and Windows permission errors into one short cause", async () => {
    const { folderError } = await import("@/tau/files-logic");
    expect(folderError("ls: cannot open directory '/srv/storefront/releases': Permission denied")).toEqual({ title: "Can't open folder", detail: "Permission denied" });
    expect(folderError("Access to the path 'C:\\Users\\vinh\\AppData' is denied.")).toEqual({ title: "Can't open folder", detail: "Permission denied" });
  });
  it("keeps the cause after the last colon for other errors", async () => {
    const { folderError } = await import("@/tau/files-logic");
    expect(folderError("ls: cannot access 'x': No such file or directory")).toEqual({ title: "Can't open folder", detail: "No such file or directory" });
    expect(folderError("timed out.")).toEqual({ title: "Can't open folder", detail: "Timed out" });
  });
});

describe("saveErrorCause", () => {
  it("drops the path after the cause", async () => {
    const { saveErrorCause } = await import("@/tau/files-logic");
    expect(saveErrorCause("Permission denied: /srv/storefront/current/.env.production")).toBe("Permission denied");
    expect(saveErrorCause("Read-only file system: C:\\data\\a.txt")).toBe("Read-only file system");
  });
  it("keeps a message that has no path", async () => {
    const { saveErrorCause } = await import("@/tau/files-logic");
    expect(saveErrorCause("Disk full.")).toBe("Disk full");
  });
});

describe("expand all", () => {
  it("opens listed folders and skips hidden, ignored, denied and unlisted ones", async () => {
    const { expandablePaths } = await import("@/tau/files-logic");
    const tree = [
      { name: "src", dir: true, children: [{ name: "a", dir: true, children: [] }, { name: "x.ts" }] },
      { name: ".git", dir: true, hidden: true, children: [] },
      { name: "node_modules", dir: true, ignored: true, children: [{ name: "pkg", dir: true }] },
      { name: "releases", dir: true, load: "denied" as const },
      { name: "logs", dir: true, load: "slow" as const, children: [{ name: "old", dir: true }] },
    ];
    expect(expandablePaths(tree, { showHidden: false, listed: () => false })).toEqual(["src", "src/a"]);
    expect(expandablePaths(tree, { showHidden: true, listed: (p) => p === "logs" })).toEqual(["src", "src/a", ".git", "logs", "logs/old"]);
  });
  it("reports whether any change list or folder is open", async () => {
    const { anyChangeOpen, changeGroups } = await import("@/tau/files-logic");
    const groups = changeGroups([{ path: "src/a.ts", status: "M" }, { path: "new.txt", status: "?" }] as never);
    expect(anyChangeOpen(groups, {}, false)).toBe(true);
    const shut = Object.fromEntries(groups.map((g) => [`g:${g.id}`, true]));
    expect(anyChangeOpen(groups, shut, false)).toBe(false);
  });
});

describe("binaryKind", () => {
  it("names the kind of a file that cannot be shown as text", async () => {
    const { binaryKind } = await import("@/tau/files-logic");
    expect(binaryKind("db-dump-2026-11-15.sql.gz")).toBe("Gzip archive");
    expect(binaryKind("release.tar.gz")).toBe("Compressed tar archive");
    expect(binaryKind("logo.PNG")).toBe("Image");
    expect(binaryKind("tauminus.exe")).toBe("Compiled binary");
    expect(binaryKind("blob")).toBe("Binary file");
  });
});
