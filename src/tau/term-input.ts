// SPDX-FileCopyrightText: 2026 Tauminus contributors
// SPDX-License-Identifier: GPL-3.0-or-later
/** Terminal input rules: multi-line paste, continuation lines, history keys, and when an echoed command folds into a block. */

/** Rows the input shows: one per line, capped; longer input scrolls inside. */
export const inputRows = (val: string, max = 12) => Math.min(max, Math.max(1, val.split("\n").length));

/** Up and Down browse history only from the first or last line of the input, so they move the caret inside a multi-line command. */
export const onFirstLine = (val: string, caret: number) => !val.slice(0, caret).includes("\n");
export const onLastLine = (val: string, caret: number) => !val.slice(caret).includes("\n");

/** Enter after a trailing backslash continues the command on a new line, as a shell does. */
export const continues = (val: string, caret: number) => caret === val.length && /\\[ \t]*$/.test(val);

/** Pasted text keeps its lines. CRLF and lone CR become LF; tabs stay. */
export const normalizePaste = (text: string) => text.replace(/\r\n?/g, "\n");

/** An echoed command folds into a scrollable block when it has more than one line or is longer than `width` characters. */
export const isLongCommand = (cmd: string, width = 160) => cmd.includes("\n") || cmd.length > width;
export const lineCount = (cmd: string) => cmd.split("\n").length;

export type Tok = { t: string; c?: "kw" | "cmd" | "str" | "var" | "op" | "num" | "com" | "flag" };
const KW = new Set(["for", "in", "do", "done", "if", "then", "else", "elif", "fi", "while", "until", "case", "esac", "function", "select", "time"]);
const CMD_AFTER = new Set(["do", "then", "else", "elif", "while", "until", "if", "time"]);
/**
 * Shell syntax colours for the input and for commands that ran. One pass, O(n) in the text length.
 * A word is a command at the start of a line, after `;`, `&&`, `||`, `|`, `(` or `$(`, or after a keyword that starts a body.
 */
export function highlightShell(src: string): Tok[] {
  const out: Tok[] = []; let i = 0; let cmdNext = true;
  const push = (t: string, c?: Tok["c"]) => { if (!t) return; const last = out[out.length - 1]; if (last && last.c === c) last.t += t; else out.push(c ? { t, c } : { t }); };
  while (i < src.length) {
    const ch = src[i]!; const rest = src.slice(i);
    if (ch === "\n") { push("\n"); i++; cmdNext = true; continue; }
    if (ch === " " || ch === "\t") { const m = /^[ \t]+/.exec(rest)![0]; push(m); i += m.length; continue; }
    if (ch === "#" && (i === 0 || /\s/.test(src[i - 1]!))) { const m = /^#[^\n]*/.exec(rest)![0]; push(m, "com"); i += m.length; continue; }
    if (ch === '"' || ch === "'") { let j = i + 1; while (j < src.length && src[j] !== ch) { if (src[j] === "\\" && ch === '"') j++; j++; } push(src.slice(i, j + 1), "str"); i = j + 1; cmdNext = false; continue; }
    const op = /^(\$\(\(|\$\(|&&|\|\||[|;()&]|\d?>>?|<|\\(?=\n|$))/.exec(rest);
    if (op) { push(op[0], "op"); i += op[0].length; if (/^(\$\(\(?|&&|\|\||[|;(&])$/.test(op[0])) cmdNext = true; continue; }
    if (ch === "$") { const m = /^\$(\{[^}]*\}|[A-Za-z_][A-Za-z0-9_]*|[0-9@#?*!$-])?/.exec(rest)![0]; push(m, "var"); i += m.length; cmdNext = false; continue; }
    const w = /^[^\s"'$|;&()<>#\\]+|^\\./.exec(rest)?.[0] ?? ch;
    if (KW.has(w) && (cmdNext || w === "in" || w === "do" || w === "done" || w === "fi" || w === "then")) { push(w, "kw"); cmdNext = CMD_AFTER.has(w); }
    else if (cmdNext && !/=/.test(w)) { push(w, "cmd"); cmdNext = false; }
    else if (/^-/.test(w)) push(w, "flag");
    else if (/^\d+(\.\d+)?$/.test(w)) push(w, "num");
    else push(w);
    i += w.length;
  }
  return out;
}

/** The folder part of a prompt line: `vinh@dev-box:~/synapse$` → `~/synapse`, `PS C:\work>` → `C:\work`. */
export function promptPlace(prompt: string): string {
  const p = prompt.trim();
  const ps = /^PS (.*)>$/.exec(p); if (ps) return ps[1]!;
  const ssh = /^\S+@\S+?:(.*?)[$#]$/.exec(p); if (ssh) return ssh[1]!;
  const cmd = /^([A-Za-z]:\\.*)>$/.exec(p); if (cmd) return cmd[1]!;
  return p.replace(/[$#>]$/, "").trim();
}

/** Run time as the block header shows it: `0.07s`, `1.4s`, `2m 05s`. */
export function runTime(ms: number): string {
  if (ms < 1000) return `${(ms / 1000).toFixed(2)}s`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const m = Math.floor(ms / 60_000), s = Math.round((ms % 60_000) / 1000);
  return `${m}m ${String(s).padStart(2, "0")}s`;
}
