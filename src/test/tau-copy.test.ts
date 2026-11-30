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
