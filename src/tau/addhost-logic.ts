import { plural } from "./copy";
/** Add host: quick-connect parser, field validation and the step machine. Pure and tested; the dialog only renders it. */

export type AuthMethod = "key" | "agent" | "password" | "fido2";
export interface HostForm {
  quick: string; name: string; host: string; port: string; user: string; auth: AuthMethod; identity: string; password: string;
  jump: string; keepalive: string; timeout: string; options: string;
}
export const emptyForm = (): HostForm => ({ quick: "", name: "", host: "", port: "22", user: "", auth: "key", identity: "Work key", password: "", jump: "", keepalive: "30", timeout: "10", options: "" });

/** `user@host[:port]`, IPv6 as `[::1]:22`. Returns null when the text is not a target. */
export function parseQuick(s: string): { user?: string; host: string; port?: string } | null {
  const m = /^\s*(?:([A-Za-z0-9._-]+)@)?(\[[0-9a-fA-F:.]+\]|[A-Za-z0-9.-]+)(?::(\d{1,5}))?\s*$/.exec(s);
  if (!m) return null;
  const host = m[2]!.replace(/^\[|\]$/g, "");
  return { host, ...(m[1] ? { user: m[1] } : {}), ...(m[3] ? { port: m[3] } : {}) };
}
/** Apply a quick-connect value to the form. Name follows the host unless the user typed their own. */
export function applyQuick(f: HostForm, quick: string): HostForm {
  const p = parseQuick(quick); const next = { ...f, quick };
  if (!p) return next;
  const autoName = !f.name || f.name === f.host.split(".")[0];
  return { ...next, host: p.host, user: p.user ?? f.user, port: p.port ?? f.port, name: autoName ? p.host.split(".")[0]! : f.name };
}

export type FieldErrors = Partial<Record<keyof HostForm, string>>;
export function validate(f: HostForm): FieldErrors {
  const e: FieldErrors = {};
  if (!f.name.trim()) e.name = "Enter a name for this host";
  if (!f.host.trim()) e.host = "Enter a hostname or IP address";
  else if (!/^(\[?[0-9a-fA-F:.]+\]?|[A-Za-z0-9.-]+)$/.test(f.host.trim())) e.host = "Hostname can contain letters, digits, dots and hyphens";
  const port = Number(f.port);
  if (!/^\d+$/.test(f.port.trim()) || port < 1 || port > 65535) e.port = "Port must be 1 to 65535";
  if (!f.user.trim()) e.user = "Enter the username to log in as";
  else if (!/^[A-Za-z0-9._-]+$/.test(f.user.trim())) e.user = "Username cannot contain spaces or @";
  if ((f.auth === "key" || f.auth === "fido2") && !f.identity) e.identity = "Choose an identity";
  if (f.keepalive && (!/^\d+$/.test(f.keepalive) || Number(f.keepalive) > 3600)) e.keepalive = "Keepalive must be 0 to 3600 seconds";
  if (!/^\d+$/.test(f.timeout) || Number(f.timeout) < 1 || Number(f.timeout) > 120) e.timeout = "Timeout must be 1 to 120 seconds";
  return e;
}

/* ---------- Scenarios and preflight ---------- */
export type Scenario = "success" | "offline" | "auth" | "hostkey" | "sudo" | "install-failed" | "preflight-failed";
export const SCENARIOS: [Scenario, string][] = [["success", "Success"], ["offline", "Host offline / timeout"], ["auth", "Auth failure"], ["hostkey", "Host key changed"], ["sudo", "No permission to install"], ["install-failed", "Install failed"], ["preflight-failed", "Preflight check failed"]];

export interface Preflight {
  os: string; shells: string[]; loginShell: string; agents: { name: string; version: string }[];
  runtimes: { name: string; version: string }[]; unsupported: string[]; failed: { check: string; reason: string }[];
}
export function preflightFor(sc: Scenario, f: HostForm): Preflight {
  const base: Preflight = { os: "Ubuntu 22.04.4 LTS (x86_64)", shells: ["bash", "zsh", "fish"], loginShell: "zsh", agents: [{ name: "Claude Code", version: "2.0.14" }, { name: "Codex", version: "0.46.0" }], runtimes: [{ name: "tmux", version: "3.2a" }], unsupported: ["Herdr Core: not installed", "OpenCode: not found in PATH", "fish 3.1: below supported 3.3, works without integration"], failed: [] };
  if (sc === "sudo" || sc === "install-failed") return { ...base, runtimes: [], unsupported: ["tmux: not installed", "Herdr Core: not installed"] };
  if (sc === "preflight-failed") return { ...base, agents: [], failed: [{ check: "Agent CLI scan", reason: `command -v failed: restricted shell /bin/rbash for ${f.user || "user"}` }, { check: "Runtime scan", reason: "/tmp is not writable (read-only file system)" }] };
  return base;
}

export const FP_NEW = "SHA256:q3Lw9nXbV0aRk7uZ1fP2yT8cH5mD4sJ6eG0iA9oN3wE";
export const FP_OLD = "SHA256:Xa7kT2mQ9vB4nR8cL1pW6yZ3hD5fJ0sG2eU7iK4oM9q";

/* ---------- Step machine ---------- */
export const STEPS = ["connection", "verify", "preflight", "environment", "ready"] as const;
export type Step = (typeof STEPS)[number];
export const STEP_LABEL: Record<Step, string> = { connection: "Connection", verify: "Verify identity", preflight: "Preflight", environment: "Choose environment", ready: "Ready" };
export type RuntimeChoice = "reuse" | "tmux" | "herdr" | "none";
export interface Failure { kind: "offline" | "auth" | "preflight" | "sudo" | "install"; message: string; log?: string[] }
export interface FlowState {
  step: Step; form: HostForm; failure: Failure | null; hostKeyChanged: boolean; hostKeyAccepted: boolean;
  preflight: Preflight | null; shell: string; runtime: RuntimeChoice | null; installed: { name: string; version: string } | null;
}
export const initialFlow = (form: HostForm = emptyForm()): FlowState => ({ step: "connection", form, failure: null, hostKeyChanged: false, hostKeyAccepted: false, preflight: null, shell: "", runtime: null, installed: null });

/** Connect: offline and auth failures stay on Connection with the form intact. */
export function connect(s: FlowState, sc: Scenario): FlowState {
  if (Object.keys(validate(s.form)).length) return s;
  const target = `${s.form.host}:${s.form.port}`;
  if (sc === "offline") return { ...s, step: "connection", failure: { kind: "offline", message: `Connection timed out after ${s.form.timeout}s: ${target} (no route to host)` } };
  if (sc === "auth") return { ...s, step: "connection", failure: { kind: "auth", message: `Permission denied (publickey): ${s.form.host} rejected ${s.form.auth === "key" ? s.form.identity : s.form.auth}` } };
  return { ...s, step: "verify", failure: null, hostKeyChanged: sc === "hostkey", hostKeyAccepted: false };
}
export const acceptHostKey = (s: FlowState): FlowState => (s.step === "verify" ? { ...s, hostKeyAccepted: true, step: "preflight", failure: null } : s);
export function runPreflight(s: FlowState, sc: Scenario): FlowState {
  if (s.step !== "preflight" || !s.hostKeyAccepted) return s;
  const pf = preflightFor(sc, s.form);
  if (pf.failed.length) return { ...s, preflight: pf, failure: { kind: "preflight", message: `${plural(pf.failed.length, "preflight check")} failed` } };
  const shell = pf.shells.includes(s.shell) ? s.shell : pf.shells.includes(pf.loginShell) ? pf.loginShell : pf.shells[0] ?? "";
  return { ...s, preflight: pf, failure: null, shell, step: "environment", runtime: s.runtime ?? (pf.runtimes.length ? "reuse" : null) };
}
/** Only "reuse" and "none" finish without an install. Install only from an explicit call. */
export function finishEnvironment(s: FlowState): FlowState {
  if (s.step !== "environment" || !s.preflight || s.preflight.failed.length || !s.shell) return s;
  if (s.runtime === "reuse" && s.preflight.runtimes.length) return { ...s, step: "ready", failure: null };
  if (s.runtime === "none") return { ...s, step: "ready", failure: null };
  return s;
}
export function install(s: FlowState, sc: Scenario): FlowState {
  if (s.step !== "environment" || (s.runtime !== "tmux" && s.runtime !== "herdr")) return s;
  const name = s.runtime === "tmux" ? "tmux" : "Herdr Core";
  if (sc === "sudo") return { ...s, failure: { kind: "sudo", message: `Installing ${name} needs sudo: ${s.form.user} is not in the sudoers file`, log: [`$ sudo apt-get install -y ${s.runtime === "tmux" ? "tmux" : "herdr-core"}`, `[sudo] password for ${s.form.user}:`, `${s.form.user} is not in the sudoers file.  This incident will be reported.`] } };
  if (sc === "install-failed") return { ...s, failure: { kind: "install", message: `${name} install failed (exit 100)`, log: ["$ sudo apt-get install -y tmux", "Reading package lists... Done", "E: Could not get lock /var/lib/dpkg/lock-frontend. It is held by process 2231 (unattended-upgr)", "E: Unable to acquire the dpkg frontend lock, is another process using it?"] } };
  const installed = { name, version: s.runtime === "tmux" ? "3.4" : "0.9.2" };
  return { ...s, failure: null, installed, preflight: { ...s.preflight!, runtimes: [...s.preflight!.runtimes, installed] }, step: "ready" };
}
/** Back keeps every entered value; it only clears the failure of the step being left. */
export function back(s: FlowState): FlowState {
  const i = STEPS.indexOf(s.step); if (i <= 0) return s;
  const prev = STEPS[i === 3 ? 2 : i - 1]!; // environment → preflight
  return { ...s, step: prev === "verify" && s.hostKeyAccepted ? "connection" : prev, failure: null };
}
export const canBeReady = (s: FlowState) => s.step === "ready" && !s.failure && !!s.preflight && !s.preflight.failed.length && s.hostKeyAccepted;
/** Toast copy. Host names keep their exact case, so they never start a sentence. */
export const savedMsg = (name: string) => `Saved ${name}. Connect to run preflight.`;
export const addedMsg = (name: string, shell: string) => `Added ${name}. Default terminal is ${shell}.`;
