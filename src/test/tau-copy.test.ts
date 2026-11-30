import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dedupeTabNames } from "@/tau/projects-logic";

const dir = join(__dirname, "../tau");

describe("copy rules", () => {
  it("no UI string in src/tau uses a middle dot as a connector", () => {
    const hits: string[] = [];
    for (const f of readdirSync(dir).filter((x) => /\.(ts|tsx)$/.test(x))) {
      readFileSync(join(dir, f), "utf8").split("\n").forEach((l, i) => { if (l.includes(" · ")) hits.push(`${f}:${i + 1}`); });
    }
    expect(hits).toEqual([]);
  });
  it("duplicate tab names get (2), (3) like terminals", () => {
    const out = dedupeTabNames([{ name: "pwsh" }, { name: "pwsh" }, { name: "bash" }, { name: "pwsh" }]);
    expect(out.map((t) => t.name)).toEqual(["pwsh", "pwsh (2)", "bash", "pwsh (3)"]);
  });
});

import { addedMsg, savedMsg } from "@/tau/addhost-logic";
describe("names keep their case", () => {
  it("a lowercase host name is never capitalised", () => {
    expect(savedMsg("gpu-lab")).toBe("Saved gpu-lab. Connect to run preflight.");
    expect(addedMsg("gpu-lab", "bash")).toBe("Added gpu-lab. Default terminal is bash.");
  });
});

import { plural } from "@/tau/copy";
describe("plural", () => {
  it("pluralises counts", () => {
    expect(plural(1, "file")).toBe("1 file");
    expect(plural(2, "file")).toBe("2 files");
    expect(plural(0, "tunnel")).toBe("0 tunnels");
    expect(plural(1, "host offline", "hosts offline")).toBe("1 host offline");
  });
});
