import { describe, expect, it } from "vitest";
import { AGENT_GROUPS, groupSessions } from "../tau/agents-ui";

describe("Agents groups", () => {
  it("orders Need attention → In progress → Completed → Idle", () => {
    expect(AGENT_GROUPS.map((g) => g.label)).toEqual(["Need attention", "In progress", "Completed", "Idle"]);
  });
  it("puts each status in its group", () => {
    const g = groupSessions([{ status: "needs-input" }, { status: "working" }, { status: "completed" }, { status: "idle" }] as const);
    expect(g.map((x) => x.rows.map((r) => r.status))).toEqual([["needs-input"], ["working"], ["completed"], ["idle"]]);
  });
});
