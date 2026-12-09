/** Mock project trees, Git state and file contents. Paths are project-relative. */
import type { DLine, FNode, GitMark } from "./files-logic";

const f = (name: string, extra: Partial<FNode> = {}): FNode => ({ name, ...extra });
const d = (name: string, children: FNode[], extra: Partial<FNode> = {}): FNode => ({ name, dir: true, children, ...extra });
const many = (prefix: string, n: number, ext: string) => Array.from({ length: n }, (_, i) => f(`${prefix}-${String(i + 1).padStart(3, "0")}.${ext}`));

export const trees: Record<string, FNode[]> = {
  "local-home": [
    d("Desktop", []), d("Documents", [f("invoice-2026-10-tauminus-hosting.pdf"), f("ssh-onboarding-notes.md")], { load: "slow" }),
    d("Downloads", [f("release.tar.gz"), f("settings.json"), f("nginx.conf"), f("db-dump-2026-11-15.sql.gz"), f("README.md"), d("tauminus-0.9.2", [f("tauminus-0.9.2-x64-setup.exe")])]),
    d(".ssh", [f("config"), f("id_ed25519", { readonly: "Private key. Not opened in the editor." }), f("id_ed25519.pub"), f("known_hosts")], { hidden: true }),
    d("AppData", [], { hidden: true, load: "denied", error: "Access to the path 'C:\\Users\\vinh\\AppData\\Local\\Microsoft\\Credentials' is denied." }),
    f(".gitconfig", { hidden: true }),
  ],
  "local-tauminus": [
    d("docs", [d("drafts", [f("commit-panel.md")]), f("architecture.md")]),
    d("scripts", [f("bench-pty.sh"), f("release.sh")]),
    d("src", [
      d("features", [d("inspector", [f("changes.tsx"), f("changes.test.tsx"), f("files.tsx")]), d("workspace", [f("saved.ts"), f("layout.ts")])]),
      f("App.tsx"), f("shell.ts"), f("terminal.tsx"),
    ]),
    d("src-tauri", [d("src", [f("lib.rs"), f("pty.rs"), f("session.rs"), f("vcs.rs")]), d("target", [d("debug", [f("tauminus.exe")])], { ignored: true }), f("Cargo.toml")]),
    d("node_modules", [d("@xterm", [])], { ignored: true }),
    f("package.json"), f("README.md"), f(".gitignore", { hidden: true }), f(".env.local", { hidden: true, ignored: true }),
  ],
  "local-synapse": [d("src", [f("session.ts")]), f("package.json")],
  "dev-synapse": [
    d("src", [d("auth", [f("session.ts"), f("refresh.ts")]), f("index.ts")]),
    d("tests", [f("refresh.test.ts"), f("session.test.ts"), d("fixtures", many("token-response", 120, "json"))]),
    f("package.json"), f("README.md"), f(".env.local", { hidden: true }), d("node_modules", [], { hidden: true, load: "slow" }),
  ],
  "dev-cloudops": [
    d("src", [
      d("runbooks", [
        d("providers", [
          d("aws", [f("ec2-instance-restart-with-health-check.ts"), f("rds-failover-dry-run-with-connection-drain.ts")]),
          d("gcp", [f("compute-engine-rolling-restart.ts")]),
        ]),
        f("index.ts"), f("restart-service.md"), f("legacy.ts"),
      ]),
    ]),
    f("package.json"), f("tsconfig.json"),
  ],
  "gpu-nlp": [d("configs", [f("distill.yaml")]), f("train.py"), f("eval.py"), f("README.md")],
  "prod-storefront": [
    d("current", [f("server.js", { readonly: "Read-only: owned by root, deploy has read access (-r--r--r--)" }), f(".env.production")]),
    d("releases", [], { load: "denied", error: "ls: cannot open directory '/srv/storefront/releases': Permission denied" }),
  ],
  "ci-pipelines": [d(".github", [d("workflows", [f("build.yml"), f("nightly-e2e.yml")])], { hidden: true }), f("Makefile"), f("README.md")],
  "ci-billing": [d("scripts", [f("backfill-invoice-items-for-migrated-accounts.ts")]), f("dry-run.log"), f("package.json")],
  "db-ops": [f("recovery.conf"), f("replica-lag-check.sh")],
  "edge-config": [d("sites-enabled", [f("api.example.net.conf"), f("static.example.net.conf")]), f("nginx.conf")],
  "edge-logs": [f("access.log"), f("error.log")],
  "pi-home": [f("configuration.yaml"), f("automations.yaml"), f("docker-compose.yml")],
  "pi-sensors": [],
  "pi-backup": [f("nightly-rsync.sh")],
  "staging-api": [],
};

export const gitMarks: Record<string, Record<string, GitMark>> = {
  "dev-synapse": { "src/auth/session.ts": "M", "src/auth/refresh.ts": "M", "tests/refresh.test.ts": "A", "tests/session.test.ts": "M" },
  "local-tauminus": {
    "src-tauri/src/pty.rs": "M", "src-tauri/src/session.rs": "M", "src/terminal.tsx": "M", "src/features/workspace/saved.ts": "M", "package.json": "M",
    "src/features/inspector/changes.tsx": "A", "src-tauri/src/vcs.rs": "A", "src/ssh-dialog.tsx": "D", "src/shell.ts": "R",
    "docs/drafts/commit-panel.md": "?", "scripts/bench-pty.sh": "?", "src/features/inspector/changes.test.tsx": "?",
  },
  "dev-cloudops": { "src/runbooks/index.ts": "M", "src/runbooks/restart-service.md": "A", "src/runbooks/legacy.ts": "D", "src/runbooks/providers/aws/ec2-instance-restart-with-health-check.ts": "R", "src/runbooks/providers/gcp/compute-engine-rolling-restart.ts": "U" },
  "gpu-nlp": { "configs/distill.yaml": "M" },
  "prod-storefront": { "current/.env.production": "M" },
};

export const contents: Record<string, string> = {
  "src/auth/session.ts": "import { rotateToken } from './refresh';\n\nlet refreshPromise: Promise<string> | null = null;\n\n// One refresh in flight; concurrent callers share it.\nexport async function refreshSession() {\n  if (refreshPromise) return refreshPromise;\n  refreshPromise = rotateToken().finally(() => {\n    refreshPromise = null;\n  });\n  return refreshPromise;\n}\n",
  "src/auth/refresh.ts": "export async function rotateToken() {\n  const res = await fetch('/api/token/refresh', { method: 'POST' });\n  if (res.status === 503) return retryOnReconnect();\n  return (await res.json()).token;\n}\n",
  "src-tauri/src/pty.rs": "pub fn resize(&mut self, cols: u16, rows: u16) -> Result<()> {\n    self.master.resize(PtySize { cols, rows, ..Default::default() })?;\n    self.scrollback.reflow(cols);\n    Ok(())\n}\n",
  "src/runbooks/index.ts": "export function findRunbook(id: string): Runbook {\n  const r = runbooks.get(id);\n  if (!r) throw new Error(`Unknown runbook ${id}`);\n  return r;\n}\n",
  "src/runbooks/providers/aws/ec2-instance-restart-with-health-check.ts": "import { EC2 } from '@aws-sdk/client-ec2';\n\n// Restart one instance, then wait for the target group to report healthy.\nexport async function restartWithHealthCheck(id: string, targetGroup: string) {\n  await new EC2({}).rebootInstances({ InstanceIds: [id] });\n  return waitHealthy(targetGroup, { timeoutMs: 300000 });\n}\n",
  "src/runbooks/providers/gcp/compute-engine-rolling-restart.ts": "export async function rollingRestart(group: string) {\n<<<<<<< HEAD\n  const batch = 1;\n=======\n  const batch = Math.ceil(size / 4);\n>>>>>>> origin/main\n  return restartGroup(group, { batch });\n}\n",
  "configs/distill.yaml": "teacher: checkpoints/base-7b\nstudent: checkpoints/distill-1b\nlr: 2.0e-5\nepochs: 8\neval_every: 2000\n",
  "train.py": "def main(cfg):\n    model = load(cfg.student)\n    for epoch in range(cfg.epochs):\n        train_epoch(model, cfg)  # 8 epochs on 4x A100\n",
  "current/.env.production": "NODE_ENV=production\nPORT=8080\nDATABASE_URL=postgres://storefront@db-primary.internal:5432/storefront\nREDIS_URL=redis://cache.internal:6379\nSESSION_SECRET=••••••••••••••••\n# workers per instance\nWORKERS=8\n",
  "current/server.js": "const app = require('./app');\nconst port = process.env.PORT || 8080;\napp.listen(port, () => console.log(`storefront on ${port}`));\n",
  ".gitconfig": "[user]\n\tname = Vinh Tran\n\temail = vinh@example.com\n[core]\n\tautocrlf = true\n",
  ".ssh/config": "Host dev-box\n  HostName 10.24.0.8\n  User vinh\n  IdentityFile ~/.ssh/id_ed25519\n\nHost gpu-lab\n  HostName gpu.internal\n  User vinh\n",
};

/** Paths whose save fails, with the real-looking error. Retry fails again; Save as writes elsewhere. */
export const saveDenied: Record<string, string> = {
  "prod-storefront:current/.env.production": "Permission denied: /srv/storefront/current/.env.production",
};

const S = (k: DLine["k"], t: string, o?: number, n?: number): DLine => ({ k, t, ...(o !== undefined ? { o } : {}), ...(n !== undefined ? { n } : {}) });
export interface FileChange { path: string; status: GitMark; add: number; del: number; from?: string; diff: DLine[] }
export const fileChanges: Record<string, FileChange[]> = {
  "dev-synapse": [
    { path: "src/auth/session.ts", status: "M", add: 5, del: 1, diff: [S("hunk", "@@ -3,6 +3,10 @@ refreshSession"), S("ctx", "let refreshPromise: Promise<string> | null = null;", 3, 3), S("ctx", "", 4, 4), S("add", "// One refresh in flight; concurrent callers share it.", undefined, 5), S("ctx", "export async function refreshSession() {", 5, 6), S("del", "  return await rotateToken();", 6), S("add", "  if (refreshPromise) return refreshPromise;", undefined, 7), S("add", "  refreshPromise = rotateToken().finally(() => {", undefined, 8), S("add", "    refreshPromise = null;", undefined, 9), S("add", "  });", undefined, 10), S("ctx", "}", 7, 12)] },
    { path: "src/auth/refresh.ts", status: "M", add: 1, del: 1, diff: [S("hunk", "@@ -2,3 +2,3 @@ rotateToken"), S("ctx", "  const res = await fetch('/api/token/refresh', { method: 'POST' });", 2, 2), S("del", "  if (!res.ok) throw new Error('refresh failed');", 3), S("add", "  if (res.status === 503) return retryOnReconnect();", undefined, 3), S("ctx", "  return (await res.json()).token;", 4, 4)] },
    { path: "tests/refresh.test.ts", status: "A", add: 3, del: 0, diff: [S("hunk", "@@ -0,0 +1,3 @@ new file"), S("add", "it('retries once after reconnect', async () => {", undefined, 1), S("add", "  expect(await refreshSession()).toBe('t2');", undefined, 2), S("add", "});", undefined, 3)] },
    { path: "tests/session.test.ts", status: "M", add: 1, del: 1, diff: [S("hunk", "@@ -18,1 +18,1 @@"), S("del", "  expect(signOut).toHaveBeenCalled();", 18), S("add", "  expect(signOut).not.toHaveBeenCalled();", undefined, 18)] },
  ],
  "local-tauminus": [
    { path: "src-tauri/src/pty.rs", status: "M", add: 1, del: 0, diff: [S("hunk", "@@ -2,2 +2,3 @@ resize"), S("ctx", "    self.master.resize(PtySize { cols, rows, ..Default::default() })?;", 2, 2), S("add", "    self.scrollback.reflow(cols);", undefined, 3), S("ctx", "    Ok(())", 3, 4)] },
    { path: "src-tauri/src/session.rs", status: "M", add: 3, del: 1, diff: [S("hunk", "@@ -14,4 +14,6 @@ restore"), S("ctx", "pub fn restore(&self, id: SessionId) -> Result<Attach> {", 14, 14), S("del", "    let s = self.spawn(id)?;", 15), S("add", "    if let Some(s) = self.live.get(&id) {", undefined, 15), S("add", "        return Ok(s.attach());", undefined, 16), S("add", "    }", undefined, 17), S("ctx", "    Ok(s.attach())", 16, 18)] },
    { path: "src/terminal.tsx", status: "M", add: 2, del: 2, diff: [S("hunk", "@@ -31,5 +31,5 @@ TerminalView"), S("ctx", "  useLayoutEffect(() => {", 31, 31), S("del", "    const fit = new FitAddon();", 32), S("del", "    term.loadAddon(fit);", 33), S("add", "    const fit = controller.fit;", undefined, 32), S("add", "    controller.attach(host.current!);", undefined, 33), S("ctx", "    return () => controller.detach();", 34, 34)] },
    { path: "src/features/workspace/saved.ts", status: "M", add: 1, del: 1, diff: [S("hunk", "@@ -8,1 +8,1 @@ SAVED_KEY"), S("del", "export const SAVED_KEY = \"tau.workspace.v2\";", 8), S("add", "export const SAVED_KEY = \"tau.workspace.v3\";", undefined, 8)] },
    { path: "package.json", status: "M", add: 1, del: 1, diff: [S("hunk", "@@ -18,1 +18,1 @@ dependencies"), S("del", "    \"@xterm/xterm\": \"^5.5.0\",", 18), S("add", "    \"@xterm/xterm\": \"^5.6.0\",", undefined, 18)] },
    { path: "src/features/inspector/changes.tsx", status: "A", add: 4, del: 0, diff: [S("hunk", "@@ -0,0 +1,4 @@ new file"), S("add", "export function ChangesPanel() {", undefined, 1), S("add", "  const groups = changeGroups(useChanges());", undefined, 2), S("add", "  return <ChangeTree groups={groups} />;", undefined, 3), S("add", "}", undefined, 4)] },
    { path: "src-tauri/src/vcs.rs", status: "A", add: 3, del: 0, diff: [S("hunk", "@@ -0,0 +1,3 @@ new file"), S("add", "pub fn status(repo: &Path) -> Result<Vec<Change>> {", undefined, 1), S("add", "    git::porcelain_v2(repo)", undefined, 2), S("add", "}", undefined, 3)] },
    { path: "src/ssh-dialog.tsx", status: "D", add: 0, del: 2, diff: [S("hunk", "@@ -1,2 +0,0 @@ deleted"), S("del", "// Replaced by Add host.", 1), S("del", "export function SshDialog() { return null; }", 2)] },
    { path: "src/shell.ts", from: "src/app-shell.ts", status: "R", add: 1, del: 1, diff: [S("hunk", "@@ -1,2 +1,2 @@ renamed from app-shell.ts"), S("del", "export class Shell {", 1), S("add", "export class AppShell {", undefined, 1), S("ctx", "  readonly actions = new Actions();", 2, 2)] },
    { path: "docs/drafts/commit-panel.md", status: "?", add: 3, del: 0, diff: [S("hunk", "@@ -0,0 +1,3 @@ untracked"), S("add", "# Commit panel", undefined, 1), S("add", "", undefined, 2), S("add", "Change lists with checkboxes, then the message and Commit.", undefined, 3)] },
    { path: "scripts/bench-pty.sh", status: "?", add: 2, del: 0, diff: [S("hunk", "@@ -0,0 +1,2 @@ untracked"), S("add", "#!/usr/bin/env bash", undefined, 1), S("add", "cargo bench -p tauminus-pty -- resize", undefined, 2)] },
    { path: "src/features/inspector/changes.test.tsx", status: "?", add: 3, del: 0, diff: [S("hunk", "@@ -0,0 +1,3 @@ untracked"), S("add", "it(\"keeps unversioned files out by default\", () => {", undefined, 1), S("add", "  expect(defaultIncluded(sample)).not.toContain(\"notes.md\");", undefined, 2), S("add", "});", undefined, 3)] },
  ],
  "dev-cloudops": [
    { path: "src/runbooks/index.ts", status: "M", add: 1, del: 0, diff: [S("hunk", "@@ -2,2 +2,3 @@ findRunbook"), S("ctx", "  const r = runbooks.get(id);", 2, 2), S("add", "  if (!r) throw new Error(`Unknown runbook ${id}`);", undefined, 3), S("ctx", "  return r;", 3, 4)] },
    { path: "src/runbooks/restart-service.md", status: "A", add: 2, del: 0, diff: [S("hunk", "@@ -0,0 +1,2 @@ new file"), S("add", "# Restart a service safely", undefined, 1), S("add", "Drain, restart, wait for health, then undrain.", undefined, 2)] },
    { path: "src/runbooks/legacy.ts", status: "D", add: 0, del: 1, diff: [S("hunk", "@@ -1,1 +0,0 @@ deleted"), S("del", "export const legacyRunbooks = [];", 1)] },
    { path: "src/runbooks/providers/aws/ec2-instance-restart-with-health-check.ts", from: "src/runbooks/providers/aws/ec2-restart.ts", status: "R", add: 2, del: 1, diff: [S("hunk", "@@ -3,2 +3,3 @@ renamed from ec2-restart.ts"), S("del", "export async function restart(id: string) {", 3), S("add", "// Restart one instance, then wait for the target group to report healthy.", undefined, 3), S("add", "export async function restartWithHealthCheck(id: string, targetGroup: string) {", undefined, 4), S("ctx", "  await new EC2({}).rebootInstances({ InstanceIds: [id] });", 4, 5)] },
    { path: "src/runbooks/providers/gcp/compute-engine-rolling-restart.ts", status: "U", add: 0, del: 0, diff: [S("hunk", "@@@ -1,6 -1,6 +1,14 @@@"), S("ctx", "<<<<<<< HEAD", 2, 2), S("ctx", "  const batch = 1;", 3, 3), S("ctx", "=======", 4, 4), S("ctx", "  const batch = Math.ceil(size / 4);", 5, 5), S("ctx", ">>>>>>> origin/main", 6, 6)] },
  ],
  "gpu-nlp": [{ path: "configs/distill.yaml", status: "M", add: 1, del: 1, diff: [S("hunk", "@@ -3,1 +3,1 @@"), S("del", "lr: 3.0e-5", 3), S("add", "lr: 2.0e-5", undefined, 3)] }],
  "prod-storefront": [{ path: "current/.env.production", status: "M", add: 1, del: 1, diff: [S("hunk", "@@ -7,1 +7,1 @@"), S("del", "WORKERS=6", 7), S("add", "WORKERS=8", undefined, 7)] }],
};

/** Message of the last commit on each repository, offered when Amend is checked. */
export const lastCommitMessage: Record<string, string> = {
  "local-tauminus": "fix(pty): keep scrollback when the window resizes",
  "dev-synapse": "test(auth): cover the refresh race",
  "dev-cloudops": "feat(runbooks): add the GCP rolling restart",
  "gpu-nlp": "chore(configs): lower distill epochs",
  "prod-storefront": "chore(env): raise workers to 6",
};

/* ---------- Text for every text file, so any source file opens in the editor ---------- */
const BINARY = /\.(gz|tgz|zip|tar|7z|exe|dll|so|dylib|bin|pdf|png|jpe?g|gif|webp|ico|woff2?|ttf|sqlite|db|wasm|class|jar|pyc|o|a)$/i;
/** True for formats the editor cannot show as text. */
export const isBinaryPath = (path: string) => BINARY.test(path);
const base = (p: string) => p.split("/").pop() ?? p;
const stem = (p: string) => base(p).replace(/\.[^.]+$/, "").replace(/\.test$/, "");
const camel = (s: string) => s.replace(/[-_.]+(\w)/g, (_, c: string) => c.toUpperCase());

/** Plausible text for a file the mock has no fixed content for, by its extension. Null for binary formats. */
export function textOf(path: string): string | null {
  if (path in contents) return contents[path]!;
  if (isBinaryPath(path)) return null;
  const n = base(path), s = stem(path), fn = camel(s);
  if (/\.test\.(ts|tsx|js)$/.test(n)) return `import { describe, expect, it } from "vitest";\nimport { ${fn} } from "../src/${s}";\n\ndescribe("${s}", () => {\n  it("returns a value", () => {\n    expect(${fn}()).toBeDefined();\n  });\n});\n`;
  if (n === "index.ts" || n === "index.js") return `export * from "./auth/session";\nexport * from "./auth/refresh";\n\nexport const version = "0.4.2";\n`;
  if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(n)) return `/** ${s} */\nexport function ${fn}(): string {\n  return "${s}";\n}\n`;
  if (n === "package.json") return `{\n  "name": "synapse",\n  "version": "0.4.2",\n  "private": true,\n  "type": "module",\n  "scripts": {\n    "dev": "vite",\n    "build": "tsc && vite build",\n    "test": "vitest run"\n  },\n  "dependencies": {\n    "zod": "^3.23.8"\n  },\n  "devDependencies": {\n    "typescript": "^5.6.3",\n    "vitest": "^2.1.4"\n  }\n}\n`;
  if (/\.json$/.test(n)) return `{\n  "name": "${s}",\n  "enabled": true\n}\n`;
  if (/^readme\.md$/i.test(n)) return `# ${s === "README" ? "Project" : s}\n\nHow to run it locally:\n\n\`\`\`sh\npnpm install\npnpm dev\n\`\`\`\n\nTests run with \`pnpm test\`.\n`;
  if (/\.md$/.test(n)) return `# ${s}\n\nNotes.\n`;
  if (/\.(ya?ml)$/.test(n)) return `name: ${s}\non:\n  push:\n    branches: [main]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: make test\n`;
  if (/\.py$/.test(n)) return `def ${s.replace(/\W/g, "_")}():\n    return None\n\n\nif __name__ == "__main__":\n    ${s.replace(/\W/g, "_")}()\n`;
  if (/\.rs$/.test(n)) return `pub fn ${s.replace(/\W/g, "_")}() -> &'static str {\n    "${s}"\n}\n`;
  if (/\.toml$/.test(n)) return `[package]\nname = "${s}"\nversion = "0.1.0"\nedition = "2024"\n`;
  if (n === "Makefile") return `test:\n\tpnpm test\n\nbuild:\n\tpnpm build\n`;
  if (/\.(sh|bash|zsh)$/.test(n)) return `#!/usr/bin/env bash\nset -euo pipefail\n\necho "${s}"\n`;
  return `# ${n}\n`;
}
