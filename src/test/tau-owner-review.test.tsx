import { describe, expect, it } from "vitest";
import { githubOwner } from "@/tau/parts";
import { projects as PROJECTS } from "@/tau/data";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { render } from "@testing-library/react";
import { AGENTS, hosts as HOSTS } from "@/tau/data";
import { AGENT_MARKS, forgeMark, osMark } from "@/tau/brand";
import { AgentIcon } from "@/tau/icons";

describe("repository avatars", () => {
  it("reads the GitHub owner only from github.com remotes", () => {
    expect(githubOwner("github.com/KKloudTarus/tauminus")).toBe("KKloudTarus");
    expect(githubOwner("git@github.com:nghiadaulau/dotfiles.git")).toBe("nghiadaulau");
    expect(githubOwner("gitlab.internal/team/app")).toBeUndefined();
    expect(githubOwner(undefined)).toBeUndefined();
  });
  it("mock projects carry the owner's remotes", () => {
    expect(PROJECTS.find((p) => p.id === "local-tauminus")?.remote).toBe("github.com/KKloudTarus/tauminus");
    expect(PROJECTS.find((p) => p.name === "dotfiles")?.remote).toBe("github.com/nghiadaulau/dotfiles");
  });
  it("every agent in the mock carries its vendor mark, and every mark file exists", () => {
    for (const a of AGENTS) expect(AGENT_MARKS[a], a).toBeTruthy();
    for (const m of Object.values(AGENT_MARKS)) expect(existsSync(join("public", m.src)), m.src).toBe(true);
  });
  it("maps each mock host's OS to a mark", () => {
    for (const h of HOSTS) expect(osMark(h.os), h.os).toBeTruthy();
    expect(osMark("Ubuntu 24.04")?.label).toBe("Ubuntu");
    expect(osMark("Raspberry Pi OS 12")?.label).toBe("Raspberry Pi OS");
    expect(osMark("macOS 15.1")?.label).toBe("macOS");
    expect(osMark("Plan 9")).toBeUndefined();
  });
  it("maps Git remotes to their forge", () => {
    expect(forgeMark("github.com/KKloudTarus/tauminus")?.label).toBe("GitHub");
    expect(forgeMark("git@gitlab.com:team/app.git")?.label).toBe("GitLab");
    expect(forgeMark("gitlab.internal/team/app")?.label).toBe("GitLab");
    expect(forgeMark("bitbucket.org/team/app")?.label).toBe("Bitbucket");
    expect(forgeMark("git.example.com/team/app")).toBeUndefined();
    expect(forgeMark(undefined)).toBeUndefined();
  });
  it("draws colour marks as images and single-colour marks through a mask", () => {
    const { container: c1 } = render(<AgentIcon agent="Claude Code" />);
    expect(c1.querySelector("img")?.getAttribute("src")).toBe("/logos/claude.svg");
    const { container: c2 } = render(<AgentIcon agent="Cursor" />);
    expect(c2.querySelector(".td-mark-mono")).toBeTruthy();
    const { container: c3 } = render(<AgentIcon agent="Unlisted CLI" />);
    expect(c3.querySelector("img, .td-mark-mono")).toBeNull();
  });
});

import { hostSections } from "@/tau/parts";
describe("sidebar sections", () => {
  it("puts This computer first, then remote hosts by group in first-seen order", () => {
    const secs = hostSections(HOSTS);
    expect(secs[0]).toMatchObject({ id: "local" });
    expect(secs[0]!.label).toBeUndefined();
    expect(secs[0]!.hosts.map((h) => h.name)).toEqual(["This computer"]);
    expect(secs.map((s) => s.label)).toEqual([undefined, "Development", "Production", "Edge", "Home lab"]);
    expect(secs.flatMap((s) => s.hosts).length).toBe(HOSTS.length);
  });
  it("marks a section production when any of its hosts is production", () => {
    const secs = hostSections(HOSTS);
    expect(secs.find((s) => s.label === "Production")?.production).toBe(true);
    expect(secs.find((s) => s.label === "Development")?.production).toBe(false);
  });
  it("gives ungrouped remote hosts no heading, so a user without groups sees a flat list", () => {
    const { group: _g, ...rest } = HOSTS[1]!; const h = { ...rest, id: "x" };
    expect(hostSections([HOSTS[0]!, h]).map((s) => s.label)).toEqual([undefined, undefined]);
  });
});
