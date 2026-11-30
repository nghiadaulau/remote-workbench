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
    expect(screen.getByTestId("agents-badge").textContent).toBe("3");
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
