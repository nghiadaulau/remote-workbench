/**
 * Light syntax highlighting for the editor and diffs. One rule list per language, one left-to-right pass per line with
 * sticky regexes: O(line length) per line, no parser, no worker. Lines are cached by text, so typing re-highlights only
 * the lines that changed. Pure and tested.
 */
export type HKind = "kw" | "type" | "fn" | "str" | "num" | "com" | "const" | "prop" | "dec" | "op" | "head" | "tag" | "attr" | "var" | "txt";
export interface HTok { k: HKind; t: string }
type Rule = [HKind | ((m: RegExpExecArray, line: string, at: number) => HKind), RegExp];

const words = (s: string) => new RegExp(`\\b(?:${s.trim().split(/\s+/).join("|")})\\b`, "y");
const STR = /"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?|`(?:[^`\\]|\\.)*`?/y;
const NUM = /\b(?:0x[\da-fA-F_]+|\d[\d_]*(?:\.\d+)?(?:e[+-]?\d+)?)[a-z]*\b/y;
const OP = /[=!<>]=?=?|=>|->|&&|\|\||[+\-*/%^&|?:]/y;
/** An identifier: a function name when a "(" follows, a type when it starts with a capital letter. */
const ident = (types?: RegExp): Rule => [(m, line, at) => {
  const w = m[0]; if (types?.test(w)) return "type";
  if (line.slice(at + w.length).trimStart().startsWith("(")) return "fn";
  return /^[A-Z]/.test(w) ? "type" : "txt";
}, /[A-Za-z_$][\w$]*/y];

const TS: Rule[] = [
  ["com", /\/\/.*|\/\*.*?(?:\*\/|$)/y], ["str", STR], ["dec", /@[A-Za-z_]\w*/y],
  ["kw", words("import export from as default const let var function return if else for while do switch case break continue new class extends implements interface type enum namespace declare async await yield try catch finally throw typeof instanceof in of keyof readonly public private protected static abstract satisfies void delete")],
  ["const", words("true false null undefined this super NaN Infinity")],
  ["type", words("string number boolean any unknown never object bigint symbol Promise Record Array Map Set Partial Readonly")],
  ["num", NUM], ["prop", /(?<=\.)[A-Za-z_$][\w$]*/y], ident(), ["op", OP],
];
const PY: Rule[] = [
  ["com", /#.*/y], ["str", /[rbfu]{0,2}(?:"""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)*'?)/y], ["dec", /@[\w.]+/y],
  ["kw", words("def class return if elif else for while in not and or is import from as with try except finally raise pass break continue lambda yield global nonlocal async await assert del match case")],
  ["const", words("True False None self cls")],
  ["type", words("int float str bool list dict set tuple bytes object Any Optional")],
  ["num", NUM], ["prop", /(?<=\.)[A-Za-z_]\w*/y], ident(), ["op", OP],
];
const RS: Rule[] = [
  ["com", /\/\/.*|\/\*.*?(?:\*\/|$)/y], ["str", /b?"(?:[^"\\]|\\.)*"?|'(?:[^'\\]|\\.)'/y], ["dec", /#!?\[[^\]]*\]?/y],
  ["kw", words("fn let mut const static pub crate mod use struct enum impl trait for where if else match loop while in return break continue as ref move async await dyn unsafe extern type")],
  ["const", words("true false self Self None Some Ok Err")],
  ["type", words("u8 u16 u32 u64 usize i8 i16 i32 i64 isize f32 f64 bool char str String Vec Option Result Box")],
  ["fn", /[a-z_]\w*!/y], ["num", NUM], ident(), ["op", OP],
];
const GO: Rule[] = [
  ["com", /\/\/.*/y], ["str", STR],
  ["kw", words("package import func return if else for range switch case default var const type struct interface map chan go defer select break continue")],
  ["const", words("true false nil iota")], ["type", words("int int64 string bool error byte rune float64")],
  ["num", NUM], ident(), ["op", OP],
];
const SH: Rule[] = [
  ["com", /#.*/y], ["str", /"(?:[^"\\]|\\.)*"?|'[^']*'?/y], ["var", /\$\{[^}]*\}?|\$[\w@#?*!$-]/y],
  ["kw", words("if then else elif fi for while do done case esac function in return export local set unset source")],
  ["fn", /(?<=^\s*)[\w./-]+/y], ["attr", /\s-{1,2}[\w-]+/y], ["num", NUM], ["op", /\||&&|>>?|<|;/y],
];
const JSON_: Rule[] = [
  ["prop", /"(?:[^"\\]|\\.)*"(?=\s*:)/y], ["str", /"(?:[^"\\]|\\.)*"?/y], ["const", words("true false null")], ["num", /-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/y], ["op", /[{}[\],:]/y],
];
const YAML: Rule[] = [
  ["com", /#.*/y], ["prop", /(?<=^\s*(?:-\s+)?)[\w.-]+(?=\s*:)/y], ["str", /"(?:[^"\\]|\\.)*"?|'[^']*'?/y],
  ["const", words("true false null yes no on off")], ["num", NUM], ["op", /^\s*-|:|\|/y],
];
const TOML: Rule[] = [["com", /#.*/y], ["head", /^\s*\[[^\]]*\]/y], ["prop", /(?<=^\s*)[\w.-]+(?=\s*=)/y], ["str", STR], ["const", words("true false")], ["num", NUM], ["op", /=/y]];
const MD: Rule[] = [["head", /^#{1,6}\s.*/y], ["com", /^>\s.*/y], ["str", /`[^`]*`?/y], ["kw", /\*\*[^*]+\*\*|__[^_]+__/y], ["attr", /\[[^\]]*\]\([^)]*\)/y], ["op", /^\s*(?:[-*+]|\d+\.)\s/y]];
const CSS: Rule[] = [["com", /\/\*.*?(?:\*\/|$)/y], ["str", STR], ["prop", /[\w-]+(?=\s*:)/y], ["tag", /[.#]?[\w-]+(?=[^{};]*\{)/y], ["num", /-?\d+(?:\.\d+)?(?:px|rem|em|%|s|ms|vh|vw)?/y], ["var", /--[\w-]+/y], ["op", /[{}:;]/y]];
const ENV: Rule[] = [["com", /#.*/y], ["prop", /(?<=^\s*)[A-Z_][A-Z0-9_]*(?==)/y], ["op", /=/y], ["str", /.+/y]];
const INI: Rule[] = [["com", /[#;].*/y], ["head", /^\s*\[[^\]]*\]/y], ["prop", /(?<=^\s*)[\w.-]+(?=\s*=)/y], ["op", /=/y], ["str", STR]];
const MAKE: Rule[] = [["com", /#.*/y], ["fn", /^[\w.-]+(?=\s*:)/y], ["var", /\$\([^)]*\)?/y], ["op", /:/y]];

const BY_EXT: Record<string, Rule[]> = {
  ts: TS, tsx: TS, js: TS, jsx: TS, mjs: TS, cjs: TS, py: PY, rs: RS, go: GO, sh: SH, bash: SH, zsh: SH,
  json: JSON_, yaml: YAML, yml: YAML, toml: TOML, md: MD, css: CSS, env: ENV, conf: INI, ini: INI, gitconfig: INI, cfg: INI,
};
/** The rule list for a file name, or null for plain text. */
export function rulesFor(name: string): Rule[] | null {
  const base = name.split("/").pop() ?? name;
  if (base === "Makefile") return MAKE;
  if (/^\.env/.test(base)) return ENV;
  const e = base.includes(".") ? base.slice(base.lastIndexOf(".") + 1).toLowerCase() : "";
  return BY_EXT[e] ?? null;
}
/** Language label shown in the editor status bar. */
export function languageOf(name: string): string {
  const base = name.split("/").pop() ?? name; const e = base.includes(".") ? base.slice(base.lastIndexOf(".") + 1).toLowerCase() : "";
  if (base === "Makefile") return "Makefile"; if (/^\.env/.test(base)) return "Env";
  return ({ ts: "TypeScript", tsx: "TypeScript JSX", js: "JavaScript", jsx: "JavaScript JSX", mjs: "JavaScript", py: "Python", rs: "Rust", go: "Go", sh: "Shell", json: "JSON", yaml: "YAML", yml: "YAML", toml: "TOML", md: "Markdown", css: "CSS", conf: "Config", ini: "INI" } as Record<string, string>)[e] ?? "Plain text";
}

const cache = new Map<string, HTok[]>();
/** Tokens for one line. Adjacent plain text merges into one token. */
export function highlightLine(line: string, rules: Rule[] | null): HTok[] {
  if (!rules || !line) return [{ k: "txt", t: line }];
  const key = `${BY_KEY.get(rules) ?? "x"}\u0000${line}`;
  const hit = cache.get(key); if (hit) return hit;
  const out: HTok[] = []; let i = 0;
  const push = (k: HKind, t: string) => { const last = out[out.length - 1]; if (last && last.k === k && k === "txt") last.t += t; else out.push({ k, t }); };
  outer: while (i < line.length) {
    for (const [kind, re] of rules) {
      re.lastIndex = i; const m = re.exec(line);
      if (m && m[0].length) { push(typeof kind === "function" ? kind(m, line, i) : kind, m[0]); i += m[0].length; continue outer; }
    }
    push("txt", line[i]!); i++;
  }
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out;
}
const BY_KEY = new Map<Rule[], string>(Object.entries(BY_EXT).map(([k, v]) => [v, k] as [Rule[], string]).concat([[MAKE, "make"], [ENV, "env"]]));

/** Auto-indent for Enter: keeps the line's indent, adds one level after an opener, and splits a bracket pair. */
export function enterIndent(text: string, at: number, unit: string, lang: string): { insert: string; caret: number } {
  const lineStart = text.lastIndexOf("\n", at - 1) + 1; const line = text.slice(lineStart, at);
  const indent = /^[\t ]*/.exec(line)![0]; const before = line.trimEnd(); const after = text[at] ?? "";
  const opens = /[{([]$/.test(before) || (lang === "Python" && /:$/.test(before)) || (lang === "YAML" && /:$/.test(before));
  const pair = /[{([]$/.test(before) && /^[})\]]/.test(after);
  if (pair) return { insert: `\n${indent}${unit}\n${indent}`, caret: 1 + indent.length + unit.length };
  const ins = `\n${indent}${opens ? unit : ""}`; return { insert: ins, caret: ins.length };
}
