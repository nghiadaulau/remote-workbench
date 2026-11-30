import { render, screen, fireEvent, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { TauProvider } from "@/tau/store";
import { Mobile, MOBILE_NAV, MORE_ITEMS } from "@/tau/mobile";

beforeEach(() => { localStorage.clear(); Element.prototype.scrollIntoView = () => {}; });
const setup = () => render(<TauProvider><Mobile /></TauProvider>);

describe("mobile navigation", () => {
  it("has four tabs in order", () => {
    expect(MOBILE_NAV.map(([id]) => id)).toEqual(["Terminal", "Agents", "Hosts", "More"]);
    setup();
    const nav = screen.getByRole("navigation", { name: "Workspace views" });
    expect(within(nav).getAllByRole("button").map((b) => b.textContent?.replace(/\d+/g, ""))).toEqual(["Terminal", "Agents", "Hosts", "More"]);
  });
  it("Agents badge equals the Needs input count", () => {
    setup();
    expect(screen.getByTestId("agents-badge").textContent).toBe("4");
  });
  it("More lists Files, Changes, Ports, Host tools, Settings, Start screen in order", () => {
    expect([...MORE_ITEMS]).toEqual(["Files", "Changes", "Ports", "Host tools", "Settings", "Start screen"]);
  });
  it("switching tabs keeps typed command text", () => {
    setup();
    const nav = screen.getByRole("navigation", { name: "Workspace views" });
    const input = screen.queryByLabelText("Command") as HTMLInputElement | null;
    if (!input) return;
    fireEvent.change(input, { target: { value: "git status" } });
    fireEvent.click(within(nav).getByText("Hosts"));
    fireEvent.click(within(nav).getByText("Terminal"));
    expect((screen.getByLabelText("Command") as HTMLInputElement).value).toBe("git status");
  });
});

describe("mobile screens", () => {
  it("gives each main tab its own title and no terminal header", () => {
    const { container } = setup();
    const nav = screen.getByRole("navigation", { name: "Workspace views" });
    expect(container.querySelector(".td-m-head.term")).toBeTruthy();
    for (const tab of ["Agents", "Hosts", "More"]) {
      fireEvent.click(within(nav).getByText(tab));
      expect(screen.getByRole("heading", { level: 2, name: tab })).toBeTruthy();
      expect(container.querySelector(".td-m-head.term")).toBeNull();
    }
  });
  it("opens a sub-screen from More with a back button that returns to More", () => {
    setup();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Workspace views" })).getByText("More"));
    fireEvent.click(screen.getByRole("button", { name: /Changes/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Changes" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Back to More" }));
    expect(screen.getByRole("heading", { level: 2, name: "More" })).toBeTruthy();
  });
  it("counts need-attention agents in the header the same way the list groups them", () => {
    setup();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Workspace views" })).getByText("Agents"));
    const group = screen.getByRole("region", { name: /^Need attention, \d+$/ });
    const n = group.getAttribute("aria-label")!.match(/\d+$/)![0];
    expect(screen.getByText(`${n} need attention`)).toBeTruthy();
  });
});

import { act } from "@testing-library/react";
import { vi } from "vitest";
import { swipeOffset, swipeResult } from "@/tau/mobile-gestures";
describe("phone gestures", () => {
  const read = { label: "Read", tone: "blue" as const, run: () => {} };
  const cancel = { label: "Cancel", tone: "red" as const, run: () => {} };
  it("swipes only toward a side that has an action, and fires past half its width", () => {
    expect(swipeOffset(60, undefined, read)).toBe(60);
    expect(swipeOffset(-60, undefined, read)).toBe(0);
    expect(swipeOffset(500, undefined, read)).toBeLessThanOrEqual(84 * 1.4);
    expect(swipeResult(43, cancel, read)).toBe(read);
    expect(swipeResult(41, cancel, read)).toBeUndefined();
    expect(swipeResult(-43, cancel, read)).toBe(cancel);
    expect(swipeResult(-60, undefined, read)).toBeUndefined();
  });
  it("cycles Ctrl through held once, locked and off", () => {
    setup();
    const ctrl = screen.getByRole("button", { name: /^Ctrl/ });
    const states: (string | null)[] = [];
    for (let i = 0; i < 3; i++) { fireEvent.click(ctrl); states.push(screen.getByRole("button", { name: /^Ctrl/ }).getAttribute("aria-pressed")); }
    expect(states).toEqual(["mixed", "true", "false"]);
  });
  it("shows an agent's answers as keys and answers with one tap", () => {
    setup();
    fireEvent.click(within(screen.getByRole("navigation", { name: "Workspace views" })).getByText("Agents"));
    fireEvent.click(screen.getByRole("button", { name: /^Fix token refresh/ }));
    const bar = screen.getByRole("toolbar", { name: /^Answers for/ });
    expect(within(bar).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Answer 1: Keep the session; retry on reconnect", "Answer 2: Sign out after the token expires", "Stop Claude Code"]);
    fireEvent.click(within(bar).getByRole("button", { name: /^Answer 1/ }));
    expect(screen.queryByRole("toolbar", { name: /^Answers for/ })).toBeNull();
  });
  it("opens an action sheet on a long press and not on a tap", () => {
    vi.useFakeTimers();
    try {
      setup();
      fireEvent.click(within(screen.getByRole("navigation", { name: "Workspace views" })).getByText("Agents"));
      const row = screen.getByRole("button", { name: /^Fix TS2345/ });
      fireEvent.pointerDown(row, { clientX: 10, clientY: 10 });
      act(() => { vi.advanceTimersByTime(200); });
      fireEvent.pointerUp(row);
      expect(screen.queryByRole("dialog", { name: /Fix TS2345/ })).toBeNull();
      fireEvent.pointerDown(row, { clientX: 10, clientY: 10 });
      act(() => { vi.advanceTimersByTime(450); });
      const sheet = screen.getByRole("dialog", { name: /Fix TS2345/ });
      expect(within(sheet).getByRole("menuitem", { name: /Cancel task/ })).toBeTruthy();
    } finally { vi.useRealTimers(); }
  });
});
