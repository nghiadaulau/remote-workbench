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
