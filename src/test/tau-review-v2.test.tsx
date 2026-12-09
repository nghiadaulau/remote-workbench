import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau } from "@/tau/store";
import { initialTabs, projects } from "@/tau/data";
import { originTip, projectMarkers, restoreOptions, tabOrigin } from "@/tau/projects-logic";
import { flatten, revealPath, treeKey } from "@/tau/files-logic";
import { trees } from "@/tau/files-data";
import * as filesLogic from "@/tau/files-logic";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());

describe("tab origins and project markers", () => {
  const nlp = initialTabs()["gpu-nlp"]!;
  it("NLP holds Herdr, tmux and plain tabs at once", () => {
    expect(new Set(nlp.map(tabOrigin))).toEqual(new Set(["herdr", "tmux", "plain"]));
  });
  it("tooltips name the session", () => {
    const tmux = nlp.find((t) => tabOrigin(t) === "tmux")!;
    expect(originTip(tmux)).toBe("tmux session build");
    expect(originTip(nlp.find((t) => tabOrigin(t) === "herdr")!, "nlp-sweep")).toBe("Herdr session eval in space nlp-sweep");
    expect(originTip(nlp.find((t) => tabOrigin(t) === "plain")!)).toBeNull();
  });
  it("card shows Herdr and tmux markers; a plain project shows none", () => {
    const p = projects.find((x) => x.id === "gpu-nlp")!;
    expect(projectMarkers(p, nlp, "gpu-lab")).toEqual({ herdr: "From Herdr on gpu-lab", tmux: "Has tmux tabs" });
    expect(projectMarkers(p, nlp, "gpu-lab", true).herdr).toBeUndefined();
    expect(projectMarkers({ source: "manual" }, initialTabs()["local-synapse"]!, "This computer")).toEqual({});
  });
});

describe("Herdr space gone", () => {
  it("states it honestly and offers tmux only when its session still runs", () => {
    const g = { projectId: "gpu-nlp", hostId: "gpu-lab", space: "nlp-sweep", lostTabs: ["Codex", "train"] };
    const rest = initialTabs()["gpu-nlp"]!.filter((t) => tabOrigin(t) !== "herdr");
    const o = restoreOptions(g, "gpu-lab", rest, ["build"]);
    expect(o.message).toBe("Herdr space nlp-sweep on gpu-lab no longer exists");
    expect(o.tmux.map((t) => t.name)).toEqual(["build"]);
    expect(restoreOptions(g, "gpu-lab", rest, []).tmux).toEqual([]);
  });
  it("demo removes the Herdr tabs; fresh restore opens a terminal and drops the Herdr marker", () => {
    vi.useFakeTimers();
    const { result } = setup();
    act(() => result.current.applyDemo("herdr-gone"));
    expect(result.current.goneSpaces).toHaveLength(1);
    expect(result.current.tabs["gpu-nlp"]!.some((t) => tabOrigin(t) === "herdr")).toBe(false);
    act(() => result.current.resolveGone("gpu-nlp", "fresh"));
    expect(result.current.goneSpaces).toHaveLength(0);
    expect(result.current.project.id).toBe("gpu-nlp");
    expect(result.current.projects.find((p) => p.id === "gpu-nlp")!.source).toBe("manual");
    vi.useRealTimers();
  });
  it("remove from recent hides it from Recent and keeps the project", () => {
    const { result } = setup();
    act(() => result.current.applyDemo("herdr-gone"));
    act(() => result.current.resolveGone("gpu-nlp", "remove"));
    expect(result.current.hiddenRecent).toContain("gpu-nlp");
    expect(result.current.projects.some((p) => p.id === "gpu-nlp")).toBe(true);
  });
});

describe("diff tabs", () => {
  it("one tab per file; the working tab stays; closing selects the tab to its left", () => {
    const { result } = setup();
    act(() => result.current.openProject("dev-synapse"));
    const before = result.current.tabs["dev-synapse"]!.length; const working = result.current.tab!.id;
    const left = result.current.projectTabs[result.current.projectTabs.length - 1]!.id;
    act(() => { result.current.openDiff("src/auth/session.ts"); });
    expect(result.current.tab!.type).toBe("diff");
    expect(result.current.tab!.name).toBe("session.ts");
    act(() => result.current.selectTab(working));
    act(() => { result.current.openDiff("src/auth/session.ts"); });
    expect(result.current.tabs["dev-synapse"]!.length).toBe(before + 1);
    expect(result.current.tabs["dev-synapse"]!.some((t) => t.id === working)).toBe(true);
    act(() => result.current.closeTab(result.current.tab!.id, "end"));
    expect(result.current.tab!.id).toBe(left);
  });
});

describe("file tree, explorer style", () => {
  const cloud = trees["dev-cloudops"]!;
  it("folders first, then files", () => {
    const rows = flatten(cloud, []);
    const firstFile = rows.findIndex((r) => !r.node.dir);
    expect(rows.slice(firstFile).every((r) => !r.node.dir)).toBe(true);
  });
  it("Right expands then enters; Left collapses then goes to parent; Enter opens files", () => {
    let rows = flatten(cloud, []);
    const src = rows.findIndex((r) => r.path === "src");
    expect(treeKey(rows, src, "ArrowRight")).toEqual({ kind: "toggle", i: src });
    rows = flatten(cloud, ["src"]);
    expect(treeKey(rows, src, "ArrowRight")).toEqual({ kind: "focus", i: src + 1 });
    expect(treeKey(rows, src + 1, "ArrowLeft")).toEqual({ kind: "focus", i: src });
    expect(treeKey(rows, src, "ArrowLeft")).toEqual({ kind: "toggle", i: src });
    const file = rows.findIndex((r) => !r.node.dir);
    expect(treeKey(rows, file, "Enter")).toEqual({ kind: "open", i: file });
    expect(treeKey(rows, file, "ArrowRight")).toBeNull();
    expect(revealPath([], "src/x")).toEqual(["src"]);
  });
  it("the tree has no delete", () => {
    expect("removeNode" in filesLogic).toBe(false);
    expect(treeKey(flatten(cloud, []), 0, "Delete")).toBeNull();
  });
});
