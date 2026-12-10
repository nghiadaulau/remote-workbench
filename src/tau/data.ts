import type { Job, Tunnel, Vault, Identity } from "./hosttools-logic";
/** Tauminus mock data. Linked by ids: Host → Project → Tab → Pane. No backend. */
import type { AgentSession, AgentStatus, InputKind, Result, StatusSource } from "./agents";
import type { DiscoveredSession, HostInventory, ProjectSource, SessionRuntime } from "./discovery";

export type HostStatus = "connecting" | "connected" | "reconnecting" | "attention" | "offline" | "disabled";
export type Runtime = "tmux" | "herdr" | "ssh" | "local";
export interface Host {
  id: string; name: string; kind: "local" | "ssh"; os: string; user: string; addr: string;
  shells: string[]; defaultShell: string; agents: string[]; runtime: Runtime;
  status: HostStatus; env?: "production"; home: string; group?: string;
  /** Label shown after the host name. Production hosts show "prod" in a quiet colour until the user sets their own. */
  tag?: HostTag | null | undefined;
  /** Last time seen connected and the persistent session it had, for honest offline copy. */
  lastSeen?: string; lastSession?: string;
  /** Reconnecting: attempt count and next try. Needs attention / Unreachable: why. */
  attempt?: number; nextTry?: string; reason?: string;
}
export interface Project { id: string; hostId: string; name: string; path: string; /** Git remote, e.g. github.com/owner/repo. */ remote?: string; branch?: string; preview?: "healthy" | "building" | "failed"; source?: ProjectSource;
  /** Herdr space this project was loaded from (source "herdr"). */
  herdrSpace?: string }

/** `share` is the divider Tauminus writes into a pane's output when sharing starts or ends. */
export type LineKind = "out" | "ok" | "err" | "muted" | "prompt" | "user" | "title" | "rule";
/** `cmd` is set on the prompt line of a command that ran: `t` holds the prompt, `cmd` the command as typed or pasted. */
export type TagColor = "neutral" | "red" | "amber" | "green" | "blue" | "purple";
export interface HostTag { label: string; color: TagColor }
export interface Line { k: LineKind; t: string; cmd?: string; ms?: number }
export interface Question { text: string; options: string[]; /** Tool call the first option would run (agent permission requests). */ command?: string }
export type PaneStatus = "needs-input" | "working" | "done" | "passed" | "failed" | "connected" | "running";
export interface Pane { id: string; title: string; kind: "shell" | "agent"; shell?: string; agent?: string; status: PaneStatus; lines: Line[]; question?: Question;
  /** Agent panes only: reported task status and session metadata. */
  cwd?: string; agentStatus?: AgentStatus; sessionId?: string; task?: string; since?: string; started?: number; cause?: string; inputKind?: InputKind; result?: Result; source?: StatusSource; mode?: "supervised" | "full" }
export type TabType = "terminal" | "agent" | "preview" | "settings" | "diff" | "file";
/** How a tab arranges its panes. "rows" (Stacked) and "cols" (Side by Side) are the original values; "grid" is 2 by 2 and
 * "main" is one large pane on the left with the rest stacked on the right. */
export type PaneLayout = "rows" | "cols" | "grid" | "main";
export interface Tab { id: string; projectId: string; type: TabType; name: string; panes: Pane[]; layout: PaneLayout; runtime?: SessionRuntime; discoveredKey?: string;
  /** Where the tab came from: loaded from Herdr, a tmux session opened in the project, or a plain Tauminus terminal. */
  origin?: "herdr" | "tmux" | "plain";
  /** Diff tabs: the project-relative file. File tabs: the project-relative file open in the editor. */
  diffFile?: string; filePath?: string;
  /** Preview file tab: a single click in the tree opened it and the next single click reuses it. Editing, pinning or a double click keeps it. */
  transient?: boolean;
  /** tmux windows when there are more than fit as panes; the tab shows one at a time with a switcher. */
  windows?: { index: number; name: string; cwd?: string }[]; activeWindow?: number;
  /** Pinned tabs sit first in the strip, hide their close button and are skipped by bulk closes. */
  pinned?: boolean }

export const AGENTS = ["Claude Code", "Codex", "OpenCode", "Hermes", "oh-my-pi", "Pi", "Cursor"] as const;
export const AGENT_CMD: Record<string, string> = { "Claude Code": "claude", Codex: "codex", OpenCode: "opencode", Hermes: "hermes", "oh-my-pi": "omp", Pi: "pi", Cursor: "agent" };
export const shellLabel = (s: string) => (s === "pwsh" ? "PowerShell" : s);

export const LOCAL_ID = "local";
export const HOME_PROJECT = "local-home";

export const hosts: Host[] = [
  { id: LOCAL_ID, name: "This computer", kind: "local", os: "Windows 11", user: "vinh", addr: "", shells: ["pwsh", "cmd", "bash"], defaultShell: "pwsh", agents: ["Claude Code", "Codex", "OpenCode"], runtime: "local", status: "connected", home: "C:\\Users\\vinh" },
  { id: "dev-box", name: "dev-box", kind: "ssh", os: "Ubuntu 24.04", user: "vinh", addr: "10.24.0.8", shells: ["bash", "zsh", "pwsh"], defaultShell: "bash", agents: ["Claude Code", "Codex", "OpenCode", "Hermes", "oh-my-pi"], runtime: "tmux", status: "connected", home: "/home/vinh", group: "Development" },
  { id: "gpu-lab", name: "gpu-lab", kind: "ssh", os: "Ubuntu 22.04", user: "vinh", addr: "gpu.internal", shells: ["bash", "zsh"], defaultShell: "bash", agents: ["Codex", "OpenCode"], runtime: "herdr", status: "connected", home: "/home/vinh", group: "Development" },
  { id: "prod-web", name: "prod-web", kind: "ssh", os: "Debian 12", user: "deploy", addr: "prod-web-1.internal", shells: ["bash"], defaultShell: "bash", agents: ["Claude Code"], runtime: "tmux", status: "connected", env: "production", home: "/home/deploy", group: "Production" },
  { id: "ci-runner-02", name: "ci-runner-02", kind: "ssh", os: "Ubuntu 22.04", user: "ci", addr: "10.24.3.12", shells: ["bash"], defaultShell: "bash", agents: ["Codex"], runtime: "ssh", status: "connected", home: "/home/ci", group: "Development" },
  { id: "db-replica", name: "db-replica", kind: "ssh", os: "Debian 12", user: "postgres", addr: "db-replica-1.internal", shells: ["bash"], defaultShell: "bash", agents: [], runtime: "tmux", status: "connected", env: "production", home: "/var/lib/postgresql", group: "Production" },
  { id: "edge-ams-1", name: "edge-ams-1", kind: "ssh", os: "Alpine 3.20", user: "ops", addr: "edge-ams-1.cdn.example.net", shells: ["bash"], defaultShell: "bash", agents: [], runtime: "ssh", status: "reconnecting", home: "/home/ops", group: "Edge", attempt: 3, nextTry: "14:16", lastSeen: "14:09" },
  { id: "build-mac", name: "build-mac", kind: "ssh", os: "macOS 15.1", user: "ci", addr: "build-mac.local", shells: ["zsh"], defaultShell: "zsh", agents: [], runtime: "tmux", status: "attention", home: "/Users/ci", group: "Development", lastSeen: "Yesterday 18:20", reason: "Host key changed for build-mac.local. Verify the new ED25519 fingerprint before connecting." },
  { id: "pi-lab", name: "pi-lab", kind: "ssh", os: "Raspberry Pi OS 12", user: "pi", addr: "192.168.1.42", shells: ["bash", "zsh"], defaultShell: "zsh", agents: ["OpenCode"], runtime: "tmux", status: "connected", home: "/home/pi", group: "Home lab" },
  { id: "staging", name: "staging", kind: "ssh", os: "Ubuntu 24.04", user: "deploy", addr: "staging.internal", shells: ["bash", "zsh"], defaultShell: "bash", agents: ["Claude Code", "Codex"], runtime: "tmux", status: "offline", home: "/home/deploy", group: "Production", lastSeen: "14:02", lastSession: "api", reason: "no route to host (staging.internal port 22)" },
];

export const projects: Project[] = [
  { id: HOME_PROJECT, hostId: LOCAL_ID, name: "Home", path: "C:\\Users\\vinh" },
  { id: "local-tauminus", hostId: LOCAL_ID, name: "tauminus", path: "C:\\work\\tauminus", remote: "github.com/KKloudTarus/tauminus", branch: "main", preview: "building" },
  { id: "local-dotfiles", hostId: LOCAL_ID, name: "dotfiles", path: "C:\\Users\\vinh\\dotfiles", remote: "github.com/nghiadaulau/dotfiles", branch: "main" },
  { id: "local-synapse", hostId: LOCAL_ID, name: "Synapse", path: "C:\\work\\synapse", branch: "main" },
  { id: "dev-synapse", hostId: "dev-box", name: "Synapse", path: "~/synapse", branch: "fix/auth-refresh", preview: "healthy" },
  { id: "dev-cloudops", hostId: "dev-box", name: "cloudops-copilot", path: "~/cloudops-copilot", branch: "feat/runbooks", preview: "failed" },
  { id: "gpu-nlp", hostId: "gpu-lab", name: "NLP", path: "~/NLP", branch: "exp/distill-v3", source: "herdr", herdrSpace: "nlp-sweep" },
  { id: "prod-storefront", hostId: "prod-web", name: "storefront", path: "/srv/storefront", branch: "release/2.14" },
  { id: "ci-pipelines", hostId: "ci-runner-02", name: "pipelines", path: "/home/ci/pipelines", branch: "main" },
  { id: "ci-billing", hostId: "ci-runner-02", name: "customer-portal-billing-migration", path: "/home/ci/customer-portal-billing-migration", branch: "chore/stripe-invoice-backfill" },
  { id: "db-ops", hostId: "db-replica", name: "replication", path: "/var/lib/postgresql/replication" },
  { id: "edge-config", hostId: "edge-ams-1", name: "edge-config", path: "/home/ops/edge-config", branch: "main" },
  { id: "edge-logs", hostId: "edge-ams-1", name: "logs", path: "/var/log/nginx" },
  { id: "pi-home", hostId: "pi-lab", name: "home-assistant", path: "~/home-assistant", branch: "main" },
  { id: "pi-sensors", hostId: "pi-lab", name: "sensors", path: "~/sensors" },
  { id: "pi-backup", hostId: "pi-lab", name: "backup-scripts", path: "~/backup-scripts" },
  { id: "staging-api", hostId: "staging", name: "api", path: "/srv/api", branch: "main" },
];

const L = (k: LineKind, t: string): Line => ({ k, t });
const winPath = (p: string) => p.replaceAll("/", "\\");
/** Git Bash on Windows shows MSYS paths: C:\\work\\x → /c/work/x, home → ~. */
export const msysPath = (p: string, home: string) => {
  const m = (x: string) => x.replace(/^([A-Za-z]):[\\/]/, (_, d: string) => `/${d.toLowerCase()}/`).replaceAll("\\", "/").replace(/\/$/, "");
  const hp = m(home), pp = m(p); return pp === hp ? "~" : pp.startsWith(hp + "/") ? "~" + pp.slice(hp.length) : pp;
};
const tilde = (p: string, home: string) => (p === home ? "~" : p.startsWith(home + "/") ? "~" + p.slice(home.length) : p);
/** Prompt exactly as each shell prints it. Git Bash on Windows is two lines; the last line is where you type. */
const prompt = (h: Host, path: string, shell: string, branch?: string) => {
  if (shell === "pwsh") return h.kind === "local" ? `PS ${winPath(path)}>` : `PS ${path}>`;
  if (shell === "cmd") return `${winPath(path)}>`;
  if (h.kind === "local") return `${h.user}@vinh-pc MINGW64 ${msysPath(path, h.home)}${branch ? ` (${branch})` : ""}\n$`;
  return `${h.user}@${h.name}:${tilde(path, h.home)}$`;
};
export const promptFor = (hostId: string, path: string, shell: string, host?: Host) => prompt(host ?? hosts.find((h) => h.id === hostId) ?? hosts[0]!, path, shell, projects.find((p) => p.hostId === hostId && p.path === path)?.branch);

let seq = 100;
export const uid = (p = "t") => `${p}${++seq}`;

export function shellPane(hostId: string, path: string, shell: string, history: Line[] = [], title?: string): Pane {
  return { id: uid("p"), title: title ?? shellLabel(shell), kind: "shell", shell, status: "connected", lines: history };
}
export interface AgentMeta { task?: string; since?: string; started?: number; cause?: string; sessionId?: string; inputKind?: InputKind; result?: Result; source?: StatusSource; mode?: "supervised" | "full" }
export function agentPane(agent: string, path: string, lines?: Line[], question?: Question, st: AgentStatus = "starting", meta: AgentMeta = {}): Pane {
  return { id: uid("p"), title: agent, kind: "agent", agent, status: "running", agentStatus: question ? "needs-input" : st, ...meta, lines: lines ?? [L("prompt", `$ ${AGENT_CMD[agent] ?? agent}`), L("title", agent), L("muted", `Starting in ${path}…`)], ...(question ? { question } : {}) };
}
/** HH:MM → minutes, used as stable start order. */
export const mins = (hm: string) => { const [h, m] = hm.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

/** Initial tabs per project. Every project keeps its own tab set (spec §5). */
const RT: Record<string, (i: number, t: Tab) => SessionRuntime | undefined> = {
  "dev-synapse": (i) => (i === 0 ? { kind: "tmux", version: "3.4", session: "synapse-claude", window: "0", sessionId: "$1" } : i === 1 ? { kind: "tmux", version: "3.4", session: "synapse-codex", window: "0", sessionId: "$2" } : undefined),
  "gpu-nlp": (i) => (i < 2 ? { kind: "herdr", version: "0.9.2", session: i === 0 ? "eval" : "train", sessionId: i === 0 ? "hd-71a2" : "hd-71a3" } : i === 2 ? { kind: "tmux", version: "3.2a", session: "build", window: "0", sessionId: "$3" } : undefined),
  "prod-storefront": () => ({ kind: "tmux", version: "3.3a", session: "ops", window: "1", sessionId: "$0" }),
  "staging-api": () => ({ kind: "tmux", version: "3.4", session: "api", window: "0", sessionId: "$4" }),
  "pi-home": () => ({ kind: "tmux", version: "3.3a", session: "ha", window: "0", sessionId: "$0" }),
};
export function initialTabs(): Record<string, Tab[]> {
  const m = baseTabs();
  for (const [pid, f] of Object.entries(RT)) m[pid] = (m[pid] ?? []).map((t, i) => { const r = t.type === "preview" ? undefined : f(i, t); const root = projects.find((x) => x.id === pid)?.path;
    // tmux/Herdr report each pane's working directory.
    const origin = r?.kind === "herdr" ? "herdr" as const : r?.kind === "tmux" ? "tmux" as const : "plain" as const;
    return r ? { ...t, runtime: r, origin, panes: t.panes.map((pn) => ({ ...pn, cwd: pn.cwd ?? root ?? "" })) } : { ...t, origin }; });
  return m;
}
function baseTabs(): Record<string, Tab[]> {
  const h = (id: string) => hosts.find((x) => x.id === id)!;
  const T = (projectId: string, type: TabType, name: string, panes: Pane[], layout: PaneLayout = "rows"): Tab => ({ id: uid("t"), projectId, type, name, panes, layout });
  return {
    [HOME_PROJECT]: [T(HOME_PROJECT, "terminal", "pwsh", [shellPane(LOCAL_ID, "C:\\Users\\vinh", "pwsh", [L("muted", "PowerShell 7.4.6")])])],
    "local-tauminus": [
      T("local-tauminus", "terminal", "pwsh", [shellPane(LOCAL_ID, "C:\\work\\tauminus", "pwsh", [L("prompt", "PS C:\\work\\tauminus> git status"), L("out", "On branch main"), L("out", "Your branch is up to date with 'origin/main'."), L("out", ""), L("out", "Changes not staged for commit:"), L("out", "        modified:   src-tauri/src/pty.rs"), L("prompt", "PS C:\\work\\tauminus> pnpm tauri dev"), L("muted", "  VITE v5.4.10  ready in 412 ms"), L("muted", "   Compiling tauminus v0.4.0 (C:\\work\\tauminus\\src-tauri)"), L("ok", "    Finished `dev` profile [unoptimized + debuginfo] target(s) in 18.40s")]), shellPane(LOCAL_ID, "C:\\work\\tauminus", "bash", [L("muted", "vinh@vinh-pc MINGW64 /c/work/tauminus (main)"), L("prompt", "$ cargo nextest run"), L("ok", "    PASS [   0.211s] tauminus pty::resize_preserves_scrollback"), L("err", "    FAIL [   1.020s] tauminus session::restore_attaches_existing"), L("out", "     Summary [   1.402s] 42 tests run: 41 passed, 1 failed, 0 skipped"), L("err", "error: test run failed")], "Tests")], "cols"),
      T("local-tauminus", "agent", "OpenCode", [agentPane("OpenCode", "C:\\work\\tauminus", [L("prompt", "PS C:\\work\\tauminus> opencode"), L("muted", "Starting OpenCode in C:\\work\\tauminus…")], undefined, "starting", { task: "Review pty.rs resize handling", since: "14:09", started: mins("14:09") })]),
      T("local-tauminus", "preview", "Web preview", []),
    ],
    "local-synapse": [T("local-synapse", "terminal", "bash", [shellPane(LOCAL_ID, "C:\\work\\synapse", "bash", [L("muted", "vinh@vinh-pc MINGW64 /c/work/synapse (main)"), L("prompt", "$ git pull"), L("out", "Already up to date.")])])],
    "dev-synapse": [
      T("dev-synapse", "agent", "Claude Code", [
        agentPane("Claude Code", "~/synapse", [L("title", "✳ Claude Code"), L("muted", "~/synapse on fix/auth-refresh"), L("rule", ""), L("user", "❯ Fix token refresh without signing users out."), L("out", "I traced the refresh flow. Two requests can rotate\nthe same token at once."), L("ok", "✓ Read src/auth/session.ts"), L("ok", "✓ Updated refresh lock and retry handling"), L("ok", "✓ Added 3 regression tests")], { text: "Keep users signed in when the network is offline?", options: ["Keep the session; retry on reconnect", "Sign out after the token expires"] }, "needs-input", { task: "Fix token refresh without signing users out", since: "13:48", started: mins("13:21"), sessionId: "s-synapse-claude", inputKind: "question", source: { kind: "hook", rule: "claude-code Notification hook", version: "hooks v2", evidence: "Notification event: \"Claude needs your input\" at 13:48:12" } }),
        { ...shellPane("dev-box", "~/synapse", "bash", [L("prompt", "vinh@dev-box:~/synapse$ pnpm test"), L("ok", " ✓ src/auth/session.test.ts (12 tests) 41ms"), L("ok", " ✓ src/auth/refresh.test.ts (8 tests) 28ms"), L("out", ""), L("out", " Test Files  2 passed (2)"), L("out", "      Tests  20 passed (20)"), L("out", "   Duration  1.42s")], "Tests"), status: "passed" },
      ]),
      T("dev-synapse", "agent", "Codex", [agentPane("Codex", "~/synapse", [L("prompt", "$ codex"), L("title", "Codex"), L("user", "❯ Add rate-limit headers to /api/session"), L("ok", "✓ Updated src/api/session.ts"), L("ok", "✓ Tests passed (6)"), L("out", "2 files changed, 18 insertions(+), 3 deletions(-)")], undefined, "completed", { task: "Add rate-limit headers to /api/session", since: "12:58", started: mins("12:40"), sessionId: "s-synapse-codex", source: { kind: "hook", rule: "codex notify hook", version: "hooks v1", evidence: "agent-turn-complete event with exit status 0 at 12:58:40" } })]),
      T("dev-synapse", "preview", "Web preview", []),
    ],
    "dev-cloudops": [
      T("dev-cloudops", "terminal", "bash", [shellPane("dev-box", "~/cloudops-copilot", "bash", [L("prompt", "vinh@dev-box:~/cloudops-copilot$ pnpm build"), L("err", "error TS2345: Argument of type 'Runbook | undefined' is not assignable"), L("err", "  src/runbooks/index.ts:41:18"), L("muted", "Found 1 error in src/runbooks/index.ts:41"), L("err", " ELIFECYCLE  Command failed with exit code 2.")])]),
      T("dev-cloudops", "preview", "Web preview", []),
    ],
    "gpu-nlp": [
      T("gpu-nlp", "agent", "Codex", [agentPane("Codex", "~/NLP", [L("title", "Codex"), L("muted", "~/NLP on exp/distill-v3"), L("rule", ""), L("user", "❯ Evaluate the distilled checkpoint against the baseline."), L("ok", "✓ Loaded checkpoint step-48000"), L("ok", "✓ Ran smoke eval on 200 samples")], { text: "Which evaluation dataset should I use for the full run?", options: ["mmlu-lite (fast, 14k rows)", "full eval suite (2h on 2×A100)"] }, "needs-input", { task: "Evaluate distilled checkpoint vs baseline", since: "13:57", started: mins("13:30"), inputKind: "question", source: { kind: "osc7501", rule: "herdr-core state blocked, kind question", version: "PSP 1", evidence: "ESC ] 7501 ; state=blocked ; kind=question ST at 13:57:03" } })]),
      T("gpu-nlp", "terminal", "train", [{ ...shellPane("gpu-lab", "~/NLP", "bash", [L("prompt", "vinh@gpu-lab:~/NLP$ python train.py --config distill.yaml"), L("out", "epoch 3/8  step 48000  loss 1.284  lr 2.0e-5"), L("out", "epoch 3/8  step 48200  loss 1.279  lr 2.0e-5"), L("muted", "|   0  NVIDIA A100-SXM4-80GB  On | 72846MiB / 81920MiB |  97%  Default |")], "train"), status: "running" }]),
      T("gpu-nlp", "terminal", "build", [shellPane("gpu-lab", "~/NLP", "bash", [L("prompt", "vinh@gpu-lab:~/NLP$ make wheels"), L("out", "building tokenizers-0.20.1 (cp311, linux_x86_64)"), L("ok", "  built dist/nlp_distill-0.3.0-py3-none-any.whl")], "build")]),
      T("gpu-nlp", "terminal", "bash", [shellPane("gpu-lab", "~/NLP", "bash", [L("prompt", "vinh@gpu-lab:~/NLP$ nvidia-smi --query-gpu=name,memory.used --format=csv"), L("out", "name, memory.used [MiB]"), L("out", "NVIDIA A100-SXM4-80GB, 72906 MiB"), L("out", "NVIDIA A100-SXM4-80GB, 71844 MiB")])]),
    ],
    "prod-storefront": [T("prod-storefront", "terminal", "bash", [shellPane("prod-web", "/srv/storefront", "bash", [L("prompt", "deploy@prod-web:/srv/storefront$ journalctl -u storefront -n 3"), L("out", "Nov 16 13:58 storefront[2211]: GET /checkout 200 41ms"), L("out", "Nov 16 13:58 storefront[2211]: GET /api/cart 200 12ms"), L("out", "Nov 16 13:59 storefront[2211]: worker pool healthy (8/8)")])]),
      T("prod-storefront", "agent", "Claude Code", [agentPane("Claude Code", "/srv/storefront", [L("title", "✳ Claude Code"), L("muted", "/srv/storefront on release/2.14"), L("rule", ""), L("user", "❯ Checkout workers keep a stale price cache after the 2.14.3 deploy. Fix it."), L("ok", "✓ Read /etc/storefront/cache.toml"), L("out", "The cache TTL is read once at start. Restarting the\nservice reloads it."), L("out", "● Bash(systemctl restart storefront)")], { text: "Allow Claude Code to run this command on prod-web?", options: ["Yes", "No, and tell Claude what to do differently"], command: "systemctl restart storefront" }, "needs-input", { task: "Reload stale price cache on checkout workers", since: "14:07", started: mins("13:58"), sessionId: "s-prod-claude", inputKind: "permission", mode: "supervised", source: { kind: "hook", rule: "claude-code PreToolUse hook", version: "hooks v2", evidence: "PreToolUse Bash(systemctl restart storefront) waiting for permission at 14:07:31" } })])],
    "ci-pipelines": [T("ci-pipelines", "terminal", "bash", [shellPane("ci-runner-02", "/home/ci/pipelines", "bash", [L("prompt", "ci@ci-runner-02:~/pipelines$ ./run.sh nightly"), L("out", "job 4812 nightly-e2e  queued 13:02  started 13:04"), L("ok", "214 passed, 3 skipped in 662.14s (0:11:02)")])])],
    "ci-billing": [
      T("ci-billing", "agent", "Codex: backfill invoices for migrated accounts", [agentPane("Codex", "/home/ci/customer-portal-billing-migration", [L("title", "Codex"), L("muted", "/home/ci/customer-portal-billing-migration on chore/stripe-invoice-backfill"), L("rule", ""), L("user", "❯ Backfill invoice_items for accounts migrated before 2026-09-01."), L("ok", "✓ Found 1,284 accounts with missing invoice_items"), L("ok", "✓ Dry run wrote 0 rows")], { text: "Run the backfill against the replica or production primary?", options: ["Replica only (read-check)", "Production primary", "Stop here"] }, "needs-input", { task: "Backfill invoices for migrated accounts", since: "14:04", started: mins("13:44"), source: { kind: "screen", rule: "codex/approval-menu", version: "codex rules 2026.11.2", evidence: "Last 3 lines match a numbered choice list ending in \"Stop here\"" } })]),
      T("ci-billing", "terminal", "migration-dry-run-2026-11-17.log", [shellPane("ci-runner-02", "/home/ci/customer-portal-billing-migration", "bash", [L("prompt", "ci@ci-runner-02:~/customer-portal-billing-migration$ tail -n 2 dry-run.log"), L("out", "2026-11-17T12:41:07Z accounts=1284 invoice_items_missing=3907"), L("out", "2026-11-17T12:41:09Z dry_run=true rows_written=0")])]),
    ],
    "db-ops": [T("db-ops", "terminal", "bash", [shellPane("db-replica", "/var/lib/postgresql/replication", "bash", [L("prompt", "postgres@db-replica:~/replication$ psql -c 'select now() - pg_last_xact_replay_timestamp() as lag'"), L("out", "      lag"), L("out", " 00:00:00.412")])])],
    "edge-config": [T("edge-config", "terminal", "bash", [shellPane("edge-ams-1", "/home/ops/edge-config", "bash", [L("prompt", "ops@edge-ams-1:~/edge-config$ nginx -t"), L("out", "nginx: the configuration file /etc/nginx/nginx.conf syntax is ok")])])],
    "pi-home": [T("pi-home", "terminal", "zsh", [shellPane("pi-lab", "~/home-assistant", "zsh", [L("prompt", "pi@pi-lab:~/home-assistant$ docker compose ps"), L("out", "homeassistant   Up 6 days (healthy)"), L("out", "mosquitto       Up 6 days")])])],
    "pi-sensors": [],
    "pi-backup": [],
    "staging-api": [T("staging-api", "terminal", "bash", [shellPane("staging", "/srv/api", "bash", [L("prompt", "deploy@staging:/srv/api$ tail -f logs/api.log"), L("out", "14:01:58 INFO  GET /v2/health 200 3ms")])])],
  };
}

export { fileChanges as changes } from "./files-data";

export interface Port { id: string; projectId: string; name: string; icon: "globe" | "database"; remote: string; local: string; on: boolean; preview?: boolean }
export const ports: Port[] = [
  { id: "pt1", projectId: "dev-synapse", name: "Web app", icon: "globe", remote: "dev-box:3000", local: "this device:4310", on: true, preview: true },
  { id: "pt2", projectId: "dev-synapse", name: "PostgreSQL", icon: "database", remote: "dev-box:5432", local: "this device:5433", on: false },
  { id: "pt3", projectId: "dev-cloudops", name: "Web app", icon: "globe", remote: "dev-box:5173", local: "this device:5173", on: true, preview: true },
  { id: "pt4", projectId: "local-tauminus", name: "Vite", icon: "globe", remote: "localhost:1420", local: "local service", on: true, preview: true },
  { id: "pt5", projectId: "gpu-nlp", name: "TensorBoard", icon: "globe", remote: "gpu-lab:6006", local: "this device:6006", on: false },
];

/* ---- Host tools ---- */
export const hostRecords = [
  { id: "dev-box", name: "dev-box", sub: "vinh@10.24.0.8", proto: "SSH", group: "Development" },
  { id: "gpu-lab", name: "gpu-lab", sub: "vinh@gpu.internal", proto: "SSH", group: "Development" },
  { id: "edge-router", name: "edge-router", sub: "admin@10.24.1.1", proto: "Serial", group: "Development" },
  { id: "prod-web", name: "prod-web", sub: "deploy@prod-web-1.internal", proto: "SSH", group: "Production" },
  { id: "ci-runner-02", name: "ci-runner-02", sub: "ci@10.24.3.12", proto: "SSH", group: "Development" },
  { id: "db-replica", name: "db-replica", sub: "postgres@db-replica-1.internal", proto: "SSH", group: "Production" },
  { id: "edge-ams-1", name: "edge-ams-1", sub: "ops@edge-ams-1.cdn.example.net", proto: "SSH", group: "Edge" },
  { id: "pi-lab", name: "pi-lab", sub: "pi@192.168.1.42", proto: "Mosh", group: "Home lab" },
  { id: "staging", name: "staging", sub: "deploy@staging.internal", proto: "SSH", group: "Production" },
];
export const sftpEntries: [string, string, string][] = [["folder", "build", "Folder"], ["folder", "config", "Folder"], ["folder", "src", "Folder"], ["json", "settings.json", "2.4 KB"], ["archive", "release.tar.gz", "18.2 MB"], ["text", "README.md", "4.1 KB"]];
export const initialJobs = (): Job[] => [
  { id: "j1", file: "release.tar.gz", size: 19_084_288, from: { hostId: "local", path: "C:/Users/vinh/Downloads" }, to: { hostId: "dev-box", path: "/home/vinh/synapse" }, state: "done", done: 19_084_288 },
  { id: "j2", file: "nginx.conf", size: 1_843, from: { hostId: "local", path: "C:/Users/vinh/Downloads" }, to: { hostId: "dev-box", path: "/etc/nginx" }, state: "failed", done: 0, reason: "Permission denied: /etc/nginx is owned by root (sftp server runs as vinh)" },
  { id: "j3", file: "db-dump-2026-11-15.sql.gz", size: 412_090_368, from: { hostId: "local", path: "C:/Users/vinh/Downloads" }, to: { hostId: "db-replica", path: "/var/backups" }, state: "active", done: 96_468_992 },
];
export const initialKeys = [{ name: "Work key", sub: "Ed25519 key in Personal vault" }, { name: "Security key", sub: "FIDO2, hardware-backed" }, { name: "Production certificate", sub: "OpenSSH certificate, 8h remaining" }];
export const initialTunnels = (): Tunnel[] => [
  { id: "tn1", name: "Synapse web app", hostId: "dev-box", kind: "Local", listen: 4310, target: "127.0.0.1:3000", state: "running", service: "answering", users: [], portId: "pt1" },
  { id: "tn2", name: "PostgreSQL", hostId: "dev-box", kind: "Local", listen: 5433, target: "127.0.0.1:5432", state: "stopped", service: "unknown", users: [], portId: "pt2" },
  { id: "tn3", name: "Cloudops web app", hostId: "dev-box", kind: "Local", listen: 5173, target: "127.0.0.1:5173", state: "running", service: "not responding", users: [], portId: "pt3" },
  { id: "tn4", name: "API docs", hostId: "dev-box", kind: "Local", listen: 4300, target: "127.0.0.1:8080", state: "stopped", service: "unknown", users: [] },
  { id: "tn5", name: "SOCKS proxy", hostId: "gpu-lab", kind: "Dynamic", listen: 1080, target: "any", state: "stopped", service: "unknown", users: [] },
];
export const initialVaults: Vault[] = [
  { id: "personal", name: "Personal vault", scope: "Only you, stored on This computer", locked: false },
  { id: "engineering", name: "Engineering", scope: "Shared vault, 3 members", locked: true },
  { id: "ops", name: "Ops break-glass", scope: "Shared vault, 2 members", locked: false },
];
export const initialIdentities: Identity[] = [
  { id: "work", name: "Work key", type: "Ed25519", vault: "personal", fingerprint: "SHA256:q3Vt1x8m0bZr2KfW9aJp4cLsYhN7dE6uTgQ5oIvRk0M", publicKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIM4f…Qk2 vinh@vinh-pc" },
  { id: "fido", name: "Security key", type: "FIDO2 (ed25519-sk)", vault: "personal", fingerprint: "SHA256:Zx0pL5nWc3Rf8HqT1yVb6KsJ2mDg9AeUo4iE7tQrN8w", publicKey: "sk-ssh-ed25519@openssh.com AAAAGnNr…a9 yubikey-5c" },
  { id: "prodcert", name: "Production certificate", type: "OpenSSH certificate, 8h left", vault: "engineering", fingerprint: "SHA256:Hn6sV2kQ8bRw0LcY3pTf9XjM5eGa1DzU7oKi4NvBq2E" },
  { id: "deploy", name: "Deploy key", type: "RSA 4096", vault: "engineering", fingerprint: "SHA256:Bt8yQ1nKe4Wp7CsL0vRd3MjZ6hXa9FgU2oTi5NqVk7Y" },
];
export const initialHostIdentity: Record<string, string> = { "dev-box": "work", "gpu-lab": "work", "ci-runner-02": "work", "prod-web": "prodcert", staging: "deploy" };
export const initialSnippets = [{ name: "Restart service", cmd: "systemctl restart app" }, { name: "Tail application logs", cmd: "journalctl -u app -f" }, { name: "Disk usage", cmd: "df -h" }, { name: "Git status", cmd: "git status --short" }];
export const sessionLogs = [{ name: "Synapse on dev-box", sub: "Today 10:42, 12 min", body: "10:42 $ pnpm test\n✓ session.test.ts (12 tests)\n✓ refresh.test.ts (8 tests)\n\n10:44 $ git diff --stat\n4 files changed, 48 insertions(+)" }, { name: "NLP on gpu-lab", sub: "Today 09:18, 34 min", body: "09:18 $ python train.py --config distill.yaml\nepoch 1/8 step 16000 loss 1.512\n09:52 [detached (from session nlp-sweep)]" }, { name: "deployment on dev-box", sub: "Yesterday, bookmarked", body: "17:03 $ ./deploy.sh staging\n✓ migrations 3/3\n✓ health check passed" }];
/** Members of the team on the hub. Only members can be invited by name or email; anyone else gets the link. */
export const TEAM = [
  { name: "Linh", email: "linh@example.com" },
  { name: "Minh", email: "minh.tran@example.com" },
  { name: "Quang", email: "quang@example.com" },
  { name: "Thảo", email: "thao.nguyen@example.com" },
];
export const TEAMMATES = TEAM.map((m) => m.name);

/** Agent sessions found on hosts but not attached in a tab. Staging rows are last-known (host offline). */
export const initialDetached = (): AgentSession[] => [
  { id: "s-cloudops-claude", agent: "Claude Code", name: "Fix TS2345 in runbooks/index.ts", hostId: "dev-box", projectId: "dev-cloudops", status: "working", since: "13:55", started: mins("13:52"), runtimeSession: "cloudops-claude" },
  { id: "s-synapse-hermes", agent: "Hermes", name: "Regenerate API reference", hostId: "dev-box", projectId: "dev-synapse", status: "cancelling", since: "14:06", started: mins("13:10"), runtimeSession: "synapse-docs" },
  { id: "s-synapse-omp", agent: "oh-my-pi", name: "Bump pnpm lockfile", hostId: "dev-box", projectId: "dev-synapse", status: "cancelled", since: "11:20", started: mins("11:02"), runtimeSession: "synapse-deps" },
  { id: "s-nlp-sweep", agent: "Codex", name: "Sweep LR for distill-v3", hostId: "gpu-lab", projectId: "gpu-nlp", status: "failed", since: "13:12", started: mins("12:30"), cause: "codex exited 1: rate limit (429) after 3 retries", runtimeSession: "nlp-sweep", source: { kind: "osc7501", rule: "herdr-core state error", version: "PSP 1", evidence: "ESC ] 7501 ; state=error ST, then process exit 1 at 13:12:09" } },
  { id: "s-nlp-opencode", agent: "OpenCode", name: "Tokenizer ablation on wiki-40b", hostId: "gpu-lab", projectId: "gpu-nlp", status: "interrupted", since: "12:51", started: mins("11:58"), cause: "opencode killed by signal 9 (SIGKILL), no cancel was requested", runtimeSession: "nlp-sweep", source: { kind: "process", evidence: "Process 30412 exited by signal 9 at 12:51:44 while Working" } },
  { id: "s-synapse-opencode", agent: "OpenCode", name: "Rename SessionStore to TokenStore", hostId: "dev-box", projectId: "dev-synapse", status: "unconfirmed", since: "11:47", started: mins("11:30"), runtimeSession: "work", source: { kind: "screen", rule: "opencode/prompt-ready", version: "opencode rules 2026.10.1", evidence: "Input box returned after the turn; no success or error line found" } },
  { id: "s-pi-opencode", agent: "OpenCode", name: "Clean up automations.yaml", hostId: "pi-lab", projectId: "pi-home", status: "idle", since: "10:05", started: mins("09:40"), runtimeSession: "ha-opencode" },
  { id: "s-ci-codex", agent: "Codex", name: "codex (pid 48211)", hostId: "ci-runner-02", projectId: "ci-pipelines", status: "unknown", since: "", started: mins("12:15"), cause: "Process found, no session metadata (plain SSH)", source: { kind: "process", evidence: "ps shows codex (pid 48211) running since 12:15; no hook, OSC 7501 or screen rule match" } },
  { id: "s-staging-claude", agent: "Claude Code", name: "Move rate limiter to Redis", hostId: "staging", projectId: "staging-api", status: "working", since: "14:02", started: mins("13:35"), runtimeSession: "api" },
  { id: "s-staging-codex", agent: "Codex", name: "Add /healthz endpoint", hostId: "staging", projectId: "staging-api", status: "completed", since: "13:40", started: mins("13:05"), runtimeSession: "api" },
];

/** Shared runtime inventory (preflight). Later rounds read the same records. */
export const initialInventory = (): Record<string, HostInventory> => ({
  "dev-box": { hostId: "dev-box", runtimes: [{ name: "tmux", version: "3.4" }], scannedAt: "13:50" },
  "gpu-lab": { hostId: "gpu-lab", runtimes: [{ name: "Herdr Core", version: "0.9.2" }], scannedAt: "13:31" },
  "prod-web": { hostId: "prod-web", runtimes: [{ name: "tmux", version: "3.3a" }], scannedAt: "13:12" },
  "db-replica": { hostId: "db-replica", runtimes: [{ name: "tmux", version: "3.3a" }], scannedAt: "13:12", error: "tmux found, session list denied: permission error on /tmp/tmux-1001" },
  "pi-lab": { hostId: "pi-lab", runtimes: [{ name: "tmux", version: "3.3a" }], scannedAt: "09:40" },
  "ci-runner-02": { hostId: "ci-runner-02", runtimes: [], scannedAt: "12:15" },
  "edge-ams-1": { hostId: "edge-ams-1", runtimes: [], scannedAt: "11:58" },
  staging: { hostId: "staging", runtimes: [{ name: "tmux", version: "3.4" }], scannedAt: "14:02" },
});
export const initialDiscovered = (): DiscoveredSession[] => [
  { hostId: "pi-lab", runtime: "tmux", id: "$1", name: "ops", created: "07:55", windows: [{ index: 0, name: "ha-logs", cwd: "~/home-assistant" }, { index: 1, name: "zigbee2mqtt", cwd: "~/home-assistant" }, { index: 2, name: "sensors", cwd: "~/sensors" }, { index: 3, name: "restic", cwd: "~/backup-scripts" }, { index: 4, name: "htop" }, { index: 5, name: "journal" }] },
  { hostId: "dev-box", runtime: "tmux", id: "$3", name: "synapse", created: "09:12", windows: [{ index: 0, name: "dev", cwd: "~/synapse" }, { index: 1, name: "logs", cwd: "/home/vinh/synapse/logs" }] },
  { hostId: "dev-box", runtime: "tmux", id: "$5", name: "work", created: "08:47", windows: [{ index: 0, name: "api", cwd: "~/synapse" }, { index: 1, name: "runbooks", cwd: "~/cloudops-copilot" }, { index: 2, name: "htop" }] },
];
/** What the next Rescan finds per host (mock). Keyed by attempt so Retry can resolve a permission error. */
export function scanResult(hostId: string, attempt: number): { inv: Omit<HostInventory, "scannedAt">; sessions: DiscoveredSession[] } | null {
  if (hostId === "dev-box") return { inv: { hostId, runtimes: [{ name: "tmux", version: "3.4" }] }, sessions: [...initialDiscovered().filter((x) => x.hostId === hostId), { hostId, runtime: "tmux", id: "$7", name: "scratch", created: "14:11", windows: [{ index: 0, name: "zsh", cwd: "~/tmp/scratch" }] }] };
  if (hostId === "db-replica") return attempt < 1
    ? { inv: { hostId, runtimes: [{ name: "tmux", version: "3.3a" }], error: "tmux found, session list denied: permission error on /tmp/tmux-1001" }, sessions: [] }
    : { inv: { hostId, runtimes: [{ name: "tmux", version: "3.3a" }] }, sessions: [{ hostId, runtime: "tmux", id: "$2", name: "lag-watch", created: "12:30", windows: [{ index: 0, name: "psql", cwd: "/var/lib/postgresql/replication" }] }] };
  const base = initialInventory()[hostId]; if (!base) return null;
  const { scannedAt: _s, ...inv } = base; return { inv, sessions: [] };
}
