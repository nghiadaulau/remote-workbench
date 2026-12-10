// SPDX-FileCopyrightText: 2026 Tauminus contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import type { Host, HostTag, TagColor } from "./data";

export const TAG_COLORS: TagColor[] = ["neutral", "red", "amber", "green", "blue", "purple"];
export const TAG_COLOR_NAME: Record<TagColor, string> = { neutral: "Neutral", red: "Red", amber: "Amber", green: "Green", blue: "Blue", purple: "Purple" };
export const TAG_MAX = 12;

/** The tag a host row shows. `null` means the user removed it; no value means the default for the host. */
export function hostTag(h: Pick<Host, "env" | "tag">): HostTag | null {
  if (h.tag !== undefined) return h.tag;
  return h.env === "production" ? { label: "prod", color: "neutral" } : null;
}

/** Tag text: trimmed, at most 12 characters, letters, digits, dot, dash and underscore. Empty removes the tag. */
export function tagLabelError(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.length > TAG_MAX) return `Use ${TAG_MAX} characters or fewer`;
  if (!/^[\p{L}\p{N}._-]+$/u.test(v)) return "Use letters, digits, dots, dashes or underscores";
  return null;
}
