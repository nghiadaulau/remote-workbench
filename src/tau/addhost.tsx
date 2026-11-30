import { Select } from "./select";
import { plural } from "./copy";
import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Check, ChevronDown, CircleCheck, CircleX, KeyRound, Minus, ShieldAlert } from "./icons";
import { Dialog } from "./dialog";
import { useTau } from "./store";
import { initialKeys } from "./data";
import { savedMsg, addedMsg } from "./addhost-logic";
import {
  FP_NEW, FP_OLD, STEPS, STEP_LABEL, acceptHostKey, applyQuick, back, canBeReady, connect, emptyForm, finishEnvironment, initialFlow, install, runPreflight, validate,
  type AuthMethod, type FlowState, type HostForm, type RuntimeChoice,
} from "./addhost-logic";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
const AUTH: [AuthMethod, string][] = [["key", "Private key"], ["agent", "SSH agent"], ["password", "Password"], ["fido2", "Security key (FIDO2)"]];

/** Entries found in ~/.ssh/config (mock). */
export const SSH_CONFIG = [
  { alias: "dev-box", user: "vinh", host: "10.24.0.8", port: "22", identity: "~/.ssh/id_ed25519" },
  { alias: "gpu-lab", user: "vinh", host: "gpu.internal", port: "22", identity: "~/.ssh/id_ed25519" },
  { alias: "build-01", user: "vinh", host: "build-01.internal", port: "22", identity: "~/.ssh/id_ed25519" },
  { alias: "nas", user: "admin", host: "192.168.1.20", port: "2222", identity: "~/.ssh/nas_rsa" },
  { alias: "bastion", user: "jump", host: "bastion.example.net", port: "22", identity: "~/.ssh/id_ed25519_sk" },
];

function Field({ label, err, children, hint, errBelow }: { label: string; err?: string | undefined; children: React.ReactNode; hint?: string; errBelow?: boolean }) {
  return <label className={cx("td-field", err && "invalid")}>{label}{children}{err && !errBelow ? <span className="td-field-err" role="alert">{err}</span> : hint ? <span className="td-field-hint">{hint}</span> : null}</label>;
}

/** Add host: Create connection or Import, then Connection → Verify identity → Preflight → Choose environment → Ready, all inside one dialog. */
export function AddHostDialog({ onClose }: { onClose: () => void }) {
  const t = useTau();
  const [mode, setMode] = useState<"create" | "import">("create");
  const [s, setS] = useState<FlowState>(() => initialFlow());
  const [touched, setTouched] = useState<Partial<Record<keyof HostForm, boolean>>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [advanced, setAdvanced] = useState(false);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const f = s.form; const errs = validate(f);
  const show = (k: keyof HostForm) => (touched[k] ? errs[k] : undefined);
  const set = (patch: Partial<HostForm>) => setS((x) => ({ ...x, form: { ...x.form, ...patch } }));
  const later = (label: string, ms: number, fn: () => void) => { setBusy(label); clearTimeout(timer.current); timer.current = setTimeout(() => { setBusy(null); fn(); }, ms); };
  const sc = t.scenario;
  const dirty = mode === "create" && (!!f.host || !!f.user);

  const doConnect = () => {
    setTouched({ name: true, host: true, port: true, user: true, identity: true, keepalive: true, timeout: true });
    if (Object.keys(errs).length) return;
    later(`Connecting to ${f.user}@${f.host}:${f.port}…`, 900, () => setS((x) => connect(x, sc)));
  };
  const doPreflight = (x: FlowState) => later(`Running preflight on ${x.form.name}…`, 1100, () => setS((y) => runPreflight(y, sc)));
  const saveOnly = () => {
    setTouched({ name: true, host: true, port: true, user: true, identity: true });
    if (Object.keys(errs).length) return;
    t.addHost({ name: f.name.trim(), user: f.user.trim(), addr: f.host.trim(), runtime: "ssh", shell: "", connected: false });
    t.toast(savedMsg(f.name)); onClose();
  };
  const finish = () => {
    if (!canBeReady(s) || !s.preflight) return;
    const pf = s.preflight; const has = (n: string) => pf.runtimes.some((r) => r.name === n);
    const rt = s.runtime === "none" ? "ssh" : has("tmux") ? "tmux" : has("Herdr Core") ? "herdr" : "ssh";
    t.addHost({ name: f.name.trim(), user: f.user.trim(), addr: f.host.trim(), runtime: rt, shell: s.shell, shells: pf.shells, agents: pf.agents.map((a) => a.name), os: pf.os, inventory: pf.runtimes });
    t.toast(addedMsg(f.name, s.shell));
  };

  const stepIdx = STEPS.indexOf(s.step);
  const steps = mode === "create" && (s.step !== "connection" || s.failure) ? (
    <ol className="td-steps" aria-label="Add host steps">
      {STEPS.map((k, i) => <li key={k} className={cx(i < stepIdx && "done", i === stepIdx && "now", i === stepIdx && s.failure && "fail")} aria-current={i === stepIdx ? "step" : undefined}>{i < stepIdx ? <Check /> : i === stepIdx && s.failure ? <CircleX /> : <span className="td-step-n">{i + 1}</span>}{STEP_LABEL[k]}</li>)}
    </ol>
  ) : null;

  let body: React.ReactNode; let footer: React.ReactNode;
  if (mode === "import") {
    const known = (a: (typeof SSH_CONFIG)[number]) => t.hosts.some((h) => h.addr === a.host);
    const sel = SSH_CONFIG.filter((a) => picked[a.alias] && !known(a));
    body = (<div className="td-import">
      <p className="td-muted td-small">{SSH_CONFIG.length} hosts in ~/.ssh/config on This computer</p>
      <ul className="td-choice-list">{SSH_CONFIG.map((a) => { const k = known(a); return (
        <li key={a.alias}><label className={cx("td-choice", k && "disabled")}><input type="checkbox" disabled={k} checked={!!picked[a.alias] && !k} onChange={(e) => setPicked((p) => ({ ...p, [a.alias]: e.target.checked }))} />
          <span><span className="td-mono">{a.alias} → {a.user}@{a.host}:{a.port}</span><small className="td-mono">IdentityFile {a.identity}</small></span>{k && <small className="td-muted">Already added</small>}</label></li>); })}</ul>
    </div>);
    footer = <><button onClick={onClose}>Cancel</button><button className="td-primary" disabled={!sel.length} data-reason="Select at least one host that is not added yet" onClick={() => { sel.forEach((a) => t.addHost({ name: a.alias, user: a.user, addr: a.host, runtime: "ssh", shell: "", connected: false })); t.toast(`Imported ${plural(sel.length, "host")}. Connect to run preflight.`); onClose(); }}>Import selected{sel.length ? ` (${sel.length})` : ""}</button></>;
  } else if (s.step === "connection") {
    body = (<>
      {s.failure && <div className="td-inline-err" role="alert"><AlertTriangle /><div><strong>{s.failure.kind === "offline" ? "Host unreachable" : "Authentication failed"}</strong><p>{s.failure.message}</p>
        {s.failure.kind === "auth" && <div className="td-inline-actions"><span className="td-small td-muted">Try another identity:</span>{initialKeys.filter((k) => k.name !== f.identity).map((k) => <button key={k.name} onClick={() => setS((x) => ({ ...x, failure: null, form: { ...x.form, identity: k.name, auth: k.name === "Security key" ? "fido2" : "key" } }))}>{k.name}</button>)}<button onClick={() => setS((x) => ({ ...x, failure: null, form: { ...x.form, auth: "agent" } }))}>SSH agent</button></div>}
        {s.failure.kind === "offline" && <p className="td-small td-muted">Your entries are kept. Check the address, VPN or timeout and connect again.</p>}</div></div>}
      <Field label="Quick connect" hint="user@host[:port] fills the form below">
        <input className="td-mono" autoFocus placeholder="vinh@build-01.internal:22" value={f.quick} onChange={(e) => setS((x) => ({ ...x, form: applyQuick(x.form, e.target.value) }))} onKeyDown={(e) => { if (e.key === "Enter") doConnect(); }} />
      </Field>
      <fieldset className="td-fieldset"><legend>Connection</legend>
        <div className="td-form-row">
          <Field label="Hostname or IP" err={show("host")} errBelow><input value={f.host} onBlur={() => setTouched((x) => ({ ...x, host: true }))} onChange={(e) => set({ host: e.target.value })} /></Field>
          <Field label="Port" err={show("port")} errBelow><input inputMode="numeric" className="td-w-port" value={f.port} onBlur={() => setTouched((x) => ({ ...x, port: true }))} onChange={(e) => set({ port: e.target.value })} /></Field>
        </div>
        {(show("host") || show("port")) && <div className="td-row-errs" role="alert">{show("host") && <span className="td-field-err">{show("host")}</span>}{show("port") && <span className="td-field-err">{show("port")}</span>}</div>}
        <div className="td-form-row">
          <Field label="Username" err={show("user")}><input value={f.user} onBlur={() => setTouched((x) => ({ ...x, user: true }))} onChange={(e) => set({ user: e.target.value })} /></Field>
          <Field label="Name" err={show("name")} hint="Shown in the sidebar"><input value={f.name} onBlur={() => setTouched((x) => ({ ...x, name: true }))} onChange={(e) => set({ name: e.target.value })} /></Field>
        </div>
      </fieldset>
      <fieldset className="td-fieldset"><legend>Authentication</legend>
        <div className="td-form-row">
          <Field label="Method"><Select value={f.auth} onChange={(e) => set({ auth: e.target.value as AuthMethod })}>{AUTH.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
          {(f.auth === "key" || f.auth === "fido2") && <Field label="Identity" err={show("identity")}><Select value={f.identity} onChange={(e) => set({ identity: e.target.value })}>{initialKeys.map((k) => <option key={k.name} value={k.name}>{k.name} ({k.sub})</option>)}<option value="~/.ssh/id_ed25519">Browse… ~/.ssh/id_ed25519</option></Select></Field>}
          {f.auth === "password" && <Field label="Password" hint="Asked again if the server requires it"><input type="password" value={f.password} onChange={(e) => set({ password: e.target.value })} /></Field>}
          {f.auth === "agent" && <p className="td-small td-muted td-self-end"><KeyRound /> Uses keys loaded in the SSH agent on This computer</p>}
        </div>
      </fieldset>
      <button className="td-disclosure" aria-expanded={advanced} onClick={() => setAdvanced((v) => !v)}><ChevronDown className={cx(advanced && "open")} />Advanced</button>
      {advanced && <div className="td-fieldset">
        <div className="td-form-row"><Field label="Jump host / proxy"><input placeholder="bastion or socks5://127.0.0.1:1080" value={f.jump} onChange={(e) => set({ jump: e.target.value })} /></Field></div>
        <div className="td-form-row">
          <Field label="Keepalive (s)" err={show("keepalive")}><input inputMode="numeric" value={f.keepalive} onBlur={() => setTouched((x) => ({ ...x, keepalive: true }))} onChange={(e) => set({ keepalive: e.target.value })} /></Field>
          <Field label="Connect timeout (s)" err={show("timeout")}><input inputMode="numeric" value={f.timeout} onBlur={() => setTouched((x) => ({ ...x, timeout: true }))} onChange={(e) => set({ timeout: e.target.value })} /></Field>
        </div>
        <Field label="Other options" hint="One ssh -o option per line"><textarea className="td-mono" rows={2} placeholder="Compression=yes" value={f.options} onChange={(e) => set({ options: e.target.value })} /></Field>
      </div>}
    </>);
    footer = <><button onClick={onClose}>Cancel</button><button disabled={!!busy} onClick={saveOnly}>Save host</button><button className="td-primary" disabled={!!busy} onClick={doConnect}>{busy ?? (s.failure ? "Connect again" : "Connect & check environment")}</button></>;
  } else if (s.step === "verify") {
    body = s.hostKeyChanged ? (
      <div className="td-inline-err" role="alert"><ShieldAlert /><div><strong>Host key changed for {f.host}</strong><p>The key differs from the one saved in known_hosts. This can mean the server was reinstalled, or that someone is intercepting the connection. Ask the host owner before accepting.</p>
        <dl className="td-info-list"><div><dt>Saved key</dt><dd className="td-mono">ED25519 {FP_OLD}</dd></div><div><dt>Presented key</dt><dd className="td-mono">ED25519 {FP_NEW}</dd></div></dl></div></div>
    ) : (<><p>First connection to <strong>{f.host}</strong>. Compare this fingerprint with the one the host owner gave you.</p><dl className="td-info-list"><div><dt>Key type</dt><dd>ED25519</dd></div><div><dt>Fingerprint</dt><dd className="td-mono">{FP_NEW}</dd></div></dl></>);
    footer = s.hostKeyChanged
      ? <><button onClick={() => setS(back)}>Back</button><button data-autofocus className="td-primary" onClick={onClose}>Cancel</button><button className="td-danger" onClick={() => { const n = acceptHostKey(s); setS(n); doPreflight(n); }}>Replace saved key and continue</button></>
      : <><button onClick={() => setS(back)}>Back</button><button className="td-primary" data-autofocus onClick={() => { const n = acceptHostKey(s); setS(n); doPreflight(n); }}>Trust and continue</button></>;
  } else if (s.step === "preflight") {
    const pf = s.preflight;
    body = busy ? <p className="td-muted" role="status">{busy}</p> : pf ? <PreflightView s={s} /> : <p className="td-muted">Preflight has not run.</p>;
    footer = <><button disabled={!!busy} onClick={() => setS(back)}>Back</button><button className="td-primary" disabled={!!busy} onClick={() => doPreflight(s)}>{busy ? "Running…" : "Retry preflight"}</button></>;
  } else if (s.step === "environment") {
    const pf = s.preflight!;
    const opts: [RuntimeChoice, string, string, boolean][] = [
      ["reuse", "Reuse installed", pf.runtimes.length ? pf.runtimes.map((r) => `${r.name} ${r.version}`).join(", ") : "Nothing installed", !pf.runtimes.length],
      ["tmux", "Install tmux", "apt-get install tmux (needs sudo)", pf.runtimes.some((r) => r.name === "tmux")],
      ["herdr", "Install Herdr Core", "Agent-aware sessions (needs sudo)", pf.runtimes.some((r) => r.name === "Herdr Core")],
      ["none", "Continue without persistence", "Sessions end when the connection drops", false],
    ];
    const installing = s.runtime === "tmux" || s.runtime === "herdr";
    body = (<>
      <PreflightView s={s} compact />
      <Field label="Default shell" hint={`Login shell on ${f.name}: ${pf.loginShell}`}><Select value={s.shell} onChange={(e) => setS((x) => ({ ...x, shell: e.target.value }))}>{pf.shells.map((sh) => <option key={sh} value={sh}>{sh}</option>)}</Select></Field>
      <div className="td-choice-list" role="radiogroup" aria-label="Session runtime">
        {opts.map(([v, l, d, dis]) => <label key={v} className={cx("td-choice", dis && "disabled")}><input type="radio" name="rt" disabled={dis} checked={s.runtime === v} onChange={() => setS((x) => ({ ...x, runtime: v, failure: null }))} /><span>{l}<small>{d}</small></span></label>)}
      </div>
      {busy && <pre className="td-log" role="status">{busy}{"\n"}$ sudo apt-get install -y {s.runtime === "tmux" ? "tmux" : "herdr-core"}{"\n"}Reading package lists...</pre>}
      {s.failure && <div className="td-inline-err" role="alert"><AlertTriangle /><div><strong>{s.failure.message}</strong>{s.failure.log && <pre className="td-log">{s.failure.log.join("\n")}</pre>}
        <p className="td-small td-muted">{s.failure.kind === "sudo" ? "Ask an admin to install it, choose Reuse installed if available, or continue without persistence." : "Nothing was changed. Retry after the lock is released."}</p></div></div>}
    </>);
    footer = <><button disabled={!!busy} onClick={() => setS(back)}>Back</button>
      {installing ? <button className="td-primary" disabled={!!busy} onClick={() => later(`Installing ${s.runtime === "tmux" ? "tmux" : "Herdr Core"} on ${f.name}…`, 1400, () => setS((x) => install(x, sc)))}>{busy ? "Installing…" : s.failure ? "Retry install" : `Install ${s.runtime === "tmux" ? "tmux" : "Herdr Core"}`}</button>
        : <button className="td-primary" disabled={!s.runtime || !s.shell} data-reason="Choose a runtime" onClick={() => setS(finishEnvironment)}>Continue</button>}</>;
  } else {
    const pf = s.preflight!;
    body = canBeReady(s) ? (<><p><CircleCheck className="td-green" /> {f.name} is ready.</p>
      <dl className="td-info-list"><div><dt>Target</dt><dd className="td-mono">{f.user}@{f.host}:{f.port}</dd></div><div><dt>Default shell</dt><dd>{s.shell}</dd></div><div><dt>Runtime</dt><dd>{s.runtime === "none" ? "Plain SSH (no persistence)" : pf.runtimes.map((r) => `${r.name} ${r.version}`).join(", ")}{s.installed ? `, installed now and version re-checked` : ""}</dd></div><div><dt>Agents</dt><dd>{pf.agents.map((a) => `${a.name} ${a.version}`).join(", ") || "None found"}</dd></div></dl></>)
      : <p className="td-red">Not ready: a check failed. Go back to fix it.</p>;
    footer = <><button onClick={() => setS(back)}>Back</button><button className="td-primary" disabled={!canBeReady(s)} onClick={finish}>Open {f.name}</button></>;
  }

  return (
    <Dialog size="md" title="Add host" description="Connect over SSH, check the environment, then open it as a host." onClose={onClose} dirty={dirty} footer={footer} className="td-addhost">
      {s.step === "connection" && !s.failure && <div className="td-seg td-seg-wide" role="tablist" aria-label="Add host mode">
        <button role="tab" aria-selected={mode === "create"} className={cx(mode === "create" && "on")} onClick={() => setMode("create")}>Create connection</button>
        <button role="tab" aria-selected={mode === "import"} className={cx(mode === "import" && "on")} onClick={() => setMode("import")}>Import from SSH config</button>
      </div>}
      {steps}
      {busy && s.step === "connection" && <p className="td-muted td-small" role="status">{busy}</p>}
      {body}
    </Dialog>
  );
}

function PreflightView({ s, compact }: { s: FlowState; compact?: boolean }) {
  const pf = s.preflight!;
  const ok = (t: string) => <li><CircleCheck className="td-green" />{t}</li>;
  return (
    <div className={cx("td-preflight", compact && "compact")}>
      <p className="td-small td-muted">{s.form.user}@{s.form.host} running {pf.os}</p>
      <ul className="td-check-list">
        {ok(`Shells: ${pf.shells.join(", ")} (login: ${pf.loginShell})`)}
        {pf.agents.length ? ok(`Agent CLIs: ${pf.agents.map((a) => `${a.name} ${a.version}`).join(", ")}`) : null}
        {pf.runtimes.length ? ok(`Runtimes: ${pf.runtimes.map((r) => `${r.name} ${r.version}`).join(", ")}`) : <li><Minus className="td-muted" />No tmux or Herdr Core installed</li>}
        {!compact && pf.unsupported.map((u) => <li key={u}><Minus className="td-muted" />{u}</li>)}
        {pf.failed.map((x) => <li key={x.check} className="td-red"><CircleX />{x.check}: {x.reason}</li>)}
      </ul>
    </div>
  );
}
export { emptyForm };
