import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau } from "@/tau/store";
import { matchProject, mergeSessions, normPath, placeSession, runtimeLabel, sessionKey, survivalText, within, type DiscoveredSession } from "@/tau/discovery";
import { hosts, projects, type Project } from "@/tau/data";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());
const win = hosts.find((h) => h.id === "local")!; const dev = hosts.find((h) => h.id === "dev-box")!;

describe("path normalisation", () => {
  it("Windows: case-insensitive, \\ and / equivalent, drive letter", () => {
    expect(normPath("C:/Work/Tauminus/", win)).toBe(normPath("c:\\work\\tauminus", win));
    expect(within("c:/WORK/tauminus/src-tauri", "C:\\work\\tauminus", win)).toBe(true);
  });
  it("Linux: case-sensitive and ~ resolves to the host home", () => {
    expect(normPath("~/synapse", dev)).toBe("/home/vinh/synapse");
    expect(within("/home/vinh/Synapse", "~/synapse", dev)).toBe(false);
  });
  it("matches by directory boundary, never string prefix", () => {
    const ps: Project[] = [{ id: "a", hostId: "staging", name: "api", path: "/srv/api" }];
    expect(matchProject("/srv/api-v2", "staging", ps, hosts)).toBeNull();
    expect(matchProject("/srv/api/src", "staging", ps, hosts)).toEqual({ projectId: "a", exact: false });
  });
  it("picks the deepest root and only on the same host", () => {
    const ps: Project[] = [{ id: "outer", hostId: "dev-box", name: "o", path: "~/work" }, { id: "inner", hostId: "dev-box", name: "i", path: "~/work/app" }, { id: "other", hostId: "gpu-lab", name: "app", path: "~/work/app" }];
    expect(matchProject("/home/vinh/work/app/lib", "dev-box", ps, hosts)?.projectId).toBe("inner");
    expect(matchProject("~/work/app", "pi-lab", ps, hosts)).toBeNull();
  });
  it("an exact root match proposes that project", () => {
    expect(matchProject("~/synapse", "dev-box", projects, hosts)).toEqual({ projectId: "dev-synapse", exact: true });
  });
});

describe("placement", () => {
  const S = (windows: DiscoveredSession["windows"]): DiscoveredSession => ({ hostId: "dev-box", runtime: "tmux", id: "$9", name: "x", created: "", windows });
  it("one clear project → that project; spanning or unknown → unassigned", () => {
    expect(placeSession(S([{ index: 0, name: "a", cwd: "~/synapse" }]), projects, hosts, {})).toMatchObject({ kind: "project", projectId: "dev-synapse" });
    expect(placeSession(S([{ index: 0, name: "a", cwd: "~/synapse" }, { index: 1, name: "b", cwd: "~/cloudops-copilot" }]), projects, hosts, {}).kind).toBe("unassigned");
    expect(placeSession(S([{ index: 0, name: "a" }]), projects, hosts, {}).kind).toBe("unassigned");
  });
  it("a confirmed mapping wins over a later cd", () => {
    const s = S([{ index: 0, name: "a", cwd: "~/cloudops-copilot" }]);
    expect(placeSession(s, projects, hosts, { [sessionKey(s)]: "dev-synapse" })).toEqual({ kind: "project", projectId: "dev-synapse", confirmed: true });
  });
});

describe("stable identity", () => {
  it("a renamed session updates in place, never duplicates", () => {
    const a: DiscoveredSession = { hostId: "dev-box", runtime: "tmux", id: "$3", name: "synapse", created: "", windows: [] };
    const { merged, added } = mergeSessions([a], "dev-box", [{ ...a, name: "synapse-main" }]);
    expect(merged).toHaveLength(1); expect(merged[0]!.name).toBe("synapse-main"); expect(added).toBe(0);
  });
  it("re-attaching selects the existing tab and does not add another", () => {
    const { result } = setup();
    const d = result.current.placements.find((x) => x.session.name === "synapse")!;
    act(() => result.current.attachDiscovered(d.key, "dev-synapse"));
    const n = result.current.tabs["dev-synapse"]!.length;
    act(() => result.current.attachDiscovered(d.key, "dev-synapse"));
    expect(result.current.tabs["dev-synapse"]!.length).toBe(n);
    expect(result.current.tab?.runtime?.kind).toBe("tmux");
  });
});

describe("runtimes and inventory", () => {
  it("labels and survival text are honest per runtime", () => {
    expect(runtimeLabel({ kind: "tmux", session: "build", window: "2" })).toBe("tmux · session build · window 2");
    expect(survivalText(undefined)).toBe("Ends when the connection drops; no reattach");
    expect(survivalText({ kind: "herdr" })).toBe("Survives disconnects; reattach on reconnect");
  });
  it("mock: Herdr project on gpu-lab, unassigned spanning session on dev-box, permission error on db-replica", () => {
    const { result } = setup();
    expect(result.current.projects.find((p) => p.id === "gpu-nlp")?.source).toBe("herdr");
    expect(result.current.placements.find((x) => x.session.name === "work")?.place.kind).toBe("unassigned");
    expect(result.current.inventory["db-replica"]?.error).toMatch(/permission error on \/tmp\/tmux-1001/);
  });
  it("rescan merges by key and Retry clears the permission error", () => {
    vi.useFakeTimers();
    const { result } = setup();
    act(() => result.current.rescan("dev-box")); act(() => { vi.advanceTimersByTime(1200); });
    expect(result.current.discovered.filter((d) => d.hostId === "dev-box").map((d) => d.name)).toEqual(["synapse", "work", "scratch"]);
    expect(result.current.toastMsg).toBe("dev-box: tmux 3.4, 3 sessions; 1 new, 2 unassigned");
    act(() => result.current.rescan("db-replica")); act(() => { vi.advanceTimersByTime(1200); });
    expect(result.current.inventory["db-replica"]?.error).toBeTruthy();
    act(() => result.current.rescan("db-replica")); act(() => { vi.advanceTimersByTime(1200); });
    expect(result.current.inventory["db-replica"]?.error).toBeUndefined();
    vi.useRealTimers();
  });
});
