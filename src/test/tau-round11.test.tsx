import { describe, expect, it } from "vitest";
import { canCancel, resolveCancel } from "@/tau/agents";
import { initialDiscovered } from "@/tau/data";

describe("agent cancel", () => {
  it("only offers cancel while the task may still run", () => {
    expect(canCancel("working")).toBe(true);
    expect(canCancel("needs-input")).toBe(true);
    expect(canCancel("cancelling")).toBe(false);
    expect(canCancel("completed")).toBe(false);
    expect(canCancel("failed")).toBe(false);
    expect(canCancel("unknown")).toBe(false);
  });
  it("becomes Cancelled only when confirmed", () => {
    expect(resolveCancel("working", true).status).toBe("cancelled");
  });
  it("returns to the previous status with a reason when not confirmed", () => {
    const r = resolveCancel("needs-input", false, "no ack");
    expect(r.status).toBe("needs-input");
    expect(r.cause).toContain("no ack");
  });
});

describe("tmux windows", () => {
  it("keeps every window of a session with more than four", () => {
    const ops = initialDiscovered().find((s) => s.name === "ops")!;
    expect(ops.windows.length).toBe(6);
  });
});
