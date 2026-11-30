/**
 * Shell autosuggestions in the style of fish and zsh-autosuggestions: the newest history entry that starts with what is
 * typed, then common commands. History is per host, newest last, deduplicated, capped. Pure and tested.
 */
export const HISTORY_CAP = 500;
const COMMON = ["git status", "git diff", "git log --oneline -20", "git pull --rebase", "git push", "git checkout -b ", "ls -la", "cd ..", "pnpm install", "pnpm test", "pnpm dev", "pnpm build", "npm run dev", "docker ps", "docker compose up -d", "kubectl get pods", "tail -f /var/log/syslog", "htop", "df -h", "du -sh *", "systemctl status ", "journalctl -u ", "ssh ", "tmux attach -t ", "cargo test", "cargo build --release", "python -m pytest", "make test"];

/** The rest of the suggested command after `input`, or "" when nothing fits. O(history). */
export function suggestion(input: string, history: string[], common: string[] = COMMON): string {
  if (!input.trim()) return "";
  for (let i = history.length - 1; i >= 0; i--) { const h = history[i]!; if (h.length > input.length && h.startsWith(input)) return h.slice(input.length); }
  const c = common.find((x) => x.length > input.length && x.startsWith(input));
  return c ? c.slice(input.length) : "";
}
/** The first word of a suggestion (with its leading space), for Ctrl+Right. */
export const nextWord = (rest: string) => /^\s*\S+/.exec(rest)?.[0] ?? rest;

/** Adds a command: drops an older copy, keeps the newest last, caps the list. O(history). */
export function remember(history: string[], cmd: string, cap = HISTORY_CAP): string[] {
  const c = cmd.trim(); if (!c) return history;
  const next = [...history.filter((x) => x !== c), c]; return next.length > cap ? next.slice(next.length - cap) : next;
}

/**
 * Up and Down with a prefix: walks entries that start with `prefix`, newest first. `from` is the current position (history
 * length when not browsing). Returns the new position and the command, or null at the end. O(history).
 */
export function browse(history: string[], prefix: string, from: number, dir: -1 | 1): { at: number; cmd: string } | null {
  for (let i = from + dir; i >= 0 && i < history.length; i += dir) if (history[i]!.startsWith(prefix)) return { at: i, cmd: history[i]! };
  return dir === 1 ? { at: history.length, cmd: prefix } : null;
}

const KEY = (hostId: string) => `tau.history.${hostId}`;
/** History saved per host on this device; falls back to a few seeded commands. */
export function loadHistory(hostId: string, seed: string[] = []): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY(hostId)) ?? "null"); if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v; } catch { /* ignore */ }
  return seed;
}
export function saveHistory(hostId: string, history: string[]) { try { localStorage.setItem(KEY(hostId), JSON.stringify(history)); } catch { /* ignore */ } }
