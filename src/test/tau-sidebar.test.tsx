import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { RAIL_COLLAPSE_AT, RAIL_EXPAND_AT, TREE_KEY, TauProvider, nodeKey, railHysteresis, useTau } from "@/tau/store";
import { promptFor } from "@/tau/data";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());

describe("rail hysteresis", () => {
  it("collapses only below 120px and expands only above 200px", () => {
    expect(RAIL_COLLAPSE_AT).toBe(120); expect(RAIL_EXPAND_AT).toBe(200);
    expect(railHysteresis(150, false)).toBe(false);
    expect(railHysteresis(119, false)).toBe(true);
    expect(railHysteresis(150, true)).toBe(true);
    expect(railHysteresis(200, true)).toBe(true);
    expect(railHysteresis(201, true)).toBe(false);
  });
});

describe("tree state", () => {
  it("project tab lists start collapsed; hosts start open", () => {
    const { result } = setup();
    expect(result.current.isOpen("p:dev-synapse")).toBe(false);
    expect(result.current.isOpen("h:dev-box")).toBe(true);
  });
  it("going to a session from Agents does not expand its project in Hosts", () => {
    const { result } = setup();
    const s = result.current.sessions.find((x) => x.paneId && x.projectId !== result.current.project.id)!;
    act(() => result.current.goSession(s.id));
    expect(result.current.project.id).toBe(s.projectId);
    expect(result.current.focusedPaneId).toBe(s.paneId);
    expect(result.current.isOpen(`p:${s.projectId}`)).toBe(false);
  });
  it("persists per host and project across reloads", () => {
    const { result, unmount } = setup();
    act(() => result.current.toggleNode(nodeKey("h", "gpu-lab")));
    act(() => result.current.toggleNode(nodeKey("p", "dev-synapse")));
    expect(JSON.parse(localStorage.getItem(TREE_KEY)!)).toEqual({ "h:gpu-lab": true, "p:dev-synapse": false });
    unmount();
    const again = setup();
    expect(again.result.current.isOpen("h:gpu-lab")).toBe(false);
    expect(again.result.current.isOpen("p:dev-synapse")).toBe(true);
    expect(again.result.current.isOpen("p:dev-cloudops")).toBe(false);
    expect(again.result.current.isOpen("h:dev-box")).toBe(true);
  });
  it("collapsing tree nodes never closes a tab", () => {
    const { result } = setup();
    const n = Object.values(result.current.tabs).flat().length;
    act(() => result.current.collapseAll());
    expect(Object.values(result.current.tabs).flat().length).toBe(n);
  });
  it("Reveal active tab opens exactly its host and project", () => {
    const { result } = setup();
    act(() => result.current.openProject("dev-cloudops"));
    act(() => result.current.collapseAll());
    act(() => result.current.revealActive());
    expect(result.current.isOpen("h:dev-box")).toBe(true);
    expect(result.current.isOpen("p:dev-cloudops")).toBe(true);
    expect(result.current.isOpen("p:dev-synapse")).toBe(false);
    expect(result.current.isOpen("h:gpu-lab")).toBe(false);
    expect(result.current.reveal?.tabId).toBe(result.current.tab!.id);
  });
  it("going to a tab from the palette or Needs you reveals it", () => {
    const { result } = setup();
    act(() => result.current.collapseAll());
    const a = result.current.attention.find((x) => x.kind === "input" && x.hostId === "gpu-lab")!;
    act(() => result.current.openProject(a.projectId, a.tabId, a.paneId));
    expect(result.current.isOpen("h:gpu-lab")).toBe(true);
    expect(result.current.isOpen(`p:${a.projectId}`)).toBe(true);
  });
});

describe("prompts", () => {
  it("Git Bash on Windows prints the two-line MINGW64 prompt; Linux stays user@host:~/path$", () => {
    expect(promptFor("local", "C:\\work\\tauminus", "bash")).toBe("vinh@vinh-pc MINGW64 /c/work/tauminus (main)\n$");
    expect(promptFor("local", "C:\\Users\\vinh", "bash")).toBe("vinh@vinh-pc MINGW64 ~\n$");
    expect(promptFor("local", "C:\\work\\tauminus", "pwsh")).toBe("PS C:\\work\\tauminus>");
    expect(promptFor("dev-box", "/home/vinh/synapse", "bash")).toBe("vinh@dev-box:~/synapse$");
    expect(promptFor("prod-web", "/srv/storefront", "bash")).toBe("deploy@prod-web:/srv/storefront$");
  });
});
