// SPDX-FileCopyrightText: 2026 Tauminus contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { hostTag, tagLabelError } from "@/tau/host-tag";

describe("host tag", () => {
  it("shows a quiet prod tag on production hosts by default", () => {
    expect(hostTag({ env: "production" })).toEqual({ label: "prod", color: "neutral" });
    expect(hostTag({})).toBeNull();
  });
  it("uses the user's tag, and null removes it even on production", () => {
    expect(hostTag({ env: "production", tag: { label: "live", color: "red" } })).toEqual({ label: "live", color: "red" });
    expect(hostTag({ env: "production", tag: null })).toBeNull();
    expect(hostTag({ tag: { label: "lab", color: "green" } })).toEqual({ label: "lab", color: "green" });
  });
  it("checks the label", () => {
    expect(tagLabelError("")).toBeNull();
    expect(tagLabelError(" staging ")).toBeNull();
    expect(tagLabelError("thử-nghiệm")).toBeNull();
    expect(tagLabelError("a".repeat(13))).toBe("Use 12 characters or fewer");
    expect(tagLabelError("two words")).toBe("Use letters, digits, dots, dashes or underscores");
  });
});
