import type { Dep } from "./settings-logic";

/** Review-layer outcomes for checks and updates (applies to Host dependencies and Application update). */
export const DEP_SCENARIOS = [["success", "Update succeeds"], ["no-update", "No update"], ["offline", "Host / network offline"], ["permission", "Missing permission"], ["sessions", "Sessions running"], ["failed", "Update fails"]] as const;
export type DepScenario = (typeof DEP_SCENARIOS)[number][0];

const d = (x: Partial<Dep> & Pick<Dep, "hostId" | "name" | "source" | "state" | "compat">): Dep => ({ permission: { needs: "sudo", ok: true }, phase: "idle", log: [], checkedAt: "13:50", ...x });
/** Mock dependency inventory. Versions agree with the shared host inventory (data.ts initialInventory). */
export const initialDeps = (): Dep[] => [
  d({ hostId: "local", name: "tmux", source: "none", state: "unsupported", compat: "Windows has no native tmux", unsupportedWhy: "tmux does not run natively on Windows; use it inside WSL" }),
  d({ hostId: "local", name: "Herdr Core", source: "herdr-installer", state: "not-installed", compat: "Windows 11 x64 supported", permission: { needs: "user", ok: true }, available: "0.10.1" }),
  d({ hostId: "dev-box", name: "tmux", installed: "3.4", available: "3.4", source: "apt", state: "up-to-date", compat: "Compatible (≥ 3.2 required)" }),
  d({ hostId: "dev-box", name: "Herdr Core", source: "herdr-installer", state: "not-installed", compat: "Ubuntu 24.04 x64 supported", permission: { needs: "user", ok: true }, available: "0.10.1" }),
  d({ hostId: "gpu-lab", name: "tmux", source: "apt", state: "not-installed", compat: "Ubuntu 22.04 ships 3.2a", available: "3.2a" }),
  d({ hostId: "gpu-lab", name: "Herdr Core", installed: "0.9.2", available: "0.10.1", source: "herdr-installer", state: "update-available", compat: "Compatible", permission: { needs: "user", ok: true }, checkedAt: "13:31" }),
  d({ hostId: "prod-web", name: "tmux", installed: "3.3a", available: "3.3a", source: "apt", state: "up-to-date", compat: "Compatible", checkedAt: "13:12" }),
  d({ hostId: "prod-web", name: "Herdr Core", source: "herdr-installer", state: "not-installed", compat: "Debian 12 x64 supported", permission: { needs: "user", ok: true }, available: "0.10.1", checkedAt: "13:12" }),
  d({ hostId: "db-replica", name: "tmux", installed: "3.3a", source: "manual", state: "unknown", compat: "Built from source in /usr/local/bin", checkedAt: "13:12" }),
  d({ hostId: "pi-lab", name: "tmux", installed: "3.3a-3", available: "3.3a-3+deb12u1", source: "apt", state: "update-available", compat: "Compatible · security update", checkedAt: "09:40" }),
  d({ hostId: "pi-lab", name: "Herdr Core", source: "herdr-installer", state: "unsupported", compat: "arm64 build not published", unsupportedWhy: "Herdr Core has no arm64 build for Raspberry Pi OS yet", checkedAt: "09:40" }),
  d({ hostId: "ci-runner-02", name: "tmux", source: "apt", state: "not-installed", compat: "Ubuntu 22.04 ships 3.2a", available: "3.2a", permission: { needs: "sudo", ok: false, note: "ci is not in the sudoers file on ci-runner-02; ask an admin to run the command" }, checkedAt: "12:15" }),
  d({ hostId: "edge-ams-1", name: "tmux", source: "apk", state: "check-failed", compat: "Alpine 3.20 ships 3.4", error: "ssh: connect to host edge-ams-1.cdn.example.net port 22: Connection timed out", checkedAt: "11:58" }),
  d({ hostId: "edge-ams-1", name: "Herdr Core", source: "herdr-installer", state: "unsupported", compat: "musl libc not supported", unsupportedWhy: "Herdr Core needs glibc; Alpine uses musl", checkedAt: "11:58" }),
  d({ hostId: "staging", name: "tmux", installed: "3.4", source: "apt", state: "unknown", compat: "Last seen 14:02", checkedAt: "14:02" }),
  d({ hostId: "staging", name: "Herdr Core", source: "herdr-installer", state: "unknown", compat: "Not checked while offline", checkedAt: "14:02" }),
];

/** How each agent CLI is managed, so Settings offers Update only where a safe path is known. */
export const AGENT_CLI: Record<string, { cmd: string; path: (os: string, home: string) => string; managed: string; update?: string }> = {
  "Claude Code": { cmd: "claude", path: (os, home) => (os.startsWith("Windows") ? `${home}\\AppData\\Roaming\\npm\\claude.cmd` : `${home}/.npm-global/bin/claude`), managed: "npm global (user)", update: "npm i -g @anthropic-ai/claude-code" },
  Codex: { cmd: "codex", path: (os, home) => (os.startsWith("Windows") ? `${home}\\AppData\\Roaming\\npm\\codex.cmd` : `${home}/.npm-global/bin/codex`), managed: "npm global (user)", update: "npm i -g @openai/codex" },
  OpenCode: { cmd: "opencode", path: (os, home) => (os.startsWith("Windows") ? `${home}\\scoop\\shims\\opencode.exe` : `${home}/.opencode/bin/opencode`), managed: "Own installer", },
  Hermes: { cmd: "hermes", path: (_o, home) => `${home}/.local/bin/hermes`, managed: "pipx", update: "pipx upgrade hermes-agent" },
  "oh-my-pi": { cmd: "omp", path: () => "/usr/local/bin/omp", managed: "Manual (/usr/local/bin)" },
};
