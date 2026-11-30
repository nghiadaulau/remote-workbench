import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, matchShortcut, resolveTheme, shortcutLabel, useTau } from "@/tau/store";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
const setup = () => renderHook(() => useTau(), { wrapper: wrap });
beforeEach(() => localStorage.clear());

describe("theme", () => {
  it("System follows the OS; Dark and Light override it", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });
  it("stores the choice and applies it to the document", () => {
    const { result } = setup();
    act(() => result.current.setTheme("light"));
    expect(JSON.parse(localStorage.getItem("tau.v2.prefs") ?? "{}").app["appearance.theme"]).toBe("light");
    expect(document.documentElement.dataset["theme"]).toBe("light");
  });
});

describe("shortcuts", () => {
  it("defaults to Windows and shows Ctrl", () => {
    const { result } = setup();
    expect(result.current.platform).toBe("windows");
    expect(shortcutLabel("palette", "windows")).toBe("Ctrl+Shift+P");
    expect(shortcutLabel("palette", "mac")).toBe("⌘⇧P");
  });
  it("labels and real keys agree per platform", () => {
    const k = (key: string, o: Partial<{ ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }>) => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, ...o });
    expect(matchShortcut(k("t", { ctrlKey: true, shiftKey: true }), "windows")).toBe("newTerminal");
    expect(matchShortcut(k("t", { metaKey: true }), "windows")).toBeNull();
    expect(matchShortcut(k("t", { metaKey: true }), "mac")).toBe("newTerminal");
    expect(matchShortcut(k("k", { ctrlKey: true }), "mac")).toBeNull();
  });
});

describe("window lifecycle", () => {
  it("closing to tray and restoring keeps every tab and pane", () => {
    const { result } = setup();
    act(() => { result.current.boot({ startup: "restore" }); });
    const before = JSON.stringify(result.current.tabs);
    act(() => result.current.setLife("tray"));
    act(() => result.current.setLife("open"));
    expect(JSON.stringify(result.current.tabs)).toBe(before);
  });
  it("quit ends local shells but keeps remote sessions untouched", () => {
    const { result } = setup();
    act(() => { result.current.boot({ startup: "restore" }); });
    const remote = JSON.stringify(result.current.tabs["dev-synapse"]);
    act(() => result.current.quitApp());
    expect(result.current.life).toBe("quit");
    act(() => result.current.launchApp());
    const local = result.current.tabs["local-home"]![0]!.panes[0]!;
    expect(local.lines.at(-1)!.t).toMatch(/ended when Tauminus quit/);
    expect(JSON.stringify(result.current.tabs["dev-synapse"])).toBe(remote);
  });
});
