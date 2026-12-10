import { Select } from "./select";
import { plural } from "./copy";
import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, Ban, CircleAlert, CircleCheck, CircleDashed, Copy, Download, Keyboard, Monitor, RefreshCw, RotateCcw, Search, Server, Terminal as TerminalIcon, Undo2, WifiOff } from "./icons";
import { Dialog } from "./dialog";
import { AGENTS, LOCAL_ID, type Host, type TagColor } from "./data";
import { hostTag, tagLabelError, TAG_COLOR_NAME, TAG_COLORS } from "./host-tag";
import { useTau } from "./store";
import { AGENT_CLI } from "./settings-data";
import {
  DEFS, DEP_LABEL, GROUPS, SHORTCUT_DEFS, applyNote, bindingOf, canUpdate, changedInGroup, comboFromEvent, defOf, effective, findConflict, groupLabel, installCommand,
  kbdKey, restartPlan, searchDefs, setBinding, updateImpact, type Dep, type GroupId, type SettingDef, type Val,
} from "./settings-logic";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
/** Fonts this mock computer does not have installed; the UI shows the fallback that renders instead. */
const MISSING_FONTS: Record<string, string> = { "Atkinson Hyperlegible": "Geist", "IBM Plex Sans": "Geist", "Fira Code": "JetBrains Mono" };
const HOST_ONLY_NOTE: Partial<Record<GroupId, string>> = { appearance: "Appearance is app-wide.", workspace: "Workspace and navigation are app-wide.", shortcuts: "Shortcuts are app-wide.", security: "Vault and sync are app-wide.", updates: "", about: "" };

type Pending = Record<string, Val>;
const pkey = (id: string, hostId?: string) => `${hostId ?? "app"}|${id}`;

export function SettingsDialog({ group: g0, hostId: h0, onClose }: { group?: GroupId | undefined; hostId?: string | undefined; onClose: () => void }) {
  const t = useTau();
  const [group, setGroup] = useState<GroupId>(g0 ?? "appearance");
  const [hostId, setHostId] = useState<string | undefined>(h0);
  const [page, setPage] = useState<"nav" | "group">(g0 ? "group" : "nav");
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<Pending>({});
  // Opening Settings again (e.g. "Open Updates") while it is open jumps to the requested group and scope; pending input stays.
  useEffect(() => { if (g0) { setGroup(g0); setPage("group"); setQ(""); } if (h0) setHostId(h0); }, [g0, h0, t.overlay]);
  const host = hostId ? t.hosts.find((h) => h.id === hostId) : undefined;
  const dirty = Object.keys(pending).length > 0;
  const results = useMemo(() => searchDefs(q), [q]);
  const go = (x: GroupId) => { setGroup(x); setQ(""); setPage("group"); };

  const apply = () => {
    const notes = new Set<string>();
    for (const [k, v] of Object.entries(pending)) {
      const [sc, id] = k.split("|") as [string, string]; const hid = sc === "app" ? undefined : sc;
      t.setPref(id, v, hid); const d = defOf(id);
      if (d?.apply === "reconnect") notes.add(hid ? `reconnect ${t.hosts.find((h) => h.id === hid)?.name}` : "reconnect hosts using the app value");
      if (d?.apply === "restart") notes.add("restart Tauminus");
    }
    t.toast(`Applied ${plural(Object.keys(pending).length, "setting")}${notes.size ? `. Takes effect after you ${[...notes].join(" and ")}` : ""}`);
    setPending({});
  };
  const needsNote = [...new Set(Object.keys(pending).map((k) => applyNote(defOf(k.split("|")[1]!)!)).filter(Boolean))].join(", ");

  return (
    <Dialog size="lg" title="Settings" label="Settings" className="td-settings-dialog" dirty={dirty} onClose={onClose}
      {...(page === "group" ? { onBack: () => setPage("nav") } : {})}
      footer={dirty ? <><span className="td-set-dirty" role="status">{plural(Object.keys(pending).length, "change")} not applied{needsNote ? `. ${needsNote}` : ""}</span><button onClick={() => setPending({})}>Discard</button><button className="td-primary" onClick={apply}>Apply</button></> : undefined}>
      <div className="td-set" data-page={q ? "group" : page}>
        <div className="td-set-top">
          <label className="td-set-scope"><span>Scope</span>
            <Select aria-label="Settings scope" value={hostId ?? ""} onChange={(e) => setHostId(e.target.value || undefined)}>
              <option value="">App: This computer and synced devices</option>
              {t.hosts.map((h) => <option key={h.id} value={h.id}>Host: {h.name}</option>)}
            </Select></label>
          <div className="td-search"><Search /><input aria-label="Search all settings" placeholder="Search settings…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        </div>
        <nav className="td-set-nav" aria-label="Settings groups">
          {GROUPS.map(([id, l]) => {
            const n = changedInGroup(t.prefs, id, hostId);
            return <button key={id} aria-current={!q && group === id ? "page" : undefined} className={cx(!q && group === id && "on")} onClick={() => go(id)}><span className="td-trunc">{l}</span>{n > 0 && <span className="td-count" aria-label={`${n} ${hostId ? "overrides" : "changed"}`}>{n}</span>}</button>;
          })}
        </nav>
        <div className="td-set-main">
          {q ? <SearchResults q={q} results={results} hostId={hostId} pending={pending} setPending={setPending} go={go} />
            : <GroupPage group={group} host={host} hostId={hostId} setHostId={setHostId} pending={pending} setPending={setPending} />}
        </div>
      </div>
    </Dialog>
  );
}

function SearchResults({ q, results, hostId, pending, setPending, go }: { q: string; results: SettingDef[]; hostId: string | undefined; pending: Pending; setPending: (f: (p: Pending) => Pending) => void; go: (g: GroupId) => void }) {
  const kb = SHORTCUT_DEFS.filter((d) => d.label.toLowerCase().includes(q.trim().toLowerCase()));
  if (!results.length && !kb.length) return <p className="td-set-empty">No setting matches “{q}”. Try “font”, “theme”, “reconnect” or “tmux”.</p>;
  const groups = [...new Set(results.map((r) => r.group))];
  return (<div className="td-set-results">
    {groups.map((g) => <section key={g}><h3 className="td-set-gh"><button className="td-link" onClick={() => go(g)}>{groupLabel(g)}</button></h3>
      {results.filter((r) => r.group === g).map((d) => <Row key={d.id} d={d} hostId={hostId} pending={pending} setPending={setPending} />)}</section>)}
    {kb.length > 0 && <section><h3 className="td-set-gh"><button className="td-link" onClick={() => go("shortcuts")}>Keyboard shortcuts</button></h3><p className="td-set-desc">{kb.map((k) => k.label).join(", ")}</p></section>}
  </div>);
}

function GroupHead({ group, hostId, hostName }: { group: GroupId; hostId: string | undefined; hostName: string | undefined }) {
  const t = useTau(); const [ask, setAsk] = useState(false);
  const n = changedInGroup(t.prefs, group, hostId); const resettable = group !== "updates" && group !== "about";
  const what = hostId ? `Remove ${n} ${hostName} override${n === 1 ? "" : "s"} in ${groupLabel(group)}` : `Reset ${groupLabel(group)} to defaults`;
  return (<div className="td-set-head">
    <div><h2>{groupLabel(group)}</h2><p>{hostId ? `Host scope for ${hostName}. Values marked Inherited come from the app.` : "App scope. Hosts inherit these values unless overridden."}</p></div>
    {resettable && (ask ? <span className="td-set-confirm" role="group" aria-label="Confirm reset"><span>{what}?</span><button data-autofocus onClick={() => setAsk(false)}>Cancel</button><button className="td-danger" onClick={() => { t.resetPrefGroup(group, hostId); setAsk(false); t.toast(hostId ? `${groupLabel(group)} on ${hostName} back to inherited app values` : `${groupLabel(group)} reset to defaults. Host overrides kept.`); }}>Reset</button></span>
      : <button disabled={n === 0} data-tip={n === 0 ? "Nothing changed in this group" : what} onClick={() => setAsk(true)}><RotateCcw /> {hostId ? "Reset overrides" : "Reset group"}</button>)}
  </div>);
}

function GroupPage({ group, host, hostId, setHostId, pending, setPending }: { group: GroupId; host: Host | undefined; hostId: string | undefined; setHostId: (h: string | undefined) => void; pending: Pending; setPending: (f: (p: Pending) => Pending) => void }) {
  const defs = DEFS.filter((d) => d.group === group && (!hostId || d.host));
  const appOnly = hostId && group in HOST_ONLY_NOTE && HOST_ONLY_NOTE[group];
  return (<div className="td-set-page">
    <GroupHead group={group} hostId={hostId} hostName={host?.name} />
    {appOnly ? <div className="td-set-note"><p>{appOnly} Switch to App scope to change them.</p><button onClick={() => setHostId(undefined)}>Switch to App</button></div>
      : <div className="td-set-rows">{defs.map((d) => <Row key={d.id} d={d} hostId={hostId} pending={pending} setPending={setPending} />)}</div>}
    {group === "appearance" && !hostId && <AppearancePreview />}
    {group === "workspace" && !hostId && <WorkspaceActions />}
    {group === "terminal" && <TerminalExtras host={host} setHostId={setHostId} />}
    {group === "connections" && <ConnectionExtras host={host} />}
    {group === "agents" && <AgentsExtras host={host} hostId={hostId} setHostId={setHostId} />}
    {group === "shortcuts" && !hostId && <Shortcuts />}
    {group === "security" && !hostId && <SecurityExtras />}
    {group === "history" && <HistoryExtras host={host} />}
    {group === "updates" && <Updates host={host} setHostId={setHostId} />}
    {group === "about" && <About />}
  </div>);
}

/** One setting: label, description, control, and its scope / sync / apply state. */
function Row({ d, hostId, pending, setPending }: { d: SettingDef; hostId: string | undefined; pending: Pending; setPending: (f: (p: Pending) => Pending) => void }) {
  const t = useTau();
  const eff = effective(t.prefs, d.id, hostId); const pk = pkey(d.id, hostId);
  const hasPending = Object.prototype.hasOwnProperty.call(pending, pk);
  const shown = hasPending ? pending[pk]! : eff.value;
  const locked = !!hostId && eff.inherited;
  const hostName = hostId ? t.hosts.find((h) => h.id === hostId)?.name : undefined;
  const set = (v: Val) => {
    if (d.apply === "instant") { t.setPref(d.id, v, hostId); return; }
    setPending((p) => { const n = { ...p }; if (v === eff.value) delete n[pk]; else n[pk] = v; return n; });
  };
  const id = `set-${d.id.replace(/\W/g, "-")}`;
  const missing = typeof shown === "string" ? MISSING_FONTS[shown] : undefined;
  return (
    <div className={cx("td-set-row", locked && "inherited")}>
      <div className="td-set-text">
        <label htmlFor={id} className="td-set-label">{d.label}</label>
        <p className="td-set-desc">{d.desc}</p>
        <p className="td-set-meta">
          {hostId && (eff.inherited ? <span>Inherited from App{eff.source === "default" ? " (default)" : ""}</span> : <span className="td-set-over">Overridden for {hostName}</span>)}
          <span>{d.device ? "This device only" : "Syncs"}</span>
          {applyNote(d) && <span>{applyNote(d)}</span>}
          {hasPending && <span className="td-set-pend">Not applied yet</span>}
          {missing && <span className="td-amber">Not installed on this computer. Showing {missing}.</span>}
        </p>
      </div>
      <div className="td-set-ctl">
        <Control d={d} id={id} value={shown} disabled={locked} onChange={set} />
        {hostId && (locked ? <button className="td-set-ov" onClick={() => t.overridePref(d.id, hostId)}>Override for {hostName}</button>
          : <button className="td-set-ov" onClick={() => { t.clearOverride(d.id, hostId); setPending((p) => { const n = { ...p }; delete n[pk]; return n; }); }}><Undo2 /> Use app value</button>)}
      </div>
    </div>
  );
}

function Control({ d, id, value, disabled, onChange }: { d: SettingDef; id: string; value: Val; disabled: boolean; onChange: (v: Val) => void }) {
  if (d.type === "toggle") return <button id={id} role="switch" aria-checked={!!value} disabled={disabled} className={cx("td-switch", !!value && "on")} onClick={() => onChange(!value)}><span aria-hidden /></button>;
  if (d.type === "select") return <Select id={id} value={String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{d.options!.map(([v, l]) => <option key={v} value={v}>{l}{MISSING_FONTS[v] ? " (not installed)" : ""}</option>)}</Select>;
  if (d.type === "number") return <span className="td-set-num"><input id={id} type="number" inputMode="numeric" min={d.min} max={d.max} step={d.step} value={Number(value)} disabled={disabled} onChange={(e) => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.min(d.max ?? n, Math.max(d.min ?? n, n))); }} />{d.unit && <span>{d.unit}</span>}</span>;
  return <input id={id} className="td-set-text-in" value={String(value)} disabled={disabled} placeholder={d.id === "connections.jump" ? "none" : undefined} onChange={(e) => onChange(e.target.value)} />;
}

function AppearancePreview() {
  const t = useTau();
  return (<div className="td-set-preview" aria-label="Live preview">
    <div className="td-set-preview-ui"><strong>dev-box</strong><span>synapse on main</span><button>Connect</button></div>
    <pre className="td-set-preview-term">{"vinh@dev-box:~/synapse$ git status\nOn branch main\nnothing to commit, working tree clean\n"}<span className="td-set-cursor" aria-hidden /></pre>
    <p className="td-set-desc">Applies live: {t.resolvedTheme === "dark" ? "Dark" : "Light"}{t.theme === "system" ? " from System" : ""}</p>
  </div>);
}

function WorkspaceActions() {
  const t = useTau();
  return (<div className="td-set-actions">
    <div><strong>Layout sizes</strong><p className="td-set-desc">Sidebar, inspector and split sizes on {t.device}. Tabs and sessions stay open. This device only.</p></div><button onClick={t.resetLayout}><RotateCcw /> Reset layout</button>
    <div><strong>Tree state</strong><p className="td-set-desc">Which hosts and projects are expanded in the sidebar.</p></div><button onClick={() => { t.expandAll(); t.toast("Tree expanded. Every host and project is open."); }}>Expand all</button>
  </div>);
}

function TerminalExtras({ host, setHostId }: { host: Host | undefined; setHostId: (h: string | undefined) => void }) {
  const t = useTau();
  if (!host) return (<div className="td-set-block"><h3 className="td-set-gh">Default shell per host</h3>
    <p className="td-set-desc">Each host has its own default shell. Choose a host to change it.</p>
    <ul className="td-set-list">{t.hosts.map((h) => <li key={h.id}><span className="td-trunc">{h.name}</span><code>{t.shells[h.id] ?? h.defaultShell}</code><button className="td-link" onClick={() => setHostId(h.id)}>Change</button></li>)}</ul></div>);
  const open = t.projects.filter((p) => p.hostId === host.id).flatMap((p) => t.tabs[p.id] ?? []).filter((x) => x.type === "terminal").length;
  return (<div className="td-set-block"><div className="td-set-row">
    <div className="td-set-text"><label htmlFor="set-shell" className="td-set-label">Default shell on {host.name}</label>
      <p className="td-set-desc">Used for new terminals on {host.name} only. {open ? `${plural(open, "open terminal tab")} keep their current shell.` : "No terminal tabs open there."}</p>
      <p className="td-set-meta"><span>This device only, from preflight</span></p></div>
    <div className="td-set-ctl">{host.shells.length ? <Select id="set-shell" value={t.shells[host.id]} onChange={(e) => { t.setShell(host.id, e.target.value); t.toast(`New terminals on ${host.name} use ${e.target.value}. Existing tabs are unchanged.`); }}>{host.shells.map((s) => <option key={s} value={s}>{s}</option>)}</Select>
      : <span className="td-set-desc">No shells found yet. Run preflight under Connections.</span>}</div>
  </div></div>);
}

function ConnectionExtras({ host }: { host: Host | undefined }) {
  const t = useTau();
  if (!host) return <p className="td-set-desc td-set-block">Pick a host in Scope to override these for one host, re-run its preflight or open it in Host tools.</p>;
  const local = host.id === LOCAL_ID;
  return (<><TagEditor host={host} /><div className="td-set-actions">
    <div><strong>Preflight on {host.name}</strong><p className="td-set-desc">{t.inventory[host.id] ? `Last scan ${t.inventory[host.id]!.scannedAt}: ${t.inventory[host.id]!.runtimes.map((r) => `${r.name} ${r.version}`).join(", ") || "no tmux or Herdr"}` : local ? "This computer is checked at launch." : "Not scanned yet."}</p></div>
    <button disabled={local || host.status !== "connected" || t.scanning[host.id]} data-tip={local ? "This computer runs preflight at launch" : host.status !== "connected" ? `${host.name} is not connected` : undefined} onClick={() => t.rescan(host.id)}><RefreshCw className={cx(t.scanning[host.id] && "live")} /> {t.scanning[host.id] ? "Running…" : "Run preflight again"}</button>
    <div><strong>Host details</strong><p className="td-set-desc">{local ? "This computer" : `${host.user}@${host.addr}`}, {host.os}</p></div>
    <button onClick={() => { t.setOverlay(null); t.setToolsHost(host.id); t.setTools("Hosts"); }}>Open in Host tools <ArrowUpRight /></button>
  </div></>);
}

/** Host tag: text and colour shown after the host name. Empty text removes it; Reset returns to the default. */
function TagEditor({ host }: { host: Host }) {
  const t = useTau(); const cur = hostTag(host);
  const [text, setText] = useState(cur?.label ?? ""); const err = tagLabelError(text);
  useEffect(() => { setText(hostTag(host)?.label ?? ""); }, [host.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const color: TagColor = cur?.color ?? "neutral";
  const save = (label: string, c: TagColor) => { if (tagLabelError(label)) return; const v = label.trim(); t.updateHost(host.id, { tag: v ? { label: v, color: c } : null }); };
  return (<section className="td-set-section td-tag-set" aria-label="Tag">
    <div className="td-tag-head"><strong>Tag</strong><p className="td-set-desc">Shown after {host.name} in the sidebar. The prod guard follows the host&apos;s environment, never its tag.</p></div>
    <div className="td-tag-edit">
      <input aria-label="Tag text" aria-invalid={!!err} aria-describedby={err ? "td-tag-err" : undefined} value={text} placeholder="No tag" spellCheck={false}
        onChange={(e) => { setText(e.target.value); if (!tagLabelError(e.target.value)) save(e.target.value, color); }} />
      <span className="td-tag-swatches" role="radiogroup" aria-label="Tag colour">
        {TAG_COLORS.map((c) => <button key={c} role="radio" aria-checked={color === c} aria-label={TAG_COLOR_NAME[c]} data-tip={TAG_COLOR_NAME[c]} className={cx("td-tag-swatch", `tag-${c}`, color === c && "on")} disabled={!text.trim() || !!err} onClick={() => save(text, c)} />)}
      </span>
      <span className="td-tag-preview" aria-hidden>{cur ? <span className={cx("td-env-tag", `tag-${cur.color}`)}>{cur.label}</span> : <span className="td-set-desc">No tag</span>}</span>
      {host.tag !== undefined && <button className="td-tag-reset" onClick={() => { t.updateHost(host.id, { tag: undefined }); setText(host.env === "production" ? "prod" : ""); }}>Reset</button>}
    </div>
    {err && <p id="td-tag-err" className="td-field-err" role="alert">{err}</p>}
  </section>);
}

function AgentsExtras({ host, hostId, setHostId }: { host: Host | undefined; hostId: string | undefined; setHostId: (h: string | undefined) => void }) {
  const t = useTau(); const h = host ?? t.host;
  return (<div className="td-set-block">
    <div className="td-set-subhead"><h3 className="td-set-gh">Agent CLIs on {h.name}</h3>
      <button disabled={h.kind === "local" || h.status !== "connected" || t.scanning[h.id]} data-tip={h.kind === "local" ? "This computer is checked at launch" : undefined} onClick={() => t.rescan(h.id)}><RefreshCw className={cx(t.scanning[h.id] && "live")} /> Rescan</button></div>
    {!hostId && <p className="td-set-desc">Showing the current host. <button className="td-link" onClick={() => setHostId(h.id)}>Edit launch arguments for {h.name}</button></p>}
    <ul className="td-set-agents">{AGENTS.map((a) => {
      const on = h.agents.includes(a); const cli = AGENT_CLI[a]; const k = `agents.args.${a}`;
      return (<li key={a}><div><strong>{a}</strong><span className={on ? "td-green" : "td-muted"}>{on ? "Found" : "Not installed"}</span></div>
        {on && cli && <><code className="td-trunc" data-full={cli.path(h.os, h.home)}>{cli.path(h.os, h.home)}</code>
          <label className="td-set-args"><span>Launch arguments</span><input aria-label={`${a} launch arguments on ${h.name}`} disabled={!hostId} placeholder="none" value={String(effective(t.prefs, k, hostId).value)} onChange={(e) => t.setPref(k, e.target.value, hostId)} /></label></>}
      </li>);
    })}</ul>
    <p className="td-set-desc">Tauminus starts an agent only when you choose it in New tab. It never launches or chains agents by itself.</p>
  </div>);
}

/* ---------- Keyboard shortcuts ---------- */
function Shortcuts() {
  const t = useTau(); const [q, setQ] = useState(""); const [rec, setRec] = useState<string | null>(null);
  const [clash, setClash] = useState<{ id: string; combo: string; other: string } | null>(null);
  const p = t.platform; const rows = SHORTCUT_DEFS.filter((d) => `${d.label} ${bindingOf(t.prefs, d.id, p)}`.toLowerCase().includes(q.toLowerCase()));
  const save = (id: string, combo: string) => t.setPrefs((pr) => setBinding(pr, id, p, combo));
  const onKey = (id: string) => (e: React.KeyboardEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (e.key === "Escape") { setRec(null); return; }
    const combo = comboFromEvent(e, p); if (!combo) return;
    if (!/^(Ctrl|⌘|⌃|Alt|⌥)/.test(combo) && !/^F\d+$/.test(combo)) return; // plain keys stay with the terminal
    setRec(null);
    const other = findConflict(t.prefs, id, combo, p);
    if (other) setClash({ id, combo, other: other.id }); else save(id, combo);
  };
  return (<div className="td-set-block">
    <div className="td-search"><Search /><input aria-label="Search shortcuts" placeholder="Search shortcuts…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
    <p className="td-set-desc">Showing {p === "mac" ? "macOS" : "Windows"} keys. “Terminal” keys go to the shell in the focused pane; “App” keys are handled by Tauminus first.</p>
    <ul className="td-kbd-list">{rows.map((d) => {
      const b = bindingOf(t.prefs, d.id, p); const changed = b !== d.def[p];
      return (<li key={d.id} className={cx(clash?.id === d.id && "clash")}>
        <span className="td-trunc">{d.label}</span>
        <span className={cx("td-kbd-to", d.to)}>{d.to === "terminal" ? <><TerminalIcon /> Terminal</> : <><Monitor /> App</>}</span>
        {rec === d.id ? <button className="td-kbd-rec" autoFocus onKeyDown={onKey(d.id)} onBlur={() => setRec(null)}>Press keys… Esc cancels</button>
          : <button className="td-kbd-key" aria-label={`Edit shortcut for ${d.label}, now ${b || "unassigned"}`} onClick={() => { setClash(null); setRec(d.id); }}><kbd>{b || "Unassigned"}</kbd></button>}
        <button className="td-icon-btn" aria-label={`Reset ${d.label} shortcut`} data-tip={changed ? `Back to ${d.def[p]}` : "Default"} disabled={!changed} onClick={() => t.setPrefs((pr) => { const { [kbdKey(d.id)]: _x, ...app } = pr.app; return { ...pr, app }; })}><RotateCcw /></button>
        {clash?.id === d.id && <div className="td-kbd-clash" role="alert"><CircleAlert /><span><kbd>{clash.combo}</kbd> is already used by <strong>{SHORTCUT_DEFS.find((x) => x.id === clash.other)!.label}</strong>.</span>
          <button onClick={() => setClash(null)}>Cancel</button><button className="td-primary" onClick={() => { t.setPrefs((pr) => setBinding(setBinding(pr, clash.other, p, ""), clash.id, p, clash.combo)); t.toast(`${clash.combo} now runs ${d.label}. ${SHORTCUT_DEFS.find((x) => x.id === clash.other)!.label} unassigned`); setClash(null); }}>Use here, unassign other</button></div>}
      </li>);
    })}</ul>
    {!rows.length && <p className="td-set-empty">No shortcut matches “{q}”.</p>}
  </div>);
}

function SecurityExtras() {
  const t = useTau(); const [conflict, setConflict] = useState(true);
  return (<div className="td-set-block">
    <div className="td-set-actions">
      <div><strong>Identities and known hosts</strong><p className="td-set-desc">{t.identities.length} identities in {t.vaults.length} vaults. Private keys never leave the vault and never sync.</p></div>
      <button onClick={() => { t.setOverlay(null); t.setTools("Keys & vaults"); }}>Open Keys &amp; vaults <ArrowUpRight /></button>
    </div>
    <h3 className="td-set-gh">Sync status</h3>
    <p className="td-set-desc">Last synced 13:41 with vinh-laptop (macOS). Layout, installed fonts, shell paths and host runtimes stay on each device.</p>
    {conflict ? <div className="td-set-conflict" role="status"><CircleAlert /><span>Terminal font differs: <strong>JetBrains Mono</strong> here, <strong>Fira Code</strong> on vinh-laptop.</span>
      <button onClick={() => { setConflict(false); t.toast("Kept JetBrains Mono. vinh-laptop gets it on next sync."); }}>Keep this device</button>
      <button onClick={() => { setConflict(false); t.setPref("terminal.font", "Fira Code"); t.toast("Using Fira Code. It is not installed here, so JetBrains Mono shows instead."); }}>Use vinh-laptop</button></div>
      : <p className="td-set-desc"><CircleCheck className="td-green td-inline-ico" /> No sync conflicts.</p>}
  </div>);
}

function HistoryExtras({ host }: { host: Host | undefined }) {
  const t = useTau(); const [scope, setScope] = useState(host ? `host:${host.id}` : "session"); const [ask, setAsk] = useState(false);
  const label = scope === "all" ? "all history on this computer" : scope === "session" ? `history of the current tab (${t.tab?.name ?? "none"})` : `history for ${t.hosts.find((h) => `host:${h.id}` === scope)?.name}`;
  return (<div className="td-set-actions">
    <div><strong>Export</strong><p className="td-set-desc">Session logs as plain text in a .zip. Secrets typed at password prompts are never recorded.</p></div>
    <button onClick={() => t.toast("Exported 214 session logs to C:\\Users\\vinh\\Downloads\\tauminus-history-2026-11-17.zip")}><Download /> Export…</button>
    <div><strong>Delete history</strong>
      <label className="td-set-inline"><span>Scope</span><Select aria-label="Delete scope" value={scope} onChange={(e) => { setScope(e.target.value); setAsk(false); }}>
        <option value="session">Current tab</option>{t.hosts.map((h) => <option key={h.id} value={`host:${h.id}`}>Host: {h.name}</option>)}<option value="all">Everything on this computer</option></Select></label></div>
    {ask ? <span className="td-set-confirm"><span>Delete {label}?</span><button onClick={() => setAsk(false)}>Cancel</button><button className="td-danger" onClick={() => { setAsk(false); t.toast(`Deleted ${label}. Running sessions keep recording.`); }}>Delete</button></span>
      : <button className="td-danger" disabled={scope === "session" && !t.tab} onClick={() => setAsk(true)}>Delete…</button>}
  </div>);
}

/* ---------- Updates & dependencies ---------- */
const DEP_ICON: Record<Dep["state"], typeof CircleCheck> = { "up-to-date": CircleCheck, "update-available": ArrowUpRight, "not-installed": CircleDashed, unsupported: Ban, unknown: CircleDashed, "check-failed": WifiOff };

function Updates({ host, setHostId }: { host: Host | undefined; setHostId: (h: string | undefined) => void }) {
  const t = useTau(); const [depHost, setDepHost] = useState(host?.id ?? t.toolsHost);
  const h = t.hosts.find((x) => x.id === depHost) ?? t.hosts[0]!;
  return (<div className="td-set-block">
    <AppUpdateSection />
    <section className="td-set-section" aria-label="Host dependencies">
      <div className="td-set-subhead"><h3 className="td-set-gh">Host dependencies</h3>
        <label className="td-set-inline"><span>Host</span><Select aria-label="Dependency host" value={h.id} onChange={(e) => { setDepHost(e.target.value); if (host) setHostId(e.target.value); }}>{t.hosts.map((x) => <option key={x.id} value={x.id}>{x.name}{x.status !== "connected" ? ` (${x.status})` : ""}</option>)}</Select></label></div>
      <p className="td-set-desc">{h.name}, {h.os}, {h.status === "connected" ? "connected" : h.status}. Checks and installs run only on this host, and only when you click.</p>
      <ul className="td-deps">{t.deps.filter((d) => d.hostId === h.id).map((d) => <DepRow key={d.name} d={d} h={h} />)}</ul>
      <h3 className="td-set-gh">Agent CLIs on {h.name}</h3>
      <ul className="td-deps">{AGENTS.filter((a) => AGENT_CLI[a]).map((a) => <AgentCliRow key={a} a={a} h={h} />)}</ul>
    </section>
  </div>);
}

function AppUpdateSection() {
  const t = useTau(); const u = t.appUpdate; const [ask, setAsk] = useState(false);
  const localPids = t.projects.filter((p) => p.hostId === LOCAL_ID).map((p) => p.id);
  const localTabs = localPids.flatMap((pid) => t.tabs[pid] ?? []);
  const remoteTabs = t.projects.filter((p) => p.hostId !== LOCAL_ID).flatMap((p) => (t.tabs[p.id] ?? []).map((x) => ({ x, h: t.hosts.find((y) => y.id === p.hostId)! }))).filter(({ x, h }) => x.type === "terminal" && h.status === "connected");
  const plan = restartPlan({ terminals: localTabs.filter((x) => x.type === "terminal").length, agents: localTabs.filter((x) => x.type === "agent").length, transfers: t.transfers.filter((x) => x.state === "active").length, forwards: t.ports.filter((p) => p.on).length,
    plainSsh: remoteTabs.filter(({ x, h }) => !x.runtime && h.runtime === "ssh").length, persistentSsh: remoteTabs.filter(({ x, h }) => x.runtime || h.runtime !== "ssh").length });
  return (<section className="td-set-section" aria-label="Application update">
    <div className="td-set-subhead"><h3 className="td-set-gh">Application update on This computer</h3>
      <button disabled={u.phase === "checking" || u.phase === "downloading"} onClick={t.checkApp}><RefreshCw className={cx(u.phase === "checking" && "live")} /> {u.phase === "checking" ? "Checking…" : "Check for updates"}</button></div>
    <dl className="td-set-kv"><dt>Installed</dt><dd>Tauminus {u.current}</dd><dt>Latest</dt><dd>{u.latest ? `Tauminus ${u.latest}` : u.phase === "up-to-date" ? `Tauminus ${u.current}` : "Not checked this session"}</dd></dl>
    <div className="td-set-upd" role="status">
      {u.phase === "up-to-date" && <p><CircleCheck className="td-green td-inline-ico" /> Up to date.</p>}
      {u.phase === "offline" && <p><WifiOff className="td-inline-ico" /> Offline: could not reach updates.tauminus.dev. <button className="td-link" onClick={t.checkApp}>Retry</button></p>}
      {(u.phase === "available" || u.phase === "downloading" || u.phase === "failed" || u.phase === "ready") && u.latest && <>
        <details className="td-set-notes" open={u.phase === "available"}><summary>Release notes for {u.latest}</summary><ul><li>Agents list shows Cancelling… until the agent confirms</li><li>SFTP resumes interrupted uploads over 2 GB</li><li>Fixes Git Bash prompt detection on Windows when HOME is set</li></ul></details>
        {u.phase === "available" && <button className="td-primary" onClick={t.downloadApp}><Download /> Download {u.latest}</button>}
        {u.phase === "downloading" && <div className="td-progress" role="progressbar" aria-label="Download progress" aria-valuenow={u.progress} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${u.progress}%` }} /><small>Downloading {u.progress}%</small></div>}
        {u.phase === "failed" && <p className="td-red"><CircleAlert className="td-inline-ico" /> {u.error} <button onClick={t.downloadApp}>Retry</button></p>}
        {u.phase === "ready" && (ask ? <div className="td-set-impact" role="group" aria-label="Restart impact"><strong>Restarting Tauminus on This computer:</strong>
          <ul>{plan.items.length ? plan.items.map((x) => <li key={x}>{x}</li>) : <li>Nothing is running on this computer.</li>}</ul>
          <p className="td-set-desc">tmux and Herdr sessions keep running on their hosts; everything listed above does not.</p>
          <div className="td-set-btns"><button data-autofocus onClick={() => setAsk(false)}>Cancel</button><button className="td-primary" onClick={() => { setAsk(false); t.restartApp(); }}>Restart now</button></div></div>
          : <p><CircleCheck className="td-green td-inline-ico" /> Ready to restart{u.postponed ? ", postponed" : ""}. <button className="td-primary" onClick={() => setAsk(true)}>Restart…</button> <button onClick={() => { t.setAppUpdate({ ...u, postponed: true }); t.toast(`Tauminus ${u.latest} installs on next restart. Nothing restarts now.`); }}>Later</button></p>)}
      </>}
    </div>
  </section>);
}

function DepRow({ d, h }: { d: Dep; h: Host }) {
  const t = useTau(); const [impact, setImpact] = useState(false); const [how, setHow] = useState(false);
  const can = canUpdate(d, h.status === "connected"); const sessions = t.runtimeSessions(h.id, d.name); const im = updateImpact(d, sessions);
  const cmd = installCommand(d, d.available); const I = DEP_ICON[d.state];
  const start = () => { setImpact(false); t.updateDep(h.id, d.name, cmd); };
  return (<li className="td-dep">
    <div className="td-dep-main">
      <strong>{d.name}</strong>
      <span className={cx("td-dep-state", d.state === "check-failed" && "td-red", d.state === "update-available" && "td-amber")}><I aria-hidden />{d.phase === "checking" ? "Checking…" : d.phase === "updating" ? "Installing…" : DEP_LABEL[d.state]}</span>
      <span className="td-dep-meta">{d.installed ? `Installed ${d.installed}` : d.state === "check-failed" || d.state === "unknown" ? "Installed version unknown" : "Not installed"}{d.available && d.available !== d.installed ? `, available ${d.available}` : ""}. Source: {d.source === "none" ? "no install source" : d.source === "herdr-installer" ? "Herdr installer (user)" : d.source}. Needs {d.permission.needs}{!d.permission.ok ? " (missing)" : ""}{d.checkedAt ? `. Checked ${d.checkedAt}` : ""}</span>
      <span className="td-dep-meta">{d.compat}{d.state === "check-failed" && d.error ? `. ${d.error}` : ""}</span>
    </div>
    <div className="td-dep-act">
      <button disabled={d.phase === "checking" || d.phase === "updating"} aria-label={`Check ${d.name} on ${h.name}`} onClick={() => t.checkDep(h.id, d.name)}>Check</button>
      {can.ok ? <button className="td-primary" aria-label={`${can.verb} ${d.name} on ${h.name}`} onClick={() => (im.mustChoose ? setImpact(true) : start())}>{can.verb}</button>
        : can.instructions ? <button onClick={() => setHow(!how)} aria-expanded={how}>Open instructions</button>
        : <button disabled data-tip={can.reason}>{d.state === "not-installed" ? "Install" : "Update"}</button>}
    </div>
    {!can.ok && <p className="td-dep-why">{can.reason}</p>}
    {how && <div className="td-set-impact"><p>{d.source === "manual" ? `Update ${d.name} the same way it was installed (built from source in /usr/local/bin). Tauminus will not install a second copy.` : d.state === "unsupported" ? d.unsupportedWhy : `Run this on ${h.name} as a user with ${d.permission.needs}:`}</p>{d.state !== "unsupported" && d.source !== "manual" && <code className="td-dep-cmd">{cmd}</code>}
      {d.state !== "unsupported" && d.source !== "manual" && <button onClick={() => { void navigator.clipboard?.writeText(cmd); t.toast("Command copied"); }}><Copy /> Copy command</button>}</div>}
    {impact && <div className="td-set-impact" role="group" aria-label="Update impact"><p>{im.text}</p><p className="td-set-desc">Tauminus does not restart the {d.name} server and does not promise a hot update.{d.source === "apt" ? " apt cannot roll back automatically; reinstall the old version if needed." : ""}</p>
      <div className="td-set-btns"><button onClick={() => { setImpact(false); t.toast(`${d.name} update on ${h.name} postponed. Nothing changed.`); }}>Postpone</button><button className="td-primary" onClick={start}>{can.ok ? can.verb : "Update"} now</button></div></div>}
    {d.log.length > 0 && (d.phase === "updating" || d.phase === "failed" || d.phase === "done") && <pre className="td-dep-log" aria-label={`${d.name} log on ${h.name}`}>{d.log.join("\n")}</pre>}
    {d.phase === "failed" && <p className="td-red td-dep-why"><CircleAlert className="td-inline-ico" /> Update failed; {d.name} {d.installed ?? ""} is unchanged. <button onClick={start}>Retry</button></p>}
  </li>);
}

function AgentCliRow({ a, h }: { a: string; h: Host }) {
  const t = useTau(); const cli = AGENT_CLI[a]!; const on = h.agents.includes(a); const [st, setSt] = useState<"idle" | "run" | "done">("idle"); const [how, setHow] = useState(false);
  return (<li className="td-dep">
    <div className="td-dep-main"><strong>{a}</strong><span className={cx("td-dep-state", on && "td-green")}>{on ? "Installed" : "Not installed"}</span><span className="td-dep-meta">{cli.managed}{on ? ` at ${cli.path(h.os, h.home)}` : ""}</span></div>
    <div className="td-dep-act">
      {on && cli.update ? <button disabled={st === "run" || h.status !== "connected"} data-tip={h.status !== "connected" ? `${h.name} is not connected` : cli.update} onClick={() => { setSt("run"); setTimeout(() => { setSt("done"); t.toast(`${a} on ${h.name}: ${cli.cmd} --version verified after ${cli.update}`); }, 1200); }}>{st === "run" ? "Updating…" : st === "done" ? "Updated" : "Update"}</button>
        : <button onClick={() => setHow(!how)} aria-expanded={how}>Open instructions</button>}
    </div>
    {how && <div className="td-set-impact"><p>{on ? `${a} uses ${cli.managed.toLowerCase()}; update it the way it was installed.` : `Install the ${cli.cmd} CLI on ${h.name}, then Rescan under Agents & sessions.`}</p></div>}
  </li>);
}

function About() {
  const t = useTau(); const [show, setShow] = useState(false);
  const diag = [`Tauminus ${t.appUpdate.current} (build 2026.11.12-a41c9e), Tauri 2.1.1, WebView2 131.0`, "OS: Windows 11 23H2 x64, locale en-US", `Theme: ${t.theme} → ${t.resolvedTheme}`,
    ...t.hosts.map((h) => `host ${h.name}: ${h.status}, ${h.runtime}${t.inventory[h.id]?.runtimes.length ? ` (${t.inventory[h.id]!.runtimes.map((r) => `${r.name} ${r.version}`).join(", ")})` : ""}, user [removed], address [removed]`),
    "identities: 3, passphrases [removed], private keys never included", `transfers: ${t.transfers.length}, tunnels: ${t.tunnels.length}`].join("\n");
  return (<div className="td-set-block">
    <dl className="td-set-kv"><dt>Version</dt><dd>Tauminus {t.appUpdate.current}, build 2026.11.12-a41c9e</dd><dt>Environment</dt><dd>Windows 11 23H2 x64, WebView2 131, Tauri 2.1.1</dd><dt>Data folder</dt><dd><code>C:\Users\vinh\AppData\Roaming\Tauminus</code></dd></dl>
    <div className="td-set-actions">
      <div><strong>Support</strong><p className="td-set-desc">Documentation and the issue tracker.</p></div>
      <span className="td-set-btns"><button onClick={() => { void navigator.clipboard?.writeText("https://docs.tauminus.dev"); t.toast("Copied https://docs.tauminus.dev"); }}><Copy /> Docs link</button><button onClick={() => { void navigator.clipboard?.writeText("https://github.com/tauminus/tauminus/issues"); t.toast("Copied issue tracker link"); }}><Copy /> Issues link</button></span>
      <div><strong>Diagnostics</strong><p className="td-set-desc">Secrets, usernames and addresses are removed. Nothing is sent automatically.</p></div>
      <span className="td-set-btns"><button aria-expanded={show} onClick={() => setShow(!show)}><Keyboard /> {show ? "Hide" : "View"}</button><button onClick={() => { void navigator.clipboard?.writeText(diag); t.toast("Diagnostics copied with secrets removed"); }}><Copy /> Copy</button></span>
    </div>
    {show && <pre className="td-dep-log" aria-label="Diagnostics">{diag}</pre>}
    <p className="td-set-desc"><Server className="td-inline-ico" /> Host-side logs stay on each host.</p>
  </div>);
}
