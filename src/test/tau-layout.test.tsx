import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { LAYOUT_DEFAULTS, LAYOUT_KEY, PANEL_LIMITS, TauProvider, readLayout, useTau } from "@/tau/store";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());

describe("layout persistence", () => {
  it("saves sidebar and inspector widths per device; mobile never inherits desktop sizes", () => {
    const { result } = setup();
    act(() => result.current.setPanelWidth("sidebar", 300));
    act(() => result.current.setPanelWidth("inspector", 280));
    expect(JSON.parse(localStorage.getItem(LAYOUT_KEY)!).desktop).toEqual({ sidebar: 300, inspector: 280 });
    act(() => result.current.setDevice("mobile"));
    expect(result.current.widths).toEqual(LAYOUT_DEFAULTS.mobile);
  });
  it("clamps widths to content minimums", () => {
    const { result } = setup();
    act(() => result.current.setPanelWidth("sidebar", 40));
    expect(result.current.widths.sidebar).toBe(PANEL_LIMITS.sidebar.min);
  });
  it("stores the pane ratio per tab and restores it on the next launch", () => {
    const { result, unmount } = setup();
    const tabId = result.current.tab!.id;
    act(() => result.current.setPaneRatio(tabId, 62.5));
    unmount();
    const again = setup();
    expect(again.result.current.layout.panes[tabId]).toBe(62.5);
  });
  it("ignores corrupt saved layout", () => {
    expect(readLayout("{nope")).toEqual(LAYOUT_DEFAULTS);
  });
});

describe("reset layout", () => {
  it("returns sizes to defaults, names what was reset and keeps every tab", () => {
    const { result } = setup();
    act(() => { result.current.newShellTab("bash"); });
    const tabs = result.current.projectTabs.length;
    act(() => result.current.setPanelWidth("sidebar", 360));
    act(() => result.current.setPaneRatio(result.current.tab!.id, 30));
    act(() => result.current.setNavOpen(false));
    act(() => result.current.resetLayout());
    expect(result.current.widths).toEqual(LAYOUT_DEFAULTS.desktop);
    expect(result.current.layout.panes).toEqual({});
    expect(result.current.navOpen).toBe(true);
    expect(result.current.projectTabs.length).toBe(tabs);
    expect(result.current.toastMsg).toMatch(/^Layout reset · sidebar, inspector and split sizes/);
  });
});

describe("recent", () => {
  it("keeps the last 5 projects and tabs used this session, newest first", () => {
    const { result } = setup();
    for (const p of ["dev-synapse", "gpu-nlp", "prod-storefront", "local-tauminus", "local-home", "dev-synapse"]) act(() => result.current.openProject(p));
    expect(result.current.recent).toEqual(["nav.project.dev-synapse", "nav.project.local-home", "nav.project.local-tauminus", "nav.project.prod-storefront", "nav.project.gpu-nlp"]);
  });
});
