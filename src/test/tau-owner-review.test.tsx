import { describe, expect, it } from "vitest";
import { githubOwner } from "@/tau/parts";
import { projects as PROJECTS } from "@/tau/data";
import { AGENT_LOGOS } from "@/tau/agent-logos";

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
  it("agents without an official mark fall back to the terminal icon", () => {
    expect(AGENT_LOGOS["Codex"]).toBeUndefined();
    expect(AGENT_LOGOS["Claude Code"]).toBeTruthy();
  });
});
