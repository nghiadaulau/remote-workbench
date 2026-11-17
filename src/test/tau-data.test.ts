import { describe, expect, it } from "vitest";
import { changes, hosts, initialTabs, ports, projects } from "@/tau/data";

describe("Tauminus mock data", () => {
  it("has exactly one local host, This computer, with no SSH address", () => {
    const local = hosts.filter((h) => h.kind === "local");
    expect(local).toHaveLength(1);
    expect(local[0]!.name).toBe("This computer");
    expect(local[0]!.addr).toBe("");
    expect(hosts.filter((h) => h.kind === "ssh").every((h) => h.addr)).toBe(true);
  });
  it("links every project, tab, change and port to real ids", () => {
    const hid = new Set(hosts.map((h) => h.id)), pid = new Set(projects.map((p) => p.id));
    projects.forEach((p) => expect(hid.has(p.hostId)).toBe(true));
    const tabs = initialTabs();
    Object.entries(tabs).forEach(([k, ts]) => { expect(pid.has(k)).toBe(true); ts.forEach((t) => expect(t.projectId).toBe(k)); });
    Object.keys(changes).forEach((k) => expect(pid.has(k)).toBe(true));
    ports.forEach((p) => expect(pid.has(p.projectId)).toBe(true));
  });
  it("starts the local home project with one shell tab in the home folder", () => {
    const home = initialTabs()["local-home"]!;
    expect(home).toHaveLength(1);
    expect(home[0]!.type).toBe("terminal");
  });
});
