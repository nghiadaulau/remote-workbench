import type { Job, Tunnel, Vault, Identity } from "./hosttools-logic";
/** Tauminus mock data. Linked by ids: Host → Project → Tab → Pane. No backend. */
import type { AgentSession, AgentStatus } from "./agents";
import type { DiscoveredSession, HostInventory, ProjectSource, SessionRuntime } from "./discovery";

export type HostStatus = "connected" | "reconnecting" | "offline";
export type Runtime = "tmux" | "herdr" | "ssh" | "local";
export interface Host {
  id: string; name: string; kind: "local" | "ssh"; os: string; user: string; addr: string;
  shells: string[]; defaultShell: string; agents: string[]; runtime: Runtime;
  status: HostStatus; env?: "production"; home: string; group?: string;
  /** Last time seen connected and the persistent session it had, for honest offline copy. */
  lastSeen?: string; lastSession?: string;
}
export interface Project { id: string; hostId: string; name: string; path: string; branch?: string; preview?: "healthy" | "building" | "failed"; source?: ProjectSource }

export type LineKind = "out" | "ok" | "err" | "muted" | "prompt" | "user" | "title" | "rule";
export interface Line { k: LineKind; t: string }
export interface Question { text: string; options: string[] }
export type PaneStatus = "needs-input" | "working" | "done" | "passed" | "failed" | "connected" | "running";
export interface Pane { id: string; title: string; kind: "shell" | "agent"; shell?: string; agent?: string; status: PaneStatus; lines: Line[]; question?: Question;
  /** Agent panes only: reported task status and session metadata. */
  cwd?: string; agentStatus?: AgentStatus; sessionId?: string; task?: string; since?: string; started?: number; cause?: string }
export type TabType = "terminal" | "agent" | "preview" | "settings";
export interface Tab { id: string; projectId: string; type: TabType; name: string; panes: Pane[]; layout: "rows" | "cols"; runtime?: SessionRuntime; discoveredKey?: string }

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
  { id: "edge-ams-1", name: "edge-ams-1", kind: "ssh", os: "Alpine 3.20", user: "ops", addr: "edge-ams-1.cdn.example.net", shells: ["bash"], defaultShell: "bash", agents: [], runtime: "ssh", status: "reconnecting", home: "/home/ops", group: "Edge" },
  { id: "pi-lab", name: "pi-lab", kind: "ssh", os: "Raspberry Pi OS 12", user: "pi", addr: "192.168.1.42", shells: ["bash", "zsh"], defaultShell: "zsh", agents: ["OpenCode"], runtime: "tmux", status: "connected", home: "/home/pi", group: "Home lab" },
  { id: "staging", name: "staging", kind: "ssh", os: "Ubuntu 24.04", user: "deploy", addr: "staging.internal", shells: ["bash", "zsh"], defaultShell: "bash", agents: ["Claude Code", "Codex"], runtime: "tmux", status: "offline", home: "/home/deploy", group: "Production", lastSeen: "14:02", lastSession: "api" },
];

export const projects: Project[] = [
  { id: HOME_PROJECT, hostId: LOCAL_ID, name: "Home", path: "C:\\Users\\vinh" },
  { id: "local-tauminus", hostId: LOCAL_ID, name: "tauminus", path: "C:\\work\\tauminus", branch: "main", preview: "building" },
  { id: "local-synapse", hostId: LOCAL_ID, name: "Synapse", path: "C:\\work\\synapse", branch: "main" },
  { id: "dev-synapse", hostId: "dev-box", name: "Synapse", path: "~/synapse", branch: "fix/auth-refresh", preview: "healthy" },
  { id: "dev-cloudops", hostId: "dev-box", name: "cloudops-copilot", path: "~/cloudops-copilot", branch: "feat/runbooks", preview: "failed" },
  { id: "gpu-nlp", hostId: "gpu-lab", name: "NLP", path: "~/NLP", branch: "exp/distill-v3", source: "herdr" },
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
export interface AgentMeta { task?: string; since?: string; started?: number; cause?: string; sessionId?: string }
export function agentPane(agent: string, path: string, lines?: Line[], question?: Question, st: AgentStatus = "starting", meta: AgentMeta = {}): Pane {
  return { id: uid("p"), title: agent, kind: "agent", agent, status: "running", agentStatus: question ? "needs-input" : st, ...meta, lines: lines ?? [L("prompt", `$ ${AGENT_CMD[agent] ?? agent}`), L("title", agent), L("muted", `Starting in ${path}…`)], ...(question ? { question } : {}) };
}
/** HH:MM → minutes, used as stable start order. */
export const mins = (hm: string) => { const [h, m] = hm.split(":").map(Number); return (h ?? 0) * 60 + (m ?? 0); };

/** Initial tabs per project. Every project keeps its own tab set (spec §5). */
const RT: Record<string, (i: number, t: Tab) => SessionRuntime | undefined> = {
  "dev-synapse": (i) => (i === 0 ? { kind: "tmux", version: "3.4", session: "synapse-claude", window: "0", sessionId: "$1" } : i === 1 ? { kind: "tmux", version: "3.4", session: "synapse-codex", window: "0", sessionId: "$2" } : undefined),
  "gpu-nlp": (i) => (i < 2 ? { kind: "herdr", version: "0.9.2", session: i === 0 ? "nlp-eval" : "nlp-train", sessionId: i === 0 ? "hd-71a2" : "hd-71a3" } : undefined),
  "prod-storefront": () => ({ kind: "tmux", version: "3.3a", session: "ops", window: "1", sessionId: "$0" }),
  "staging-api": () => ({ kind: "tmux", version: "3.4", session: "api", window: "0", sessionId: "$4" }),
  "pi-home": () => ({ kind: "tmux", version: "3.3a", session: "ha", window: "0", sessionId: "$0" }),
};
export function initialTabs(): Record<string, Tab[]> {
  const m = baseTabs();
  for (const [pid, f] of Object.entries(RT)) m[pid] = (m[pid] ?? []).map((t, i) => { const r = t.type === "preview" ? undefined : f(i, t); const root = projects.find((x) => x.id === pid)?.path;
    // tmux/Herdr report each pane's working directory.
    return r ? { ...t, runtime: r, panes: t.panes.map((pn) => ({ ...pn, cwd: pn.cwd ?? root ?? "" })) } : t; });
  return m;
}
function baseTabs(): Record<string, Tab[]> {
  const h = (id: string) => hosts.find((x) => x.id === id)!;
  const T = (projectId: string, type: TabType, name: string, panes: Pane[], layout: "rows" | "cols" = "rows"): Tab => ({ id: uid("t"), projectId, type, name, panes, layout });
  return {
    [HOME_PROJECT]: [T(HOME_PROJECT, "terminal", "pwsh", [shellPane(LOCAL_ID, "C:\\Users\\vinh", "pwsh", [L("muted", "PowerShell 7.4.6 · This computer"), L("prompt", "PS C:\\Users\\vinh> ")])])],
    "local-tauminus": [
      T("local-tauminus", "terminal", "pwsh", [shellPane(LOCAL_ID, "C:\\work\\tauminus", "pwsh", [L("prompt", "PS C:\\work\\tauminus> git status"), L("out", "On branch main · up to date with origin/main"), L("out", "  modified:   src-tauri/src/pty.rs"), L("prompt", "PS C:\\work\\tauminus> pnpm tauri dev"), L("muted", "  VITE ready in 412 ms · Compiling tauminus v0.4.0"), L("ok", "  Finished dev profile in 18.4s · window opened")]), shellPane(LOCAL_ID, "C:\\work\\tauminus", "bash", [L("muted", "vinh@vinh-pc MINGW64 /c/work/tauminus (main)"), L("prompt", "$ cargo nextest run"), L("ok", "  PASS [0.21s] pty::resize_preserves_scrollback"), L("err", "  FAIL [1.02s] session::restore_attaches_existing"), L("err", "error: test run failed · 1 failed, 41 passed")], "Tests")], "cols"),
      T("local-tauminus", "agent", "OpenCode", [agentPane("OpenCode", "C:\\work\\tauminus", [L("prompt", "PS C:\\work\\tauminus> opencode"), L("muted", "Starting OpenCode in C:\\work\\tauminus…")], undefined, "starting", { task: "Review pty.rs resize handling", since: "14:09", started: mins("14:09") })]),
      T("local-tauminus", "preview", "Web preview", []),
    ],
    "local-synapse": [T("local-synapse", "terminal", "bash", [shellPane(LOCAL_ID, "C:\\work\\synapse", "bash", [L("muted", "vinh@vinh-pc MINGW64 /c/work/synapse (main)"), L("prompt", "$ git pull"), L("out", "Already up to date.")])])],
    "dev-synapse": [
      T("dev-synapse", "agent", "Claude Code", [
        agentPane("Claude Code", "~/synapse", [L("title", "✳ Claude Code"), L("muted", "Synapse · fix/auth-refresh"), L("rule", ""), L("user", "❯ Fix token refresh without signing users out."), L("out", "I traced the refresh flow. Two requests can rotate\nthe same token at once."), L("ok", "✓ Read src/auth/session.ts"), L("ok", "✓ Updated refresh lock and retry handling"), L("ok", "✓ Added 3 regression tests")], { text: "Keep users signed in when the network is offline?", options: ["Keep the session; retry on reconnect", "Sign out after the token expires"] }, "needs-input", { task: "Fix token refresh without signing users out", since: "13:48", started: mins("13:21") }),
        { ...shellPane("dev-box", "~/synapse", "bash", [L("prompt", "vinh@dev-box:~/synapse$ pnpm test"), L("ok", "✓ session.test.ts (12 tests)"), L("ok", "✓ refresh.test.ts (8 tests)"), L("out", "Tests  20 passed · 1.42s")], "Tests"), status: "passed" },
      ]),
      T("dev-synapse", "agent", "Codex", [agentPane("Codex", "~/synapse", [L("prompt", "$ codex"), L("title", "Codex"), L("user", "❯ Add rate-limit headers to /api/session"), L("ok", "✓ Updated src/api/session.ts"), L("ok", "✓ Tests passed (6)"), L("out", "Done · 2 files changed, +18 −3")], undefined, "completed", { task: "Add rate-limit headers to /api/session", since: "12:58", started: mins("12:40") })]),
      T("dev-synapse", "preview", "Web preview", []),
    ],
    "dev-cloudops": [
      T("dev-cloudops", "terminal", "bash", [shellPane("dev-box", "~/cloudops-copilot", "bash", [L("prompt", "vinh@dev-box:~/cloudops-copilot$ pnpm build"), L("err", "error TS2345: Argument of type 'Runbook | undefined' is not assignable"), L("err", "  src/runbooks/index.ts:41:18"), L("muted", "Build failed · exit 1")])]),
      T("dev-cloudops", "preview", "Web preview", []),
    ],
    "gpu-nlp": [
      T("gpu-nlp", "agent", "Codex", [agentPane("Codex", "~/NLP", [L("title", "Codex"), L("muted", "NLP · exp/distill-v3"), L("rule", ""), L("user", "❯ Evaluate the distilled checkpoint against the baseline."), L("ok", "✓ Loaded checkpoint step-48000"), L("ok", "✓ Ran smoke eval on 200 samples")], { text: "Which evaluation dataset should I use for the full run?", options: ["mmlu-lite (fast, 14k rows)", "full eval suite (2h on 2×A100)"] }, "needs-input", { task: "Evaluate distilled checkpoint vs baseline", since: "13:57", started: mins("13:30") })]),
      T("gpu-nlp", "terminal", "train", [{ ...shellPane("gpu-lab", "~/NLP", "bash", [L("prompt", "vinh@gpu-lab:~/NLP$ python train.py --config distill.yaml"), L("out", "epoch 3/8  step 48000  loss 1.284  lr 2.0e-5"), L("out", "epoch 3/8  step 48200  loss 1.279  lr 2.0e-5"), L("muted", "GPU0 97% · GPU1 96% · 71.2 GiB / 80 GiB")], "train"), status: "running" }]),
    ],
    "prod-storefront": [T("prod-storefront", "terminal", "bash", [shellPane("prod-web", "/srv/storefront", "bash", [L("prompt", "deploy@prod-web:/srv/storefront$ journalctl -u storefront -n 3"), L("out", "Nov 16 13:58 storefront[2211]: GET /checkout 200 41ms"), L("out", "Nov 16 13:58 storefront[2211]: GET /api/cart 200 12ms"), L("out", "Nov 16 13:59 storefront[2211]: worker pool healthy (8/8)")])])],
    "ci-pipelines": [T("ci-pipelines", "terminal", "bash", [shellPane("ci-runner-02", "/home/ci/pipelines", "bash", [L("prompt", "ci@ci-runner-02:~/pipelines$ ./run.sh nightly"), L("out", "job 4812 nightly-e2e  queued 13:02  started 13:04"), L("ok", "✓ 214 passed · 3 skipped · 11m 02s")])])],
    "ci-billing": [
      T("ci-billing", "agent", "Codex: backfill invoices for migrated accounts", [agentPane("Codex", "/home/ci/customer-portal-billing-migration", [L("title", "Codex"), L("muted", "customer-portal-billing-migration · chore/stripe-invoice-backfill"), L("rule", ""), L("user", "❯ Backfill invoice_items for accounts migrated before 2026-09-01."), L("ok", "✓ Found 1,284 accounts with missing invoice_items"), L("ok", "✓ Dry run wrote 0 rows")], { text: "Run the backfill against the replica or production primary?", options: ["Replica only (read-check)", "Production primary", "Stop here"] }, "needs-input", { task: "Backfill invoices for migrated accounts", since: "14:04", started: mins("13:44") })]),
      T("ci-billing", "terminal", "migration-dry-run-2026-11-17.log", [shellPane("ci-runner-02", "/home/ci/customer-portal-billing-migration", "bash", [L("prompt", "ci@ci-runner-02:~/customer-portal-billing-migration$ tail -n 2 dry-run.log"), L("out", "2026-11-17T12:41:07Z accounts=1284 invoice_items_missing=3907"), L("out", "2026-11-17T12:41:09Z dry_run=true rows_written=0")])]),
    ],
    "db-ops": [T("db-ops", "terminal", "bash", [shellPane("db-replica", "/var/lib/postgresql/replication", "bash", [L("prompt", "postgres@db-replica:~/replication$ psql -c 'select now() - pg_last_xact_replay_timestamp() as lag'"), L("out", "      lag"), L("out", " 00:00:00.412")])])],
    "edge-config": [T("edge-config", "terminal", "bash", [shellPane("edge-ams-1", "/home/ops/edge-config", "bash", [L("prompt", "ops@edge-ams-1:~/edge-config$ nginx -t"), L("muted", "Connection dropped · reconnecting to edge-ams-1.cdn.example.net")])])],
    "pi-home": [T("pi-home", "terminal", "zsh", [shellPane("pi-lab", "~/home-assistant", "zsh", [L("prompt", "pi@pi-lab:~/home-assistant$ docker compose ps"), L("out", "homeassistant   Up 6 days (healthy)"), L("out", "mosquitto       Up 6 days")])])],
    "pi-sensors": [],
    "pi-backup": [],
    "staging-api": [T("staging-api", "terminal", "bash", [shellPane("staging", "/srv/api", "bash", [L("prompt", "deploy@staging:/srv/api$ tail -f logs/api.log"), L("muted", "Disconnected · last seen 14:02 with tmux session `api`; state unknown until reconnect")])])],
  };
}

export interface FileEntry { name: string; depth: number; dir?: boolean; status?: "M" | "A" | "D" }
export const fileTrees: Record<string, FileEntry[]> = {
  "dev-synapse": [{ name: "src", depth: 0, dir: true }, { name: "auth", depth: 1, dir: true }, { name: "session.ts", depth: 1, status: "M" }, { name: "refresh.ts", depth: 1, status: "M" }, { name: "tests", depth: 0, dir: true }, { name: "refresh.test.ts", depth: 1, status: "A" }, { name: "session.test.ts", depth: 1, status: "M" }, { name: "public", depth: 0, dir: true }, { name: "package.json", depth: 0 }, { name: "README.md", depth: 0 }, { name: "AGENTS.md", depth: 0 }],
  "local-tauminus": [{ name: "src", depth: 0, dir: true }, { name: "terminal.tsx", depth: 1 }, { name: "src-tauri", depth: 0, dir: true }, { name: "pty.rs", depth: 1, status: "M" }, { name: "session.rs", depth: 1 }, { name: "package.json", depth: 0 }, { name: "README.md", depth: 0 }],
  "dev-cloudops": [{ name: "src", depth: 0, dir: true }, { name: "runbooks", depth: 1, dir: true }, { name: "index.ts", depth: 1, status: "M" }, { name: "restart-service.md", depth: 1, status: "A" }, { name: "legacy.ts", depth: 1, status: "D" }, { name: "package.json", depth: 0 }],
  "gpu-nlp": [{ name: "configs", depth: 0, dir: true }, { name: "distill.yaml", depth: 1, status: "M" }, { name: "train.py", depth: 0 }, { name: "eval.py", depth: 0 }, { name: "README.md", depth: 0 }],
  "local-synapse": [{ name: "src", depth: 0, dir: true }, { name: "session.ts", depth: 1 }, { name: "package.json", depth: 0 }],
  "prod-storefront": [{ name: "current", depth: 0, dir: true }, { name: "server.js", depth: 1 }, { name: ".env.production", depth: 1 }, { name: "releases", depth: 0, dir: true }],
};

export const fileContents: Record<string, string> = {
  "session.ts": "import { rotateToken } from './refresh';\n\nlet refreshPromise: Promise<string> | null = null;\n\nexport async function refreshSession() {\n  if (refreshPromise) return refreshPromise;\n  refreshPromise = rotateToken().finally(() => {\n    refreshPromise = null;\n  });\n  return refreshPromise;\n}",
  "refresh.ts": "export async function rotateToken() {\n  const res = await fetch('/api/token/refresh', { method: 'POST' });\n  if (res.status === 503) return retryOnReconnect();\n  return (await res.json()).token;\n}",
  "pty.rs": "pub fn resize(&mut self, cols: u16, rows: u16) -> Result<()> {\n    self.master.resize(PtySize { cols, rows, ..Default::default() })?;\n    self.scrollback.reflow(cols);\n    Ok(())\n}",
  "index.ts": "export function findRunbook(id: string): Runbook {\n  const r = runbooks.get(id);\n  return r; // TS2345: r may be undefined\n}",
  "distill.yaml": "teacher: checkpoints/base-7b\nstudent: checkpoints/distill-1b\nlr: 2.0e-5\nepochs: 8\neval_every: 2000",
  "train.py": "def main(cfg):\n    model = load(cfg.student)\n    for epoch in range(cfg.epochs):\n        train_epoch(model, cfg)\n",
};

export interface DiffLine { k: "ctx" | "add" | "del" | "hunk"; n?: number; t: string }
export interface Change { file: string; status: "M" | "A" | "D"; add: number; del: number; diff: DiffLine[] }
const synapseDiff: DiffLine[] = [{ k: "hunk", t: "@@ refreshSession · lines 42–54 @@" }, { k: "ctx", n: 42, t: "export async function refreshSession() {" }, { k: "del", n: 43, t: "−  return await rotateToken();" }, { k: "add", n: 43, t: "+  if (refreshPromise) {" }, { k: "add", n: 44, t: "+    return refreshPromise;" }, { k: "add", n: 45, t: "+  }" }, { k: "ctx", n: 46, t: " " }, { k: "add", n: 47, t: "+  refreshPromise = rotateToken()" }, { k: "add", n: 48, t: "+    .finally(() => {" }, { k: "add", n: 49, t: "+      refreshPromise = null;" }, { k: "add", n: 50, t: "+    });" }, { k: "ctx", n: 51, t: " " }, { k: "add", n: 52, t: "+  return refreshPromise;" }, { k: "ctx", n: 53, t: "}" }];
const small = (n: number, del: string, add: string): DiffLine[] => [{ k: "hunk", t: `@@ line ${n} @@` }, { k: "del", n, t: `−${del}` }, { k: "add", n, t: `+${add}` }];
export const changes: Record<string, Change[]> = {
  "dev-synapse": [
    { file: "session.ts", status: "M", add: 10, del: 1, diff: synapseDiff },
    { file: "refresh.ts", status: "M", add: 9, del: 6, diff: small(3, "  return (await res.json()).token;", "  if (res.status === 503) return retryOnReconnect();") },
    { file: "refresh.test.ts", status: "A", add: 24, del: 0, diff: [{ k: "hunk", t: "@@ new file @@" }, { k: "add", n: 1, t: "+it('retries once after reconnect', async () => {" }, { k: "add", n: 2, t: "+  expect(await refreshSession()).toBe('t2');" }, { k: "add", n: 3, t: "+});" }] },
    { file: "session.test.ts", status: "M", add: 5, del: 5, diff: small(18, "  expect(signOut).toHaveBeenCalled();", "  expect(signOut).not.toHaveBeenCalled();") },
  ],
  "local-tauminus": [{ file: "pty.rs", status: "M", add: 3, del: 1, diff: small(4, "    Ok(())", "    self.scrollback.reflow(cols);") }],
  "dev-cloudops": [
    { file: "index.ts", status: "M", add: 2, del: 1, diff: small(41, "  return r;", "  if (!r) throw new Error(`Unknown runbook ${id}`);") },
    { file: "restart-service.md", status: "A", add: 14, del: 0, diff: [{ k: "hunk", t: "@@ new file @@" }, { k: "add", n: 1, t: "+# Restart a service safely" }] },
    { file: "legacy.ts", status: "D", add: 0, del: 38, diff: [{ k: "hunk", t: "@@ deleted @@" }, { k: "del", n: 1, t: "−export const legacyRunbooks = [];" }] },
  ],
  "gpu-nlp": [{ file: "distill.yaml", status: "M", add: 1, del: 1, diff: small(3, "lr: 3.0e-5", "lr: 2.0e-5") }],
  "prod-storefront": [{ file: ".env.production", status: "M", add: 1, del: 1, diff: small(7, "WORKERS=6", "WORKERS=8") }],
};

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
export const initialKeys = [{ name: "Work key", sub: "Ed25519 · personal vault" }, { name: "Security key", sub: "FIDO2 · hardware-backed" }, { name: "Production certificate", sub: "OpenSSH certificate · 8h remaining" }];
export const initialTunnels = (): Tunnel[] => [
  { id: "tn1", name: "Synapse web app", hostId: "dev-box", kind: "Local", listen: 4310, target: "127.0.0.1:3000", state: "running", service: "answering", users: [], portId: "pt1" },
  { id: "tn2", name: "PostgreSQL", hostId: "dev-box", kind: "Local", listen: 5433, target: "127.0.0.1:5432", state: "stopped", service: "unknown", users: [], portId: "pt2" },
  { id: "tn3", name: "Cloudops web app", hostId: "dev-box", kind: "Local", listen: 5173, target: "127.0.0.1:5173", state: "running", service: "not responding", users: [], portId: "pt3" },
  { id: "tn4", name: "API docs", hostId: "dev-box", kind: "Local", listen: 4300, target: "127.0.0.1:8080", state: "stopped", service: "unknown", users: [] },
  { id: "tn5", name: "SOCKS proxy", hostId: "gpu-lab", kind: "Dynamic", listen: 1080, target: "any", state: "stopped", service: "unknown", users: [] },
];
export const initialVaults: Vault[] = [
  { id: "personal", name: "Personal vault", scope: "Only you · stored on This computer", locked: false },
  { id: "engineering", name: "Engineering", scope: "Shared vault · 3 members", locked: true },
  { id: "ops", name: "Ops break-glass", scope: "Shared vault · 2 members", locked: false },
];
export const initialIdentities: Identity[] = [
  { id: "work", name: "Work key", type: "Ed25519", vault: "personal", fingerprint: "SHA256:q3Vt1x8m0bZr2KfW9aJp4cLsYhN7dE6uTgQ5oIvRk0M", publicKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIM4f…Qk2 vinh@vinh-pc" },
  { id: "fido", name: "Security key", type: "FIDO2 (ed25519-sk)", vault: "personal", fingerprint: "SHA256:Zx0pL5nWc3Rf8HqT1yVb6KsJ2mDg9AeUo4iE7tQrN8w", publicKey: "sk-ssh-ed25519@openssh.com AAAAGnNr…a9 yubikey-5c" },
  { id: "prodcert", name: "Production certificate", type: "OpenSSH certificate · 8h left", vault: "engineering", fingerprint: "SHA256:Hn6sV2kQ8bRw0LcY3pTf9XjM5eGa1DzU7oKi4NvBq2E" },
  { id: "deploy", name: "Deploy key", type: "RSA 4096", vault: "engineering", fingerprint: "SHA256:Bt8yQ1nKe4Wp7CsL0vRd3MjZ6hXa9FgU2oTi5NqVk7Y" },
];
export const initialHostIdentity: Record<string, string> = { "dev-box": "work", "gpu-lab": "work", "ci-runner-02": "work", "prod-web": "prodcert", staging: "deploy" };
export const initialSnippets = [{ name: "Restart service", cmd: "systemctl restart app" }, { name: "Tail application logs", cmd: "journalctl -u app -f" }, { name: "Disk usage", cmd: "df -h" }, { name: "Git status", cmd: "git status --short" }];
export const sessionLogs = [{ name: "dev-box · Synapse", sub: "Today, 10:42 · 12 min", body: "10:42 $ pnpm test\n✓ session.test.ts (12 tests)\n✓ refresh.test.ts (8 tests)\n\n10:44 $ git diff --stat\n4 files changed, 48 insertions(+)" }, { name: "gpu-lab · NLP", sub: "Today, 09:18 · 34 min", body: "09:18 $ python train.py --config distill.yaml\nepoch 1/8 step 16000 loss 1.512\n09:52 detached · herdr kept the run alive" }, { name: "dev-box · deployment", sub: "Yesterday · bookmarked", body: "17:03 $ ./deploy.sh staging\n✓ migrations 3/3\n✓ health check passed" }];
export const TEAMMATES = ["Linh", "Minh", "Quang", "Thảo"];

/** Agent sessions found on hosts but not attached in a tab. Staging rows are last-known (host offline). */
export const initialDetached = (): AgentSession[] => [
  { id: "s-cloudops-claude", agent: "Claude Code", name: "Fix TS2345 in runbooks/index.ts", hostId: "dev-box", projectId: "dev-cloudops", status: "working", since: "13:55", started: mins("13:52"), runtimeSession: "cloudops-claude" },
  { id: "s-synapse-hermes", agent: "Hermes", name: "Regenerate API reference", hostId: "dev-box", projectId: "dev-synapse", status: "cancelling", since: "14:06", started: mins("13:10"), runtimeSession: "synapse-docs" },
  { id: "s-synapse-omp", agent: "oh-my-pi", name: "Bump pnpm lockfile", hostId: "dev-box", projectId: "dev-synapse", status: "cancelled", since: "11:20", started: mins("11:02"), runtimeSession: "synapse-deps" },
  { id: "s-nlp-sweep", agent: "Codex", name: "Sweep LR for distill-v3", hostId: "gpu-lab", projectId: "gpu-nlp", status: "failed", since: "13:12", started: mins("12:30"), cause: "codex exited 1: rate limit (429) after 3 retries", runtimeSession: "nlp-sweep" },
  { id: "s-pi-opencode", agent: "OpenCode", name: "Clean up automations.yaml", hostId: "pi-lab", projectId: "pi-home", status: "idle", since: "10:05", started: mins("09:40"), runtimeSession: "ha-opencode" },
  { id: "s-ci-codex", agent: "Codex", name: "codex · pid 48211", hostId: "ci-runner-02", projectId: "ci-pipelines", status: "unknown", since: "", started: mins("12:15"), cause: "Process found, no session metadata (plain SSH)" },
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
  { hostId: "dev-box", runtime: "tmux", id: "$3", name: "synapse", created: "09:12", windows: [{ index: 0, name: "dev", cwd: "~/synapse" }, { index: 1, name: "logs", cwd: "/home/vinh/synapse/logs" }] },
  { hostId: "dev-box", runtime: "tmux", id: "$5", name: "work", created: "08:47", windows: [{ index: 0, name: "api", cwd: "~/synapse" }, { index: 1, name: "runbooks", cwd: "~/cloudops-copilot" }, { index: 2, name: "htop" }] },
];
/** What the next Rescan finds per host (mock). Keyed by attempt so Retry can resolve a permission error. */
export function scanResult(hostId: string, attempt: number): { inv: Omit<HostInventory, "scannedAt">; sessions: DiscoveredSession[] } | null {
  if (hostId === "dev-box") return { inv: { hostId, runtimes: [{ name: "tmux", version: "3.4" }] }, sessions: [...initialDiscovered(), { hostId, runtime: "tmux", id: "$7", name: "scratch", created: "14:11", windows: [{ index: 0, name: "zsh", cwd: "~/tmp/scratch" }] }] };
  if (hostId === "db-replica") return attempt < 1
    ? { inv: { hostId, runtimes: [{ name: "tmux", version: "3.3a" }], error: "tmux found, session list denied: permission error on /tmp/tmux-1001" }, sessions: [] }
    : { inv: { hostId, runtimes: [{ name: "tmux", version: "3.3a" }] }, sessions: [{ hostId, runtime: "tmux", id: "$2", name: "lag-watch", created: "12:30", windows: [{ index: 0, name: "psql", cwd: "/var/lib/postgresql/replication" }] }] };
  const base = initialInventory()[hostId]; if (!base) return null;
  const { scannedAt: _s, ...inv } = base; return { inv, sessions: [] };
}
