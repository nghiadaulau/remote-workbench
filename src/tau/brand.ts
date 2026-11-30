/**
 * Vendor marks for agent CLIs, host operating systems and Git forges, vendored unmodified in public/logos.
 * They are their owners' trademarks, used only to identify which CLI, system or forge a row refers to.
 *
 * Sources:
 * - Claude, Codex, Hermes Agent, Cursor: @lobehub/icons-static-svg 1.107.0 (MIT), redrawn from vendor brand kits.
 * - OpenCode: opencode.ai/favicon.svg. oh-my-pi: omp.sh/favicon.svg. Pi: pi.dev/logo-auto.svg.
 * - Ubuntu, Debian, Alpine, Apple, Raspberry Pi, GitHub, GitLab, Bitbucket: simple-icons 16.39.0 (CC0), brand hex from the same package.
 * - Windows: the four-pane Windows mark in #0078D4.
 *
 * A mark with `mono` is a single-colour path drawn through a CSS mask, so it takes `color` (a brand hex) or the
 * text colour. `dark` replaces the colour on the dark theme when the brand hex is too dark to read there.
 */
export interface Mark { src: string; label: string; mono?: boolean; color?: string; dark?: string }

const m = (file: string, label: string, extra: Partial<Mark> = {}): Mark => ({ src: `/logos/${file}.svg`, label, ...extra });

export const AGENT_MARKS: Record<string, Mark> = {
  "Claude Code": m("claude", "Claude Code"),
  Codex: m("codex", "Codex"),
  OpenCode: m("opencode", "OpenCode"),
  Hermes: m("hermes", "Hermes Agent", { mono: true }),
  "oh-my-pi": m("omp", "oh-my-pi"),
  Pi: m("pi", "Pi"),
  Cursor: m("cursor", "Cursor", { mono: true }),
};

const OS_MARKS: [RegExp, Mark][] = [
  [/^windows/i, m("windows", "Windows")],
  [/^macos|^mac os|^os x/i, m("apple", "macOS", { mono: true })],
  [/^ubuntu/i, m("ubuntu", "Ubuntu", { mono: true, color: "#E95420" })],
  [/^debian/i, m("debian", "Debian", { mono: true, color: "#A81D33", dark: "currentColor" })],
  [/^alpine/i, m("alpinelinux", "Alpine Linux", { mono: true, color: "#0D597F", dark: "currentColor" })],
  [/^raspberry pi/i, m("raspberrypi", "Raspberry Pi OS", { mono: true, color: "#A22846", dark: "currentColor" })],
];

/** The mark for a host's operating system, or undefined when the OS is not one we carry a mark for. */
export const osMark = (os?: string): Mark | undefined => (os ? OS_MARKS.find(([re]) => re.test(os.trim()))?.[1] : undefined);

const FORGES: [RegExp, Mark][] = [
  [/(^|[@/.])github\.com[/:]/i, m("github", "GitHub", { mono: true })],
  [/(^|[@/.])gitlab\.(com|[a-z0-9.-]+)[/:]|^gitlab\./i, m("gitlab", "GitLab", { mono: true, color: "#FC6D26" })],
  [/(^|[@/.])bitbucket\.org[/:]/i, m("bitbucket", "Bitbucket", { mono: true, color: "#0052CC", dark: "currentColor" })],
];

/** The forge mark for a Git remote such as github.com/owner/repo or git@gitlab.com:team/app.git. */
export const forgeMark = (remote?: string): Mark | undefined => (remote ? FORGES.find(([re]) => re.test(remote))?.[1] : undefined);
