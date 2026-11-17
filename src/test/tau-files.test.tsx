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
  it("commit needs staged files and a message", () => {
    expect(commitCheck([], "x")).toBe("Stage at least one file");
    expect(commitCheck(["a"], " ")).toBe("Write a commit message");
    expect(commitCheck(["a"], "fix")).toBeNull();
  });
});
