/** Tauminus mock data. Linked by ids: Host → Project → Tab → Pane. No backend. */

export type HostStatus = "connected" | "reconnecting" | "offline";
export type Runtime = "tmux" | "herdr" | "ssh" | "local";
export interface Host {
  id: string; name: string; kind: "local" | "ssh"; os: string; user: string; addr: string;
  shells: string[]; defaultShell: string; agents: string[]; runtime: Runtime;
  status: HostStatus; env?: "production"; home: string; group?: string;
}
export interface Project { id: string; hostId: string; name: string; path: string; branch?: string; preview?: "healthy" | "building" | "failed" }

export type LineKind = "out" | "ok" | "err" | "muted" | "prompt" | "user" | "title" | "rule";
export interface Line { k: LineKind; t: string }
export interface Question { text: string; options: string[] }
export type PaneStatus = "needs-input" | "working" | "done" | "passed" | "failed" | "connected" | "running";
export interface Pane { id: string; title: string; kind: "shell" | "agent"; shell?: string; agent?: string; status: PaneStatus; lines: Line[]; question?: Question }
export type TabType = "terminal" | "agent" | "preview" | "settings";
export interface Tab { id: string; projectId: string; type: TabType; name: string; panes: Pane[]; layout: "rows" | "cols" }

export const AGENTS = ["Claude Code", "Codex", "OpenCode", "Hermes", "oh-my-pi", "Pi", "Cursor"] as const;
export const AGENT_CMD: Record<string, string> = { "Claude Code": "claude", Codex: "codex", OpenCode: "opencode", Hermes: "hermes", "oh-my-pi": "omp", Pi: "pi", Cursor: "agent" };
export const shellLabel = (s: string) => (s === "pwsh" ? "PowerShell" : s);

export const LOCAL_ID = "local";
export const HOME_PROJECT = "local-home";

export const hosts: Host[] = [
  { id: LOCAL_ID, name: "This computer", kind: "local", os: "Windows 11", user: "vinh", addr: "", shells: ["pwsh", "cmd", "bash"], defaultShell: "pwsh", agents: ["Claude Code", "Codex", "OpenCode"], runtime: "local", status: "connected", home: "C:/Users/vinh" },
  { id: "dev-box", name: "dev-box", kind: "ssh", os: "Ubuntu 24.04", user: "vinh", addr: "10.24.0.8", shells: ["bash", "zsh", "pwsh"], defaultShell: "bash", agents: ["Claude Code", "Codex", "OpenCode", "Hermes", "oh-my-pi"], runtime: "tmux", status: "connected", home: "/home/vinh", group: "Development" },
  { id: "gpu-lab", name: "gpu-lab", kind: "ssh", os: "Ubuntu 22.04", user: "vinh", addr: "gpu.internal", shells: ["bash", "zsh"], defaultShell: "bash", agents: ["Codex", "OpenCode"], runtime: "herdr", status: "connected", home: "/home/vinh", group: "Development" },
  { id: "prod-web", name: "prod-web", kind: "ssh", os: "Debian 12", user: "deploy", addr: "prod-web-1.internal", shells: ["bash"], defaultShell: "bash", agents: ["Claude Code"], runtime: "tmux", status: "connected", env: "production", home: "/srv", group: "Production" },
  { id: "staging", name: "staging", kind: "ssh", os: "Ubuntu 24.04", user: "deploy", addr: "staging.internal", shells: ["bash", "zsh"], defaultShell: "bash", agents: ["Claude Code", "Codex"], runtime: "tmux", status: "offline", home: "/srv", group: "Production" },
];

export const projects: Project[] = [
  { id: HOME_PROJECT, hostId: LOCAL_ID, name: "Home", path: "C:/Users/vinh" },
  { id: "local-tauminus", hostId: LOCAL_ID, name: "tauminus", path: "C:/work/tauminus", branch: "main", preview: "building" },
  { id: "local-synapse", hostId: LOCAL_ID, name: "Synapse", path: "C:/work/synapse", branch: "main" },
  { id: "dev-synapse", hostId: "dev-box", name: "Synapse", path: "~/synapse", branch: "fix/auth-refresh", preview: "healthy" },
  { id: "dev-cloudops", hostId: "dev-box", name: "cloudops-copilot", path: "~/cloudops-copilot", branch: "feat/runbooks", preview: "failed" },
  { id: "gpu-nlp", hostId: "gpu-lab", name: "NLP", path: "~/NLP", branch: "exp/distill-v3" },
  { id: "prod-storefront", hostId: "prod-web", name: "storefront", path: "/srv/storefront", branch: "release/2.14" },
  { id: "staging-api", hostId: "staging", name: "api", path: "/srv/api", branch: "main" },
];

const L = (k: LineKind, t: string): Line => ({ k, t });
const prompt = (h: Host, path: string, shell: string) => (shell === "pwsh" ? `PS ${path}>` : shell === "cmd" ? `${path.replaceAll("/", "\\")}>` : `${h.user}@${h.name === "This computer" ? "vinh-pc" : h.name}:${path} $`);
export const promptFor = (hostId: string, path: string, shell: string) => prompt(hosts.find((h) => h.id === hostId) ?? hosts[0]!, path, shell);

let seq = 100;
export const uid = (p = "t") => `${p}${++seq}`;

export function shellPane(hostId: string, path: string, shell: string, history: Line[] = [], title?: string): Pane {
  return { id: uid("p"), title: title ?? shellLabel(shell), kind: "shell", shell, status: "connected", lines: history };
}
export function agentPane(agent: string, path: string, lines?: Line[], question?: Question, status: PaneStatus = "running"): Pane {
  return { id: uid("p"), title: agent, kind: "agent", agent, status, lines: lines ?? [L("prompt", `$ ${AGENT_CMD[agent] ?? agent}`), L("title", agent), L("out", `Ready in ${path}`)], ...(question ? { question } : {}) };
}

/** Initial tabs per project. Every project keeps its own tab set (spec §5). */
export function initialTabs(): Record<string, Tab[]> {
  const h = (id: string) => hosts.find((x) => x.id === id)!;
  const T = (projectId: string, type: TabType, name: string, panes: Pane[], layout: "rows" | "cols" = "rows"): Tab => ({ id: uid("t"), projectId, type, name, panes, layout });
  return {
    [HOME_PROJECT]: [T(HOME_PROJECT, "terminal", "pwsh", [shellPane(LOCAL_ID, "C:/Users/vinh", "pwsh", [L("muted", "PowerShell 7.4.6 · This computer"), L("prompt", "PS C:/Users/vinh> ")])])],
    "local-tauminus": [
      T("local-tauminus", "terminal", "pwsh", [shellPane(LOCAL_ID, "C:/work/tauminus", "pwsh", [L("prompt", "PS C:/work/tauminus> git status"), L("out", "On branch main · up to date with origin/main"), L("out", "  modified:   src-tauri/src/pty.rs"), L("prompt", "PS C:/work/tauminus> pnpm tauri dev"), L("muted", "  VITE ready in 412 ms · Compiling tauminus v0.4.0"), L("ok", "  Finished dev profile in 18.4s · window opened")]), shellPane(LOCAL_ID, "C:/work/tauminus", "bash", [L("prompt", "vinh@vinh-pc:C:/work/tauminus $ cargo nextest run"), L("ok", "  PASS [0.21s] pty::resize_preserves_scrollback"), L("err", "  FAIL [1.02s] session::restore_attaches_existing"), L("err", "error: test run failed · 1 failed, 41 passed")], "Tests")], "cols"),
      T("local-tauminus", "preview", "Web preview", []),
    ],
    "local-synapse": [T("local-synapse", "terminal", "bash", [shellPane(LOCAL_ID, "C:/work/synapse", "bash", [L("prompt", "vinh@vinh-pc:C:/work/synapse $ git pull"), L("out", "Already up to date.")])])],
    "dev-synapse": [
      T("dev-synapse", "agent", "Claude Code", [
        agentPane("Claude Code", "~/synapse", [L("title", "✳ Claude Code"), L("muted", "Synapse · fix/auth-refresh"), L("rule", ""), L("user", "❯ Fix token refresh without signing users out."), L("out", "I traced the refresh flow. Two requests can rotate\nthe same token at once."), L("ok", "✓ Read src/auth/session.ts"), L("ok", "✓ Updated refresh lock and retry handling"), L("ok", "✓ Added 3 regression tests")], { text: "Keep users signed in when the network is offline?", options: ["Keep the session; retry on reconnect", "Sign out after the token expires"] }, "needs-input"),
        { ...shellPane("dev-box", "~/synapse", "bash", [L("prompt", "vinh@dev-box ~/synapse $ pnpm test"), L("ok", "✓ session.test.ts (12 tests)"), L("ok", "✓ refresh.test.ts (8 tests)"), L("out", "Tests  20 passed · 1.42s")], "Tests"), status: "passed" },
      ]),
      T("dev-synapse", "agent", "Codex", [agentPane("Codex", "~/synapse", [L("prompt", "$ codex"), L("title", "Codex"), L("user", "❯ Add rate-limit headers to /api/session"), L("ok", "✓ Updated src/api/session.ts"), L("ok", "✓ Tests passed (6)"), L("out", "Done · 2 files changed, +18 −3")], undefined, "done")]),
      T("dev-synapse", "preview", "Web preview", []),
    ],
    "dev-cloudops": [
      T("dev-cloudops", "terminal", "bash", [shellPane("dev-box", "~/cloudops-copilot", "bash", [L("prompt", "vinh@dev-box ~/cloudops-copilot $ pnpm build"), L("err", "error TS2345: Argument of type 'Runbook | undefined' is not assignable"), L("err", "  src/runbooks/index.ts:41:18"), L("muted", "Build failed · exit 1")])]),
      T("dev-cloudops", "preview", "Web preview", []),
    ],
    "gpu-nlp": [
      T("gpu-nlp", "agent", "Codex", [agentPane("Codex", "~/NLP", [L("title", "Codex"), L("muted", "NLP · exp/distill-v3"), L("rule", ""), L("user", "❯ Evaluate the distilled checkpoint against the baseline."), L("ok", "✓ Loaded checkpoint step-48000"), L("ok", "✓ Ran smoke eval on 200 samples")], { text: "Which evaluation dataset should I use for the full run?", options: ["mmlu-lite (fast, 14k rows)", "full eval suite (2h on 2×A100)"] }, "needs-input")]),
      T("gpu-nlp", "terminal", "train", [{ ...shellPane("gpu-lab", "~/NLP", "bash", [L("prompt", "vinh@gpu-lab ~/NLP $ python train.py --config distill.yaml"), L("out", "epoch 3/8  step 48000  loss 1.284  lr 2.0e-5"), L("out", "epoch 3/8  step 48200  loss 1.279  lr 2.0e-5"), L("muted", "GPU0 97% · GPU1 96% · 71.2 GiB / 80 GiB")], "train"), status: "running" }]),
    ],
    "prod-storefront": [T("prod-storefront", "terminal", "bash", [shellPane("prod-web", "/srv/storefront", "bash", [L("prompt", "deploy@prod-web:/srv/storefront $ journalctl -u storefront -n 3"), L("out", "Nov 16 13:58 storefront[2211]: GET /checkout 200 41ms"), L("out", "Nov 16 13:58 storefront[2211]: GET /api/cart 200 12ms"), L("out", "Nov 16 13:59 storefront[2211]: worker pool healthy (8/8)")])])],
    "staging-api": [T("staging-api", "terminal", "bash", [shellPane("staging", "/srv/api", "bash", [L("prompt", "deploy@staging:/srv/api $ tail -f logs/api.log"), L("muted", "Connection lost · tmux session kept running on staging")])])],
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
  { id: "pt1", projectId: "dev-synapse", name: "Web app", icon: "globe", remote: "dev-box:3000", local: "this device:4300", on: true, preview: true },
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
  { id: "staging", name: "staging", sub: "deploy@staging.internal", proto: "SSH", group: "Production" },
];
export const sftpEntries: [string, string, string][] = [["folder", "build", "Folder"], ["folder", "config", "Folder"], ["folder", "src", "Folder"], ["json", "settings.json", "2.4 KB"], ["archive", "release.tar.gz", "18.2 MB"], ["text", "README.md", "4.1 KB"]];
export interface Transfer { id: string; file: string; size: string; route: string; state: "done" | "failed" | "active" }
export const initialTransfers: Transfer[] = [
  { id: "x1", file: "release.tar.gz", size: "18.2 MB", route: "This computer → dev-box", state: "done" },
  { id: "x2", file: "nginx.conf", size: "1.8 KB", route: "This computer → dev-box:/etc/", state: "failed" },
];
export const initialKeys = [{ name: "Work key", sub: "Ed25519 · personal vault" }, { name: "Security key", sub: "FIDO2 · hardware-backed" }, { name: "Production certificate", sub: "OpenSSH certificate · 8h remaining" }];
export interface Tunnel { name: string; type: string; route: string; on: boolean }
export const initialTunnels: Tunnel[] = [
  { name: "Web app", type: "Local", route: "This device:4300 → dev-box:3000", on: true },
  { name: "Database", type: "Local", route: "This device:5433 → dev-box:5432", on: false },
  { name: "SOCKS proxy", type: "Dynamic", route: "This device:1080 → dev-box", on: false },
];
export const initialSnippets = [{ name: "Restart service", cmd: "systemctl restart app" }, { name: "Tail application logs", cmd: "journalctl -u app -f" }, { name: "Disk usage", cmd: "df -h" }, { name: "Git status", cmd: "git status --short" }];
export const sessionLogs = [{ name: "dev-box · Synapse", sub: "Today, 10:42 · 12 min", body: "10:42 $ pnpm test\n✓ session.test.ts (12 tests)\n✓ refresh.test.ts (8 tests)\n\n10:44 $ git diff --stat\n4 files changed, 48 insertions(+)" }, { name: "gpu-lab · NLP", sub: "Today, 09:18 · 34 min", body: "09:18 $ python train.py --config distill.yaml\nepoch 1/8 step 16000 loss 1.512\n09:52 detached · herdr kept the run alive" }, { name: "dev-box · deployment", sub: "Yesterday · bookmarked", body: "17:03 $ ./deploy.sh staging\n✓ migrations 3/3\n✓ health check passed" }];
export const shareParticipants = [{ name: "Linh", initial: "L", role: "viewer" as const }, { name: "Minh", initial: "M", role: "view-only" as const }];
