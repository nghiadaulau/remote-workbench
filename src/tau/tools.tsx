import { Select } from "./select";
import { plural } from "./copy";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MoreHorizontal, AlertTriangle, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, ChevronRight, Copy, Download, FileText, Folder, FolderSync, Globe, KeyRound, Laptop, LockKeyhole, LockKeyholeOpen, Network, Pause, Play, Plus, RefreshCw, RotateCcw, ScrollText, Search, Server, Square, Terminal as TerminalIcon, Trash2, X } from "./icons";
import { initialSnippets, sessionLogs } from "./data";
import { useTau, type ToolSection } from "./store";
import { cx } from "./parts";
import { hostAxes } from "./agents";
import { Dialog } from "./dialog";
import { AddHostDialog } from "./addhost";
import { conflictsFor, crumbs, fmtSize, homeOf, hostLabel, join, jobAction, listDir, parentOf, planTransfer, queueSummary, routeOf, tunnelLine, tunnelRoute, tunnelStatus, tunnelUrl, unlockVault, usedBy, nextFreePort, tunnelPorts, type ConflictChoice, type FsEntry, type Job, type Loc, type TunnelKind } from "./hosttools-logic";

const SECTIONS: { id: ToolSection; icon: typeof Server; hint: string }[] = [
  { id: "Hosts", icon: Server, hint: "Connections, identities, runtimes" },
  { id: "SFTP", icon: FolderSync, hint: "Browse and transfer files" },
  { id: "Keys & vaults", icon: KeyRound, hint: "Vaults, identities, fingerprints" },
  { id: "Tunnels", icon: Network, hint: "Saved forwards and running tunnels" },
  { id: "Terminal tools", icon: ScrollText, hint: "Snippets and session logs" },
];
type Nav = { item: string | null; setItem: (v: string | null) => void; say: (s: string) => void; narrow: boolean };

/** Host tools: one large dialog over the visible workspace. Full-screen when small, with a page → section → item back stack. */
export function HostTools() {
  const t = useTau(); const sec = t.tools;
  const probe = useRef<HTMLDivElement>(null); const [narrow, setNarrow] = useState(false);
  const [level, setLevel] = useState<"nav" | "page">("page"); const [item, setItem] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  useLayoutEffect(() => { const s = probe.current?.closest(".td-scrim") as HTMLElement | null; if (!s) return; const f = () => setNarrow(s.clientWidth < 640 || s.clientHeight < 560); f(); const ro = new ResizeObserver(f); ro.observe(s); return () => ro.disconnect(); }, [sec, item]);
  useEffect(() => { setItem(null); setStatus(""); }, [sec]);
  if (!sec) return null;
  if (item === "addhost") return <AddHostDialog onClose={() => setItem(null)} />;
  const close = () => t.setTools(null);
  const back = () => { if (item) setItem(null); else if (narrow && level === "page") setLevel("nav"); else close(); };
  const h = t.hosts.find((x) => x.id === t.toolsHost) ?? t.hosts[0]!;
  const page = SECTIONS.find((s) => s.id === sec)!;
  const showNav = !narrow || level === "nav";
  const showPage = !narrow || level === "page";
  const nav: Nav = { item, setItem, say: setStatus, narrow };
  return (
    <Dialog size="lg" title={narrow && level === "page" ? sec : "Host tools"} label="Host tools" description={narrow && level === "page" ? page.hint : undefined} onClose={close} onBack={back} className="td-ht">
      <div ref={probe} className="td-ht-top">
        <label className="td-ht-hostsel"><span>Target host</span>
          <Select value={h.id} onChange={(e) => { t.setToolsHost(e.target.value); setItem(null); }}>{t.hosts.map((x) => <option key={x.id} value={x.id}>{x.kind === "local" ? "This computer" : x.name}{x.env === "production" ? " (production)" : ""}</option>)}</Select>
        </label>
        <span className={cx("td-ht-hoststate", h.status !== "connected" && "td-amber")}><span className={cx("td-dot", h.status === "connected" ? "" : h.status === "reconnecting" ? "amber" : "off")} aria-hidden />{h.kind === "local" ? `Local, ${h.os}` : `${h.user}@${h.addr}, ${h.status === "offline" ? "offline" : h.status}`}</span>
        {h.env === "production" && <span className="td-env-prod">Production</span>}
      </div>
      <div className={cx("td-ht-main", narrow && "narrow")}>
        {showNav && <nav className="td-ht-nav" aria-label="Host tools sections">{SECTIONS.map((s) => (
          <button key={s.id} className={cx(sec === s.id && !narrow && "selected")} aria-current={sec === s.id ? "page" : undefined} onClick={() => { t.setTools(s.id); setLevel("page"); }}>
            <s.icon /><span>{s.id}{narrow && <small>{s.hint}</small>}</span>{narrow && <ChevronRight className="td-ht-chev" />}
          </button>))}</nav>}
        {showPage && <section className="td-ht-page" aria-label={sec}>
          {sec === "Hosts" && <HostsPage {...nav} />}
          {sec === "SFTP" && <SftpPage {...nav} />}
          {sec === "Keys & vaults" && <KeysPage {...nav} />}
          {sec === "Tunnels" && <TunnelsPage {...nav} />}
          {sec === "Terminal tools" && <TermToolsPage {...nav} />}
          <div className="td-ht-status" role="status" aria-live="polite">{status}</div>
        </section>}
      </div>
    </Dialog>
  );
}

function BackRow({ label, onBack }: { label: string; onBack: () => void }) {
  return <button className="td-ht-backrow" onClick={onBack}><ArrowLeft /> {label}</button>;
}

/* ---------- Hosts ---------- */
function HostsPage({ item, setItem, say }: Nav) {
  const t = useTau(); const h = t.hosts.find((x) => x.id === t.toolsHost)!;
  const [form, setForm] = useState({ name: h.name, user: h.user, addr: h.addr });
  useEffect(() => setForm({ name: h.name, user: h.user, addr: h.addr }), [h.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const inv = t.inventory[h.id]; const ident = t.identities.find((i) => i.id === t.hostIdentity[h.id]);
  const proj = t.projects.find((p) => p.hostId === h.id);
  if (item === "edit") {
    const err = !form.name.trim() ? "Name is required" : !form.addr.trim() ? "Hostname is required" : "";
    return (<div className="td-ht-form">
      <BackRow label={`Back to ${h.name}`} onBack={() => setItem(null)} />
      <h3>Edit {h.name}</h3>
      <label className="td-field">Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
      <label className="td-field">Username<input value={form.user} onChange={(e) => setForm({ ...form, user: e.target.value })} /></label>
      <label className={cx("td-field", err.startsWith("Host") && "invalid")}>Hostname or IP<input value={form.addr} onChange={(e) => setForm({ ...form, addr: e.target.value })} />{err.startsWith("Host") && <span className="td-field-err">{err}</span>}</label>
      <label className="td-field">Identity<Select value={t.hostIdentity[h.id] ?? ""} onChange={(e) => t.setHostIdentity((m) => ({ ...m, [h.id]: e.target.value }))}><option value="">SSH agent (no stored identity)</option>{t.identities.filter((i) => !t.vaults.find((v) => v.id === i.vault)?.locked).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.type})</option>)}</Select></label>
      {err === "Name is required" && <p className="td-field-err">{err}</p>}
      <div className="td-ht-actions"><button onClick={() => setItem(null)}>Cancel</button><button className="td-primary" disabled={!!err} data-reason={err} onClick={() => { t.updateHost(h.id, { name: form.name.trim(), user: form.user.trim(), addr: form.addr.trim() }); setItem(null); say(`${form.name} saved. Used on next connect.`); }}>Save host</button></div>
    </div>);
  }
  return (<>
    <div className="td-ht-head"><h3>{h.kind === "local" ? "This computer" : h.name}</h3><div className="td-ht-actions"><button onClick={() => setItem("addhost")}><Plus /> Add host</button></div></div>
    <dl className="td-ht-dl">
      <dt>Address</dt><dd className="td-mono">{h.kind === "local" ? "Local, no SSH" : `${h.user}@${h.addr}:22`}</dd>
      <dt>Connection</dt><dd className={h.status !== "connected" ? "td-amber" : undefined}>{hostAxes(h).connDetail}</dd>
      <dt>Runtime</dt><dd>{hostAxes(h, inv?.runtimes, inv?.error).runtime}</dd>
      <dt>Freshness</dt><dd>{hostAxes(h).freshness}</dd>
      <dt>Identity</dt><dd>{h.kind === "local" ? "Not needed" : ident ? `${ident.name} (${ident.type})` : "SSH agent"}</dd>
      <dt>Runtimes found</dt><dd>{inv ? (inv.runtimes.map((r) => `${r.name} ${r.version}`).join(", ") || "None (plain SSH)") : "Not scanned"}{inv?.error && <><br /><span className="td-red">{inv.error}</span></>}</dd>
      <dt>Shells</dt><dd>{h.shells.join(", ")}. Default {t.shells[h.id] ?? h.defaultShell}</dd>
      <dt>Projects</dt><dd>{t.projects.filter((p) => p.hostId === h.id).map((p) => p.name).join(", ") || "None yet"}</dd>
    </dl>
    <div className="td-ht-actions">
      <button disabled={!proj || h.status !== "connected"} data-reason={!proj ? "No project on this host" : `${h.name} is ${h.status}`} onClick={() => { if (proj) { t.openProject(proj.id); t.newShellTab(undefined, proj.id); } }}><TerminalIcon /> Open terminal</button>
      <button onClick={() => t.setTools("SFTP")}><FolderSync /> Browse files</button>
      {h.kind !== "local" && <button disabled={h.status !== "connected" || !!t.scanning[h.id]} data-reason={t.scanning[h.id] ? "Scan already running" : `${h.name} is ${h.status}`} onClick={() => t.rescan(h.id)}>{t.scanning[h.id] ? "Scanning…" : <><RefreshCw /> Rescan sessions</>}</button>}
      {h.kind !== "local" && h.status === "offline" && <button onClick={() => { t.reconnect(h.id); say(`Reconnecting ${h.name}…`); }}>Reconnect</button>}
      {h.kind !== "local" && <button onClick={() => setItem("edit")}>Edit host</button>}
      {h.kind !== "local" && <button className="td-danger-text" onClick={() => t.setOverlay({ kind: "delete-host", hostId: h.id })}>Delete host…</button>}
    </div>
  </>);
}

/* ---------- SFTP ---------- */
const locKey = (l: Loc) => `${l.hostId}:${l.path}`;
function useListing(l: Loc): { entries: FsEntry[] | null; error?: string | undefined } {
  const t = useTau(); const h = t.hosts.find((x) => x.id === l.hostId);
  if (h && h.status !== "connected") return { entries: null, error: `${h.name} is ${h.status === "offline" ? "offline" : "reconnecting"}. Last listing not cached.` };
  const base = listDir(l);
  if (!base) return { entries: null, error: l.hostId === "db-replica" && l.path === "/var/backups" ? undefined : `No SFTP listing for ${hostLabel(l.hostId)}:${l.path} in the prototype` };
  const extra = t.queue.jobs.filter((j) => j.state === "done" && locKey(j.to) === locKey(l) && !base.some((b) => b.name === j.file)).map((j): FsEntry => ({ name: j.file, kind: "file", size: j.size, modified: "just now", perms: "-rw-r--r--" }));
  return { entries: [...base, ...extra] };
}
function FilePane({ side, loc, setLoc, sel, setSel, onDropFiles }: { side: "Source" | "Destination"; loc: Loc; setLoc: (l: Loc) => void; sel: string[]; setSel: (s: string[]) => void; onDropFiles: (names: string[]) => void }) {
  const t = useTau(); const { entries, error } = useListing(loc); const [anchor, setAnchor] = useState(0); const [over, setOver] = useState(false);
  const [sort, setSort] = useState<{ k: "name" | "size" | "modified" | "perms"; asc: boolean }>({ k: "name", asc: true });
  const rows = [...(entries ?? [])].sort((x, y) => (x.kind !== y.kind ? (x.kind === "folder" ? -1 : 1) : (sort.asc ? 1 : -1) * (sort.k === "size" ? x.size - y.size : String(x[sort.k]).localeCompare(String(y[sort.k])))));
  const click = (e: React.MouseEvent, i: number) => {
    const n = rows[i]!.name;
    if (e.shiftKey) { const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)]; setSel(rows.slice(a, b + 1).map((r) => r.name)); }
    else if (e.ctrlKey || e.metaKey) setSel(sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n]);
    else { setSel([n]); setAnchor(i); }
  };
  const key = (e: React.KeyboardEvent, i: number) => {
    const go = (j: number) => { const el = (e.currentTarget.parentElement?.children[j] as HTMLElement | undefined); el?.focus(); if (!e.shiftKey) { setSel([rows[j]!.name]); setAnchor(j); } else setSel(rows.slice(Math.min(anchor, j), Math.max(anchor, j) + 1).map((r) => r.name)); };
    if (e.key === "ArrowDown" && i < rows.length - 1) { e.preventDefault(); go(i + 1); }
    if (e.key === "ArrowUp" && i > 0) { e.preventDefault(); go(i - 1); }
    if (e.key === " ") { e.preventDefault(); const n = rows[i]!.name; setSel(sel.includes(n) ? sel.filter((x) => x !== n) : [...sel, n]); }
    if (e.key === "Enter" && rows[i]!.kind === "folder") { setLoc({ ...loc, path: join(loc.path, rows[i]!.name) }); setSel([]); }
    if (e.key === "Backspace") { setLoc({ ...loc, path: parentOf(loc.path) }); setSel([]); }
  };
  return (
    <section className={cx("td-sftp-pane", over && "drop")} aria-label={`${side}: ${hostLabel(loc.hostId)}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-tau-files")) { e.preventDefault(); setOver(true); } }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { setOver(false); const raw = e.dataTransfer.getData("application/x-tau-files"); if (!raw) return; const d = JSON.parse(raw) as { side: string; names: string[] }; if (d.side !== side) onDropFiles(d.names); }}>
      <div className="td-sftp-bar">
        <Select aria-label={`${side} host`} value={loc.hostId} onChange={(e) => { setLoc({ hostId: e.target.value, path: homeOf(e.target.value) }); setSel([]); }}>
          {t.hosts.map((h) => <option key={h.id} value={h.id}>{h.kind === "local" ? "This computer" : h.name}{h.status !== "connected" ? ` (${h.status})` : ""}</option>)}
        </Select>
        <button aria-label="Parent folder" data-tip="Parent folder" disabled={crumbs(loc.path).length < 2} onClick={() => { setLoc({ ...loc, path: parentOf(loc.path) }); setSel([]); }}><ArrowUp /></button>
      </div>
      <nav className="td-sftp-crumbs" aria-label={`${side} path`}>{crumbs(loc.path).map((c, i, a) => <span key={c.path}>{i > 0 && <ChevronRight />}<button className="td-mono" aria-current={i === a.length - 1 ? "location" : undefined} onClick={() => { setLoc({ ...loc, path: c.path }); setSel([]); }}>{c.label}</button></span>)}</nav>
      <div className="td-sftp-list">
        {error ? <div className="td-ht-empty"><AlertTriangle /><span>{error}</span></div>
          : !rows.length ? <div className="td-ht-empty"><Folder /><span>Empty folder. Drop files here from the other side.</span></div>
          : <table className="td-sftp-table" role="grid" aria-multiselectable aria-label={`${side} files`}>
            <thead><tr>{(["name", "size", "modified", "perms"] as const).map((k) => <th key={k} className={`c-${k}`} aria-sort={sort.k === k ? (sort.asc ? "ascending" : "descending") : "none"}><button onClick={() => setSort((x) => ({ k, asc: x.k === k ? !x.asc : true }))}>{k === "perms" ? "Permissions" : k[0]!.toUpperCase() + k.slice(1)}{sort.k === k ? (sort.asc ? <ArrowUp /> : <ArrowDown />) : null}</button></th>)}</tr></thead>
            <tbody>{rows.map((r, i) => (
              <tr key={r.name} tabIndex={i === 0 ? 0 : -1} aria-selected={sel.includes(r.name)} className={cx("td-sftp-row", sel.includes(r.name) && "selected")}
                draggable={r.kind === "file"} onDragStart={(e) => { const names = sel.includes(r.name) ? sel : [r.name]; if (!sel.includes(r.name)) setSel([r.name]); e.dataTransfer.setData("application/x-tau-files", JSON.stringify({ side, names })); }}
                onClick={(e) => click(e, i)} onDoubleClick={() => { if (r.kind === "folder") { setLoc({ ...loc, path: join(loc.path, r.name) }); setSel([]); } }} onKeyDown={(e) => key(e, i)}>
                <td className="c-name" title={r.name}><span className="td-sftp-name">{r.kind === "folder" ? <Folder /> : <FileText />}<span>{r.name}</span></span></td>
                <td className="c-size">{r.kind === "folder" ? "" : fmtSize(r.size)}</td><td className="c-modified">{r.modified}</td><td className="c-perms td-mono">{r.perms}</td>
              </tr>))}</tbody>
          </table>}
      </div>
    </section>
  );
}

function ConflictStep({ conflicts, onDone, onCancel }: { conflicts: ReturnType<typeof conflictsFor>; onDone: (c: Record<string, ConflictChoice>) => void; onCancel: () => void }) {
  const [choices, setChoices] = useState<Record<string, ConflictChoice>>({});
  const all = (c: ConflictChoice) => setChoices(Object.fromEntries(conflicts.map((x) => [x.name, c])));
  const left = conflicts.filter((c) => !choices[c.name]).length;
  return (<div className="td-ht-conflicts" role="group" aria-label="Resolve file conflicts">
    <h4><AlertTriangle className="td-amber" /> {plural(conflicts.length, "file")} already exist{conflicts.length === 1 ? "s" : ""} at the destination</h4>
    <div className="td-ht-actions"><span className="td-muted td-small">For all:</span><button onClick={() => all("replace")}>Replace all</button><button onClick={() => all("skip")}>Skip all</button><button onClick={() => all("keep-both")}>Keep both for all</button></div>
    <table className="td-table"><thead><tr><th>File</th><th>Incoming</th><th>Existing</th><th>Choice</th></tr></thead><tbody>
      {conflicts.map((c) => <tr key={c.name}><td className="td-mono">{c.name}</td><td>{fmtSize(c.src.size)}<small>{c.src.modified}{c.src.modified > c.dest.modified ? ", newer" : ""}</small></td><td>{fmtSize(c.dest.size)}<small>{c.dest.modified}{c.dest.modified > c.src.modified ? ", newer" : ""}</small></td>
        <td><div className="td-seg" role="radiogroup" aria-label={`Choice for ${c.name}`}>{(["replace", "skip", "keep-both"] as const).map((k) => <button key={k} role="radio" aria-checked={choices[c.name] === k} onClick={() => setChoices((m) => ({ ...m, [c.name]: k }))}>{k === "replace" ? "Replace" : k === "skip" ? "Skip" : "Keep both"}</button>)}</div></td></tr>)}
    </tbody></table>
    <div className="td-ht-actions"><button onClick={onCancel}>Cancel transfer</button><button className="td-primary" disabled={left > 0} data-reason={`Choose for ${plural(left, "more file")}`} onClick={() => onDone(choices)}>Continue</button></div>
  </div>);
}

function SftpPage({ item, setItem, say, narrow }: Nav) {
  const t = useTau();
  const [a, setA] = useState<Loc>({ hostId: "local", path: homeOf("local") });
  const [b, setB] = useState<Loc>(() => ({ hostId: t.toolsHost === "local" ? "dev-box" : t.toolsHost, path: homeOf(t.toolsHost === "local" ? "dev-box" : t.toolsHost) }));
  useEffect(() => { if (t.toolsHost !== "local") setB({ hostId: t.toolsHost, path: homeOf(t.toolsHost) }); }, [t.toolsHost]);
  const [selA, setSelA] = useState<string[]>([]); const [selB, setSelB] = useState<string[]>([]);
  const [pend, setPend] = useState<{ from: Loc; to: Loc; files: FsEntry[] } | null>(null);
  const la = useListing(a), lb = useListing(b);
  const begin = (from: Loc, to: Loc, names: string[], fromEntries: FsEntry[] | null, toEntries: FsEntry[] | null) => {
    const files = (fromEntries ?? []).filter((e) => names.includes(e.name) && e.kind === "file");
    if (!files.length) { say(names.length ? "Folders transfer in a later build; select files" : "Select one or more files first"); return; }
    if (!toEntries) { say(`Cannot write to ${hostLabel(to.hostId)}: listing unavailable`); return; }
    const c = conflictsFor(files, toEntries);
    if (c.length) setPend({ from, to, files }); else commit(from, to, files, toEntries, {});
  };
  const commit = (from: Loc, to: Loc, files: FsEntry[], toEntries: FsEntry[], choices: Record<string, ConflictChoice>) => {
    const plan = planTransfer(files, toEntries, choices);
    const jobs: Job[] = plan.copies.map((c, i) => ({ id: `j${Date.now()}${i}`, file: c.target, size: c.src.size, from, to, state: "queued", done: 0, ...(to.path.startsWith("/etc") ? { failAt: `Permission denied: ${to.path} is owned by root` } : {}) }));
    t.addJobs(jobs); setPend(null);
    say(`${jobs.length} queued → ${hostLabel(to.hostId)}:${to.path}${plan.skipped.length ? `, ${plan.skipped.length} skipped` : ""}`);
  };
  const up = () => begin(a, b, selA, la.entries, lb.entries), down = () => begin(b, a, selB, lb.entries, la.entries);
  const conflicts = pend ? conflictsFor(pend.files, (locKey(pend.to) === locKey(a) ? la : lb).entries ?? []) : [];
  const reveal = (j: Job) => { if (j.to.hostId === a.hostId) setA(j.to); else setB(j.to); setItem(null); };
  const body = pend ? <ConflictStep conflicts={conflicts} onCancel={() => { setPend(null); say("Transfer cancelled. Nothing copied."); }} onDone={(c) => commit(pend.from, pend.to, pend.files, (locKey(pend.to) === locKey(a) ? la : lb).entries ?? [], c)} />
    : narrow ? <SftpSteps step={item} setStep={setItem} a={a} setA={setA} b={b} setB={setB} sel={selA} setSel={setSelA} onSend={up} />
    : (<div className="td-sftp">
      <FilePane side="Source" loc={a} setLoc={setA} sel={selA} setSel={setSelA} onDropFiles={(n) => begin(b, a, n, lb.entries, la.entries)} />
      <div className="td-sftp-mid">
        <button aria-label={`Copy ${selA.length || ""} selected to ${hostLabel(b.hostId)}`} data-tip={`Copy to ${hostLabel(b.hostId)}`} disabled={!selA.length} onClick={up}><ArrowRight /></button>
        <button aria-label={`Copy ${selB.length || ""} selected to ${hostLabel(a.hostId)}`} data-tip={`Copy to ${hostLabel(a.hostId)}`} disabled={!selB.length} onClick={down}><ArrowLeft /></button>
      </div>
      <FilePane side="Destination" loc={b} setLoc={setB} sel={selB} setSel={setSelB} onDropFiles={(n) => begin(a, b, n, la.entries, lb.entries)} />
    </div>);
  return (<div className="td-sftp-wrap">{body}<TransferQueue onReveal={reveal} /></div>);
}

function SftpSteps({ step, setStep, a, setA, b, setB, sel, setSel, onSend }: { step: string | null; setStep: (s: string | null) => void; a: Loc; setA: (l: Loc) => void; b: Loc; setB: (l: Loc) => void; sel: string[]; setSel: (s: string[]) => void; onSend: () => void }) {
  const t = useTau(); const cur = step === "dest" ? 2 : step === "files" ? 3 : step === "review" ? 4 : 1; const none = () => {};
  const hostPick = (l: Loc, set: (l: Loc) => void) => <div className="td-ht-choices">{t.hosts.map((h) => <button key={h.id} role="radio" aria-checked={l.hostId === h.id} disabled={h.status !== "connected"} data-reason={`${h.name} is ${h.status}`} onClick={() => set({ hostId: h.id, path: homeOf(h.id) })}>{h.kind === "local" ? <Laptop /> : <Server />}<span>{h.kind === "local" ? "This computer" : h.name}<small className="td-mono">{homeOf(h.id)}</small></span></button>)}</div>;
  return (<div className="td-sftp-steps">
    <ol className="td-steps" aria-label="Transfer steps">{["Source", "Destination", "Files", "Review"].map((s, i) => <li key={s} aria-current={cur === i + 1 ? "step" : undefined} className={cx(cur > i + 1 && "done")}>{s}</li>)}</ol>
    {cur === 1 && <>{hostPick(a, setA)}<p className="td-small td-muted">Open the source folder</p><FilePane side="Source" loc={a} setLoc={setA} sel={[]} setSel={none} onDropFiles={none} /><div className="td-ht-actions"><button className="td-primary" onClick={() => setStep("dest")}>Next: destination</button></div></>}
    {cur === 2 && <>{hostPick(b, setB)}<p className="td-small td-muted">Open the destination folder</p><FilePane side="Destination" loc={b} setLoc={setB} sel={[]} setSel={none} onDropFiles={none} /><div className="td-ht-actions"><button onClick={() => setStep(null)}>Back</button><button className="td-primary" disabled={b.hostId === a.hostId && b.path === a.path} data-reason="Destination equals source" onClick={() => setStep("files")}>Next: files</button></div></>}
    {cur === 3 && <><p className="td-small td-muted">{hostLabel(a.hostId)} → {hostLabel(b.hostId)}:{b.path}</p><FilePane side="Source" loc={a} setLoc={setA} sel={sel} setSel={setSel} onDropFiles={() => {}} /><div className="td-ht-actions"><button onClick={() => setStep("dest")}>Back</button><button className="td-primary" disabled={!sel.length} data-reason="Select files" onClick={() => setStep("review")}>Next: review</button></div></>}
    {cur === 4 && <><dl className="td-sftp-review"><dt>From</dt><dd className="td-mono">{hostLabel(a.hostId)}:{a.path}</dd><dt>To</dt><dd className="td-mono">{hostLabel(b.hostId)}:{b.path}</dd><dt>Files</dt><dd className="td-mono">{sel.join(", ")}</dd></dl>
      <div className="td-ht-actions"><button onClick={() => setStep("files")}>Back</button><button className="td-primary" onClick={() => { onSend(); setSel([]); setStep(null); }}>Start transfer of {plural(sel.length, "file")}</button></div></>}
  </div>);
}

/** Collapsed to one line by default; adding jobs never expands it. */
export function TransferQueue({ onReveal }: { onReveal?: (j: Job) => void }) {
  const t = useTau(); const q = t.queue; const s = queueSummary(q.jobs);
  const act = (id: string, a: Parameters<typeof jobAction>[2]) => t.setQueue((x) => ({ ...x, jobs: jobAction(x.jobs, id, a) }));
  return (<div className={cx("td-queue", q.expanded && "open")}>
    <button className="td-queue-sum" aria-expanded={q.expanded} onClick={() => t.setQueue((x) => ({ ...x, expanded: !x.expanded }))}>
      <ChevronRight className="td-queue-chev" /><span>Transfers</span><span className="td-muted">{s.text}</span>
      {s.running > 0 && <span className="td-queue-bar" aria-hidden><i style={{ width: `${s.pct}%` }} /></span>}
      {s.failed > 0 && <span className="td-red td-queue-fail">{s.failed} failed</span>}
    </button>
    {q.expanded && <ul className="td-queue-list">{[...q.jobs].reverse().filter((j) => j.state !== "cancelled" || true).map((j) => (
      <li key={j.id}>
        <span className="td-queue-file"><span className="td-mono">{j.file}</span><small>{routeOf(j)}, {fmtSize(j.size)}</small></span>
        <span className={cx("td-queue-state", j.state === "failed" && "td-red", j.state === "done" && "td-green")}>
          {j.state === "active" ? `${Math.round((j.done / j.size) * 100)}%` : j.state === "queued" ? "Queued" : j.state === "paused" ? `Paused at ${Math.round((j.done / j.size) * 100)}%` : j.state === "done" ? "Done" : j.state === "cancelled" ? "Cancelled" : "Failed"}
          {j.state === "failed" && j.reason && <small>{j.reason}</small>}
        </span>
        <span className="td-queue-acts">
          {(j.state === "active" || j.state === "queued") && <button aria-label={`Pause ${j.file}`} data-tip="Pause" onClick={() => act(j.id, "pause")}><Pause /></button>}
          {j.state === "paused" && <button aria-label={`Resume ${j.file}`} data-tip="Resume" onClick={() => act(j.id, "resume")}><Play /></button>}
          {j.state === "failed" && <button aria-label={`Retry ${j.file}`} data-tip="Retry" onClick={() => act(j.id, "retry")}><RotateCcw /></button>}
          {(j.state === "active" || j.state === "queued" || j.state === "paused") && <button aria-label={`Cancel ${j.file}`} data-tip="Cancel" onClick={() => act(j.id, "cancel")}><X /></button>}
          {j.state === "done" && onReveal && <button aria-label={`Reveal ${j.file}`} data-tip="Reveal in destination" onClick={() => onReveal(j)}><Folder /></button>}
        </span>
      </li>))}</ul>}
  </div>);
}

/* ---------- Tunnels ---------- */
/** Less used tunnel actions behind "…": restart a running tunnel, delete a stopped one. */
function TunnelMenu({ name, running, onRestart, onDelete }: { name: string; running: boolean; onRestart: () => void; onDelete?: (() => void) | undefined }) {
  const [open, setOpen] = useState(false); const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (!open) return; const d = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); }; document.addEventListener("pointerdown", d); return () => document.removeEventListener("pointerdown", d); }, [open]);
  if (!running && !onDelete) return null;
  return (<span ref={ref} className="td-tn-more">
    <button aria-label={`More actions for ${name}`} aria-haspopup="menu" aria-expanded={open} data-tip="More" onClick={() => setOpen((v) => !v)}><MoreHorizontal /></button>
    {open && <div className="td-menu td-side-menu down anim-in" role="menu" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }}>
      {running && <button role="menuitem" className="td-launch-item" onClick={() => { setOpen(false); onRestart(); }}><RefreshCw /><span>Restart</span></button>}
      {onDelete && <button role="menuitem" className="td-launch-item td-menu-danger" onClick={() => { setOpen(false); onDelete(); }}><Trash2 /><span>Delete</span></button>}
    </div>}
  </span>);
}
function TunnelsPage({ say }: Nav) {
  const t = useTau(); const [choose, setChoose] = useState<Record<string, string>>({});
  const [nf, setNf] = useState({ name: "", kind: "Local" as TunnelKind, listen: "", target: "127.0.0.1:" });
  const [adding, setAdding] = useState(false);
  const list = t.tunnels.filter((x) => t.toolsHost === "local" || x.hostId === t.toolsHost);
  const used = tunnelPorts(t.tunnels);
  const pErr = (v: string) => { const n = Number(v); return !/^\d+$/.test(v) || n < 1 || n > 65535 ? "Port must be 1 to 65535" : ""; };
  const listenErr = pErr(nf.listen), targetErr = nf.kind === "Dynamic" ? "" : /^[\w.-]+:\d{1,5}$/.test(nf.target) ? "" : "Use host:port, for example 127.0.0.1:3000";
  const host = t.hosts.find((h) => h.id === t.toolsHost)!;
  const copy = (u: string) => { navigator.clipboard?.writeText(u).then(() => say(`Copied ${u}`), () => say(`Copy blocked by the browser: ${u}`)); };
  return (<>
    <div className="td-ht-head td-tn-head"><h3>Tunnels{t.toolsHost !== "local" ? ` on ${host.name}` : ""}<span className="td-tn-count">{list.length}</span></h3><button className="td-primary" disabled={host.kind === "local"} data-reason="Pick an SSH host as target" onClick={() => setAdding(true)}><Plus /> New</button></div>
    {adding && <div className="td-ht-card" role="group" aria-label="New tunnel">
      <div className="td-form-row"><label className="td-field">Name<input value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} placeholder="Grafana" /></label>
        <label className="td-field">Type<Select value={nf.kind} onChange={(e) => setNf({ ...nf, kind: e.target.value as TunnelKind })}><option>Local</option><option>Remote</option><option>Dynamic</option></Select></label></div>
      <div className="td-form-row"><label className={cx("td-field", nf.listen && listenErr && "invalid")}>{nf.kind === "Remote" ? `Listen on ${host.name}` : "Listen on This computer"}<input inputMode="numeric" value={nf.listen} onChange={(e) => setNf({ ...nf, listen: e.target.value })} placeholder="3300" />{nf.listen && listenErr && <span className="td-field-err">{listenErr}</span>}</label>
        {nf.kind !== "Dynamic" && <label className={cx("td-field", targetErr && "invalid")}>Target as seen from {nf.kind === "Remote" ? "This computer" : host.name}<input className="td-mono" value={nf.target} onChange={(e) => setNf({ ...nf, target: e.target.value })} />{targetErr && <span className="td-field-err">{targetErr}</span>}</label>}</div>
      <div className="td-ht-actions"><button onClick={() => setAdding(false)}>Cancel</button><button className="td-primary" disabled={!nf.name.trim() || !!listenErr || !!targetErr} data-reason={!nf.name.trim() ? "Name the tunnel" : listenErr || targetErr} onClick={() => { t.setTunnels((ts) => [...ts, { id: `tn${Date.now()}`, name: nf.name.trim(), hostId: host.id, kind: nf.kind, listen: Number(nf.listen), target: nf.kind === "Dynamic" ? "any" : nf.target, state: "stopped", service: "unknown", users: [] }]); setAdding(false); say(`${nf.name} saved. Not started.`); setNf({ name: "", kind: "Local", listen: "", target: "127.0.0.1:" }); }}>Save tunnel</button></div>
    </div>}
    {!list.length ? <div className="td-ht-empty"><Network /><span>No tunnels saved for {host.name}.</span><button onClick={() => setAdding(true)}>New tunnel</button></div> :
      <ul className="td-tn-list">{list.map((x) => {
        const port = t.ports.find((p) => p.id === x.portId); const free = nextFreePort(x.listen, used);
        const st = tunnelStatus(x); const on = x.state === "running"; const hostName = t.hosts.find((h) => h.id === x.hostId)?.name ?? x.hostId;
        const offline = t.hosts.find((h) => h.id === x.hostId)?.status !== "connected";
        const full = `${tunnelLine(x)}${x.users.length ? `. Used by ${plural(x.users.length, "preview tab")}` : ""}`;
        return (<li key={x.id} className={cx("td-tn", `tn-${st.tone}`)} aria-label={`${x.name}: ${tunnelRoute(x, hostName)}. ${full}`}>
          <span className="td-tn-dot" aria-hidden />
          <div className="td-tn-main">
            <div className="td-tn-top"><strong className="td-trunc">{x.name}</strong><span className={cx("td-tn-pill", `tn-${st.tone}`)} data-tip={full}>{st.label}</span>{x.users.length > 0 && <span className="td-tn-uses" data-tip={`Used by ${plural(x.users.length, "preview tab")}`}>{x.users.length} {x.users.length === 1 ? "tab" : "tabs"}</span>}</div>
            <span className="td-tn-route td-mono td-trunc" title={tunnelRoute(x, hostName)}>{tunnelRoute(x, hostName)}</span>
            {st.hint && <span className={cx("td-tn-hint", `tn-${st.tone}`)}>{st.hint}</span>}
            {x.state === "conflict" && <div className="td-tn-fix">
              <button className="td-primary" onClick={() => { t.setTunnelOn(x.id, true, free); say(`${x.name} started on ${free}`); }}>Use {free}</button>
              <input inputMode="numeric" aria-label={`Port for ${x.name}`} placeholder="Port" value={choose[x.id] ?? ""} onChange={(e) => setChoose((m) => ({ ...m, [x.id]: e.target.value }))} />
              <button disabled={!!pErr(choose[x.id] ?? "")} data-reason={pErr(choose[x.id] ?? "")} onClick={() => t.setTunnelOn(x.id, true, Number(choose[x.id]))}>Start</button>
            </div>}
          </div>
          <div className="td-tn-acts">
            {port?.preview && <button className="td-tn-open" disabled={!on} data-reason="Start the tunnel first" data-tip="Open preview" aria-label={`Open preview of ${x.name}`} onClick={() => t.openRouteTab("preview", port.projectId)}><Globe /></button>}
            {x.kind !== "Dynamic" && <button disabled={!on} data-reason="Start the tunnel first" data-tip={`Copy ${tunnelUrl(x)}`} aria-label={`Copy URL of ${x.name}`} onClick={() => copy(tunnelUrl(x))}><Copy /></button>}
            {on ? <button className="td-tn-toggle on" data-tip="Stop" aria-label={`Stop ${x.name}`} onClick={() => { t.setTunnelOn(x.id, false); say(`${x.name} stopped${x.users.length ? `. ${plural(x.users.length, "preview tab")} will show the service as unreachable` : ""}`); }}><Square /></button>
              : x.state === "stopped" ? <button className="td-tn-toggle" disabled={offline} data-reason={`${hostName} is offline`} data-tip="Start" aria-label={`Start ${x.name}`} onClick={() => t.setTunnelOn(x.id, true)}><Play /></button> : null}
            <TunnelMenu name={x.name} running={on} onRestart={() => { t.setTunnelOn(x.id, false); t.setTunnelOn(x.id, true); say(`${x.name} restarted on ${x.listen}`); }} onDelete={x.state === "stopped" ? () => t.setTunnels((ts) => ts.filter((y) => y.id !== x.id)) : undefined} />
          </div>
        </li>);
      })}</ul>}
  </>);
}

/* ---------- Keys & vaults ---------- */
function KeysPage({ item, setItem, say }: Nav) {
  const t = useTau(); const [pass, setPass] = useState<Record<string, string>>({});
  const h = t.hosts.find((x) => x.id === t.toolsHost)!;
  const id = t.identities.find((i) => i.id === item);
  if (id) {
    const v = t.vaults.find((x) => x.id === id.vault)!; const hosts = usedBy(id.id, t.hostIdentity);
    return (<div className="td-ht-form">
      <BackRow label="Back to vaults" onBack={() => setItem(null)} />
      <h3>{id.name}</h3>
      <dl className="td-ht-dl"><dt>Type</dt><dd>{id.type}</dd><dt>Vault</dt><dd>{v.name}</dd><dt>Fingerprint</dt><dd className="td-mono td-wrap">{id.fingerprint}</dd>
        <dt>Public key</dt><dd className="td-mono td-wrap">{id.publicKey ?? "Certificate. The CA holds the public part."}</dd>
        <dt>Private key</dt><dd className="td-muted">Stored in {v.name}; never shown or exported here</dd>
        <dt>Used by</dt><dd>{hosts.length ? hosts.join(", ") : "No host yet"}</dd></dl>
      <div className="td-ht-actions">
        {id.publicKey && <button onClick={() => navigator.clipboard?.writeText(id.publicKey!).then(() => say("Public key copied"), () => say("Copy blocked by the browser"))}><Copy /> Copy public key</button>}
        {h.kind !== "local" && <button className="td-primary" disabled={t.hostIdentity[h.id] === id.id} data-reason={`Already used by ${h.name}`} onClick={() => { t.setHostIdentity((m) => ({ ...m, [h.id]: id.id })); say(`${h.name} now connects with ${id.name}`); }}>Use for {h.name}</button>}
      </div>
    </div>);
  }
  return (<>
    <div className="td-ht-head"><h3>Keys &amp; vaults</h3>{h.kind !== "local" && <span className="td-small td-muted">{h.name} uses {t.identities.find((i) => i.id === t.hostIdentity[h.id])?.name ?? "the SSH agent"}</span>}</div>
    {t.vaults.map((v) => {
      const ids = t.identities.filter((i) => i.vault === v.id);
      return (<section key={v.id} className="td-vault" aria-label={v.name}>
        <header>{v.locked ? <LockKeyhole /> : <LockKeyholeOpen />}<strong>{v.name}</strong><span className="td-small td-muted">{v.scope}</span>
          {v.locked ? <span className="td-small td-amber td-vault-st">Locked</span> : <button className="td-vault-st" onClick={() => t.setVaults((vs) => vs.map((x) => (x.id === v.id ? { ...x, locked: true } : x)))}>Lock</button>}</header>
        {v.locked ? <form className="td-vault-unlock" onSubmit={(e) => { e.preventDefault(); const next = unlockVault(t.vaults, v.id, pass[v.id] ?? ""); t.setVaults(next); if (!next.find((x) => x.id === v.id)!.locked) { say(`${v.name} unlocked with ${ids.length} identities`); setPass((m) => ({ ...m, [v.id]: "" })); } }}>
          <label className={cx("td-field", v.error && "invalid")}>Passphrase for {v.name}<input type="password" autoComplete="off" value={pass[v.id] ?? ""} onChange={(e) => setPass((m) => ({ ...m, [v.id]: e.target.value }))} />{v.error ? <span className="td-field-err" role="alert">{v.error}</span> : null}</label>
          <button className="td-primary" type="submit">Unlock</button></form>
          : !ids.length ? <div className="td-ht-empty"><KeyRound /><span>No identities in {v.name}.</span><button onClick={() => { const n = { id: `k${Date.now()}`, name: `Ed25519 ${v.name.split(" ")[0]}`, type: "Ed25519", vault: v.id, fingerprint: "SHA256:Tq9rB2vL7cXw4KmP0sYd8NfJ3hGa6EuZ1oRi5VnWk2Q", publicKey: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIB7v…Xr4 vinh@vinh-pc" }; t.setIdentities((x) => [...x, n]); say(`Key generated in ${v.name} . The private part stays in the vault.`); }}><Plus /> Generate key</button></div>
          : <ul className="td-ht-rows">{ids.map((i) => <li key={i.id}><button className="td-ht-rowbtn" onClick={() => setItem(i.id)}><KeyRound /><span>{i.name}<small>{i.type}, {usedBy(i.id, t.hostIdentity).join(", ") || "not used"}</small></span><span className="td-mono td-small td-muted td-fp">{i.fingerprint.slice(0, 19)}…</span><ChevronRight /></button></li>)}</ul>}
      </section>);
    })}
  </>);
}

/* ---------- Terminal tools ---------- */
function TermToolsPage({ item, setItem, say }: Nav) {
  const t = useTau(); const [tab, setTab] = useState<"Snippets" | "Session logs">("Snippets");
  const [typed, setTyped] = useState(""); const [q, setQ] = useState(""); const [log, setLog] = useState(0);
  const h = t.hosts.find((x) => x.id === t.toolsHost)!;
  const pane = useMemo(() => { for (const p of t.projects.filter((x) => x.hostId === h.id)) for (const tb of t.tabs[p.id] ?? []) { const pn = tb.panes.find((x) => x.kind === "shell"); if (pn) return { pn, tb, p }; } return null; }, [t.projects, t.tabs, h.id]);
  const proj = t.projects.find((p) => p.hostId === h.id);
  const run = (cmd: string) => { if (!pane) return; t.runCommand(pane.pn.id, cmd, true); say(`Ran “${cmd}” in ${pane.tb.name} on ${h.name}`); setItem(null); setTyped(""); };
  const confirmSnip = item?.startsWith("confirm:") ? initialSnippets[Number(item.slice(8))] : undefined;
  const lg = sessionLogs[log]!; const lines = lg.body.split("\n"); const hits = q ? lines.filter((l) => l.toLowerCase().includes(q.toLowerCase())) : lines;
  if (confirmSnip) return (<div className="td-ht-form">
    <BackRow label="Back to snippets" onBack={() => { setItem(null); setTyped(""); }} />
    <h3 className="td-red">Run on production?</h3>
    <p><code>{confirmSnip.cmd}</code> will run on <strong>{h.name}</strong> in {pane?.tb.name}. This can stop or change live services.</p>
    <label className="td-field">Type <strong>{h.name}</strong> to confirm<input value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
    <div className="td-ht-actions"><button onClick={() => { setItem(null); setTyped(""); }}>Cancel</button><button className="td-danger" disabled={typed !== h.name} data-reason={`Type ${h.name} to confirm`} onClick={() => run(confirmSnip.cmd)}>Run on {h.name}</button></div>
  </div>);
  return (<>
    <div className="td-seg" role="tablist" aria-label="Terminal tools">{(["Snippets", "Session logs"] as const).map((x) => <button key={x} role="tab" aria-selected={tab === x} onClick={() => setTab(x)}>{x}</button>)}</div>
    {tab === "Snippets" ? (<>
      {!pane && <div className="td-ht-empty"><TerminalIcon /><span>No terminal open on {h.kind === "local" ? "This computer" : h.name}. Snippets run in an open terminal.</span>{proj && h.status === "connected" && <button onClick={() => { t.openProject(proj.id); t.newShellTab(undefined, proj.id); }}>Open terminal on {h.kind === "local" ? "This computer" : h.name}</button>}</div>}
      <ul className="td-ht-rows">{initialSnippets.map((s, i) => <li key={s.name} className="td-snippet"><span>{s.name}<code>{s.cmd}</code></span>
        <button disabled={!pane || h.status !== "connected"} data-reason={h.status !== "connected" ? `${h.name} is ${h.status}` : "Open a terminal on this host first"} onClick={() => (h.env === "production" ? setItem(`confirm:${i}`) : run(s.cmd))}><Play /> Run on {h.kind === "local" ? "This computer" : h.name}</button></li>)}</ul>
    </>) : (<div className="td-logs">
      <ul className="td-ht-rows td-logs-list">{sessionLogs.map((l, i) => <li key={l.name}><button className={cx("td-ht-rowbtn", i === log && "selected")} aria-pressed={i === log} onClick={() => setLog(i)}><ScrollText /><span>{l.name}<small>{l.sub}</small></span></button></li>)}</ul>
      <div className="td-logs-view">
        <div className="td-ht-actions"><label className="td-search"><Search /><input aria-label="Search log" placeholder="Search this log" value={q} onChange={(e) => setQ(e.target.value)} /></label><span className="td-small td-muted">{q ? `${hits.length} of ${lines.length} lines` : `${lines.length} lines`}</span>
          <button onClick={() => { const url = URL.createObjectURL(new Blob([lg.body], { type: "text/plain" })); const a = document.createElement("a"); a.href = url; a.download = `${lg.name.replace(/[^\w]+/g, "-")}.log`; a.click(); URL.revokeObjectURL(url); say(`Exported ${a.download}`); }}><Download /> Export</button></div>
        <pre className="td-logs-pre">{hits.length ? hits.join("\n") : `No line contains “${q}”.`}</pre>
      </div>
    </div>)}
  </>);
}

/** Status bar: running work stays visible after Host tools closes and reopens the right page. */
export function RunningWork() {
  const t = useTau(); const s = queueSummary(t.queue.jobs); const tn = t.tunnels.filter((x) => x.state === "running").length;
  if (!s.running && !tn && !s.failed) return null;
  return (<span className="td-footer-work">
    {(s.running > 0 || s.failed > 0) && <button onClick={() => t.setTools("SFTP")} data-tip="Open SFTP transfers"><FolderSync />{s.running ? `${plural(s.running, "transfer")}` : ""}{s.running && s.failed ? <span aria-hidden style={{ width: 8 }} /> : null}{s.failed ? <span className="td-red">{s.failed} failed</span> : null}</button>}
    {tn > 0 && <button onClick={() => t.setTools("Tunnels")} data-tip="Open tunnels"><Network />{plural(tn, "tunnel")}</button>}
  </span>);
}

