import { describe, expect, it } from "vitest";
import { act, render } from "@testing-library/react";
import { TauProvider, matchShortcut, useTau } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import { comboFromEvent } from "@/tau/settings-logic";

(globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
Element.prototype.scrollIntoView = function () {};
(globalThis as unknown as { DOMRect: unknown }).DOMRect = class { constructor(public x = 0, public y = 0, public width = 0, public height = 0) {} get left() { return this.x; } get top() { return this.y; } get right() { return this.x + this.width; } get bottom() { return this.y + this.height; } static fromRect(r: { x?: number; y?: number; width?: number; height?: number } = {}) { return new (globalThis as never as { DOMRect: new (...a: number[]) => unknown }).DOMRect(r.x ?? 0, r.y ?? 0, r.width ?? 0, r.height ?? 0); } };
HTMLCanvasElement.prototype.getContext = (() => null) as never;

let tau: ReturnType<typeof useTau> | null = null;
function Probe() { tau = useTau(); return null; }

describe("real KeyboardEvent", () => {
  it("matchShortcut reads prototype getters", () => {
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true }), "windows")).toBe("palette");
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "p", metaKey: true, shiftKey: true }), "mac")).toBe("palette");
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "H", ctrlKey: true, shiftKey: true }), "windows")).toBe("nav");
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "T", ctrlKey: true, shiftKey: true }), "windows")).toBe("newTerminal");
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "t", metaKey: true }), "mac")).toBe("newTerminal");
    // Plain Ctrl+letter stays with the terminal.
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "k", ctrlKey: true }), "windows")).toBeNull();
    expect(matchShortcut(new KeyboardEvent("keydown", { key: "b", ctrlKey: true }), "windows")).toBeNull();
    expect(comboFromEvent({ key: undefined as unknown as string, ctrlKey: true, metaKey: false, shiftKey: false }, "windows")).toBe("");
  });
  it("Ctrl+Shift+P through the desktop handler opens the palette", () => {
    render(<TauProvider><Probe /><Desktop /></TauProvider>);
    act(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "P", ctrlKey: true, shiftKey: true })); });
    expect(tau!.palette).toBe(true);
  });
});
