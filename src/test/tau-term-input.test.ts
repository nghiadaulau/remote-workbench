// SPDX-FileCopyrightText: 2026 Tauminus contributors
// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { continues, inputRows, isLongCommand, lineCount, normalizePaste, onFirstLine, onLastLine } from "@/tau/term-input";

describe("terminal input", () => {
  it("grows one row per line up to the cap", () => {
    expect(inputRows("")).toBe(1);
    expect(inputRows("a\nb\nc")).toBe(3);
    expect(inputRows(Array(40).fill("x").join("\n"))).toBe(12);
  });
  it("browses history only from the first or last line", () => {
    const v = "for i in 1 2; do\n  echo $i\ndone";
    expect(onFirstLine(v, 3)).toBe(true);
    expect(onFirstLine(v, 20)).toBe(false);
    expect(onLastLine(v, v.length)).toBe(true);
    expect(onLastLine(v, 3)).toBe(false);
  });
  it("continues after a trailing backslash at the end only", () => {
    expect(continues("ls \\", 4)).toBe(true);
    expect(continues("ls \\  ", 6)).toBe(true);
    expect(continues("ls \\", 2)).toBe(false);
    expect(continues("ls", 2)).toBe(false);
  });
  it("keeps pasted lines and normalizes line endings", () => {
    expect(normalizePaste("a\r\nb\rc\n\td")).toBe("a\nb\nc\n\td");
  });
  it("folds multi-line and very long commands", () => {
    expect(isLongCommand("ls -la")).toBe(false);
    expect(isLongCommand("a\nb")).toBe(true);
    expect(isLongCommand("x".repeat(161))).toBe(true);
    expect(lineCount("a\nb\nc")).toBe(3);
  });
});

describe("shell highlight", () => {
  it("colours keywords, commands, strings, variables and operators and keeps every character", async () => {
    const { highlightShell } = await import("@/tau/term-input");
    const src = 'for i in $(seq 1 20); do\n  start=$(date +%s%N)\n  timeout 3 bash -c "x" 2>/dev/null \\\n    && echo "OK" || echo no # done\ndone';
    const toks = highlightShell(src);
    expect(toks.map((t) => t.t).join("")).toBe(src);
    const of = (c: string) => toks.filter((t) => t.c === c).map((t) => t.t.trim());
    expect(of("kw")).toEqual(expect.arrayContaining(["for", "in", "do", "done"]));
    expect(of("cmd")).toEqual(expect.arrayContaining(["seq", "date", "timeout", "echo"]));
    expect(of("str")).toEqual(expect.arrayContaining(['"x"', '"OK"']));
    expect(of("com")).toEqual(["# done"]);
    expect(toks.some((t) => t.c === "cmd" && t.t === "start=")).toBe(false);
  });
  it("finds the folder in common prompts", async () => {
    const { promptPlace } = await import("@/tau/term-input");
    expect(promptPlace("vinh@dev-box:~/synapse$")).toBe("~/synapse");
    expect(promptPlace("root@prod-web:/srv/storefront#")).toBe("/srv/storefront");
    expect(promptPlace("PS C:\\work\\tauminus>")).toBe("C:\\work\\tauminus");
    expect(promptPlace("$")).toBe("");
  });
  it("formats run time", async () => {
    const { runTime } = await import("@/tau/term-input");
    expect(runTime(66)).toBe("0.07s");
    expect(runTime(1400)).toBe("1.4s");
    expect(runTime(125_000)).toBe("2m 05s");
  });
});

describe("platform", () => {
  it("starts in macOS on Apple devices", async () => {
    const { detectPlatform } = await import("@/tau/store");
    expect(detectPlatform("MacIntel Mozilla/5.0 (Macintosh; Intel Mac OS X 14_5)")).toBe("mac");
    expect(detectPlatform("iPhone Mozilla/5.0 (iPhone; CPU iPhone OS 17_5)")).toBe("mac");
    expect(detectPlatform("Win32 Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("windows");
    expect(detectPlatform("Linux x86_64")).toBe("windows");
  });
});
