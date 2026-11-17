import { useState } from "react";
import { ArrowLeft, ArrowRight, ArrowUp, Archive, Braces, Check, ChevronRight, Cloud, ContactRound, Download, FileJson, FileText, Folder, FolderSync, History, KeyRound, Laptop, List, LockKeyhole, PanelsTopLeft, Plus, RefreshCw, Server, Terminal as TerminalIcon, Users, X } from "lucide-react";
import { hostRecords, initialKeys, initialSnippets, initialTunnels, sessionLogs, sftpEntries } from "./data";
import { useTau, type ToolSection } from "./store";
import { cx } from "./parts";

const SECTIONS: ToolSection[] = ["Hosts", "SFTP", "Keys & vaults", "Tunnels", "Terminal tools"];
const F = ({ label, value, onChange, type = "text" }: { label: string; value: string; onChange?: (v: string) => void; type?: string }) => <label className="td-form-label">{label}<input type={type} value={value} readOnly={!onChange} onChange={(e) => onChange?.(e.target.value)} /></label>;
const S = ({ label, values, value, onChange }: { label: string; values: string[]; value?: string; onChange?: (v: string) => void }) => <label className="td-form-label">{label}<select value={value} onChange={(e) => onChange?.(e.target.value)} defaultValue={value === undefined ? values[0] : undefined}>{values.map((v) => <option key={v}>{v}</option>)}</select></label>;
const ficon = (k: string) => (k === "folder" ? <Folder /> : k === "json" ? <FileJson /> : k === "archive" ? <Archive /> : <FileText />);

export function HostTools() {
  const t = useTau();
  const [status, setStatus] = useState("");
  const [sub, setSub] = useState("");
  const sec = t.tools; if (!sec) return null;
  const say = (s: string) => setStatus(s);
  return (
    <div className="td-feature-layer" style={{ position: "absolute", inset: 0, zIndex: 10 }}>
      <div className="td-feature-window" style={{ height: "100%", border: 0, borderRadius: 0 }} onKeyDown={(e) => { if (e.key === "Escape") t.setTools(null); }}>
        <header className="td-feature-top"><TerminalIcon /><strong>tauminus</strong><span className="td-muted">/ Host tools</span><button className="td-host-tools-close" onClick={() => t.setTools(null)} aria-label="Return to workspace"><X /> Back to terminal</button></header>
        <nav className="td-feature-tabs" aria-label="Host tools">{SECTIONS.map((s) => <button key={s} className={sec === s ? "selected" : undefined} aria-current={sec === s ? "page" : undefined} onClick={() => { t.setTools(s); setSub(""); setStatus(""); }}>{s}</button>)}</nav>
        <div className="td-feature-body">
          {sec === "Hosts" && <HostsView say={say} />}
          {sec === "SFTP" && <SftpView say={say} />}
          {sec === "Keys & vaults" && <KeysView sub={sub || "Keys"} setSub={setSub} say={say} />}
          {sec === "Tunnels" && <TunnelsView say={say} />}
          {sec === "Terminal tools" && <CommandsView sub={sub || "Snippets"} setSub={setSub} say={say} />}
        </div>
        <div className="td-feature-status" role="status">{status}</div>
      </div>
    </div>
  );
}

function HostsView({ say }: { say: (s: string) => void }) {
  const t = useTau();
  const [sel, setSel] = useState("dev-box");
  const records = [...hostRecords, ...t.hosts.filter((h) => h.kind === "ssh" && !hostRecords.some((r) => r.id === h.id)).map((h) => ({ id: h.id, name: h.name, sub: `${h.user}@${h.addr}`, proto: "SSH", group: h.group ?? "Added" }))];
  const rec = records.find((r) => r.id === sel) ?? records[0]!;
  const live = t.hosts.find((h) => h.id === sel);
  const groups = [...new Set(records.map((r) => r.group))];
  return (<>
    <h3>Hosts &amp; connections</h3><p className="td-feature-sub">Saved machines, shared settings and the way you connect. This computer needs no connection.</p>
    <div className="td-feature-columns"><section>
      <div className="td-feature-actions" style={{ marginTop: 0, marginBottom: 18 }}><button onClick={() => say("Import from ~/.ssh/config is simulated · 2 hosts found")}><Download /> Import</button><button onClick={() => say("Cloud inventory is simulated in the prototype")}><Cloud /> Cloud inventory</button><button onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /> New host</button></div>
      <button className="td-host-record" onClick={() => { t.openProject("local-home"); }}><Laptop /><span>This computer<small>Local · {t.hosts[0]!.os} · no SSH</small></span><span className="td-tag">Local</span></button>
      {groups.map((g) => (<div key={g}><h4>{g} <span className="td-tag">Group</span></h4>
        {records.filter((r) => r.group === g).map((r) => { const h = t.hosts.find((x) => x.id === r.id); return (
          <button key={r.id} className={cx("td-host-record", sel === r.id && "selected")} onClick={() => setSel(r.id)}><Server /><span>{r.name}<small>{r.sub}{h ? ` · ${h.status}` : ""}</small></span><span className="td-tag">{r.proto}</span></button>); })}
      </div>))}
      <div className="td-share-summary">Group defaults<br /><strong>Work identity · bastion jump host</strong><br />Individual hosts can override inherited settings.</div>
      <div className="td-feature-actions"><button disabled={!live} onClick={() => { const p = t.projects.find((x) => x.hostId === sel); if (p) t.openProject(p.id); }}><TerminalIcon /> Open shell</button><button onClick={() => t.setTools("SFTP")}><FolderSync /> Browse files</button></div>
    </section>
    <section className="td-feature-card" key={sel}>
      <h4>Edit {rec.name}</h4>
      <div className="td-form-grid"><F label="Label" value={rec.name} /><S label="Protocol" values={["SSH", "Mosh", "Telnet", "Serial"]} value={rec.proto} onChange={() => {}} /><F label="Hostname / IP" value={rec.sub.split("@")[1]!} /><F label="Port" value="22" /></div>
      <div className="td-form-grid"><F label="Username" value={rec.sub.split("@")[0]!} /><S label="Authentication" values={["Work identity · inherited", "Private key", "Password", "Certificate", "SSH agent", "Security key"]} /></div>
      {t.inventory[sel] && <div className="td-share-summary">Runtimes: <strong>{t.inventory[sel]!.runtimes.map((r) => `${r.name} ${r.version}`).join(", ") || "none (plain SSH)"}</strong> · {t.discovered.filter((d) => d.hostId === sel).length} discovered sessions · scanned {t.inventory[sel]!.scannedAt}{t.inventory[sel]!.error ? <><br /><span className="td-red">{t.inventory[sel]!.error}</span></> : null}</div>}
      <F label="Tags" value={rec.group === "Production" ? "production" : "development, coding"} />
      <details className="td-feature-disclosure"><summary>Advanced connection</summary><S label="Jump host" values={["bastion · inherited", "Direct connection"]} /><S label="Proxy" values={["None", "SOCKS5", "HTTP CONNECT"]} /><S label="Agent forwarding" values={["Disabled", "Enabled"]} /></details>
      <div className="td-feature-actions">
        <button onClick={() => say(live?.status === "offline" ? `${rec.name}: connection refused · host is offline` : rec.proto === "Serial" ? "Serial line opened (simulated)" : `${rec.name}: connected in 84 ms · key accepted`)}>Test connection</button>
        {live && live.kind !== "local" && <button disabled={live.status !== "connected" || !!t.scanning[sel]} data-reason={t.scanning[sel] ? "Scan already running" : `${rec.name} is ${live.status}`} onClick={() => t.rescan(sel)}>{t.scanning[sel] ? "Scanning…" : "Rescan sessions"}</button>}
        {live && live.status === "offline" ? <button onClick={() => { t.reconnect(sel); say(`Reconnecting ${rec.name}…`); }}>Reconnect</button> : null}
        <button className="td-primary" onClick={() => say(`${rec.name} saved`)}>Save host</button>
      </div>
    </section></div>
  </>);
}

function SftpView({ say }: { say: (s: string) => void }) {
  const [sel, setSel] = useState<[string, string]>(["left", "settings.json"]);
  const tau = useTau(); const queue = tau.transfers; const setQueue = tau.setTransfers;
  const move = (dir: "up" | "down") => {
    const id = `x${Date.now()}`;
    setQueue((q) => [{ id, file: sel[1], size: sftpEntries.find((e) => e[1] === sel[1])?.[2] ?? "", route: dir === "up" ? "This computer → dev-box" : "dev-box → This computer", state: "active" }, ...q]);
    setTimeout(() => setQueue((q) => q.map((x) => (x.id === id ? { ...x, state: "done" } : x))), 1200);
  };
  const failed = queue.filter((q) => q.state === "failed").length;
  return (<>
    <h3>Transfer files</h3><p className="td-feature-sub">Browse, select and transfer between your devices and hosts.</p>
    <div className="td-transfer-grid">
      {(["left", "right"] as const).map((side, i) => (<div key={side} style={{ display: "contents" }}>
        {i === 1 && <div className="td-transfer-center"><button aria-label="Upload selected file" onClick={() => move("up")}><ArrowRight /></button><button aria-label="Download selected file" onClick={() => move("down")}><ArrowLeft /></button></div>}
        <section className="td-transfer-side">
          <div className="td-transfer-endpoint">{i ? <Server /> : <Laptop />}<select aria-label={`${i ? "Destination" : "Source"} endpoint`}><option>{i ? "dev-box" : "This computer"}</option><option>{i ? "gpu-lab" : "dev-box"}</option></select></div>
          <div className="td-transfer-toolbar"><button aria-label="Parent folder" onClick={() => say("Parent folder")}><ArrowUp /></button><input aria-label={`${i ? "Destination" : "Source"} path`} defaultValue={i ? "/home/vinh/synapse/" : "~/Downloads/"} /><button aria-label="Refresh files" onClick={() => say("Listing refreshed")}><RefreshCw /></button></div>
          <div className="td-transfer-list">{sftpEntries.map(([ic, n, size]) => <button key={n} className={cx("td-transfer-file", sel[0] === side && sel[1] === n && "selected")} onClick={() => setSel([side, n])}>{ficon(ic)}<span>{n}</span><small>{size}</small></button>)}</div>
          <div className="td-feature-actions" style={{ padding: 9 }}><button onClick={() => say(`${sel[1]} opened in the contextual editor (simulated)`)}>Edit file</button><button onClick={() => say(`${sel[1]} · rw-r--r-- vinh:vinh`)}>Permissions</button></div>
        </section>
      </div>))}
    </div>
    <details className="td-transfer-queue" open>
      <summary><ChevronRight className="td-queue-chevron" /><List /><span>Transfer queue</span><span className="td-queue-count">{queue.length} transfers</span>{failed > 0 && <span className="td-amber">{failed} failed</span>}</summary>
      <table className="td-table"><thead><tr><th>File</th><th>Route</th><th>Status</th><th style={{ width: 65 }} /></tr></thead><tbody>
        {queue.map((q) => <tr key={q.id}><td>{q.file}<small>{q.size}</small></td><td>{q.route}</td><td className={q.state === "done" ? "td-green" : q.state === "failed" ? "td-amber" : "td-muted"}>{q.state === "done" ? "Transferred" : q.state === "failed" ? "Permission denied" : "Transferring…"}</td>
          <td>{q.state === "done" ? <Check /> : q.state === "failed" ? <button onClick={() => { setQueue((x) => x.map((y) => (y.id === q.id ? { ...y, state: "active" } : y))); setTimeout(() => setQueue((x) => x.map((y) => (y.id === q.id ? { ...y, state: "done", route: y.route.replace("/etc/", "~/") } : y))), 1200); say("Retrying to a writable folder"); }}>Retry</button> : null}</td></tr>)}
      </tbody></table>
    </details>
  </>);
}

function Tabs({ items, sub, setSub }: { items: string[]; sub: string; setSub: (s: string) => void }) {
  return <div className="td-feature-tabs" style={{ paddingLeft: 0, marginBottom: 18 }}>{items.map((x) => <button key={x} className={sub === x ? "selected" : undefined} onClick={() => setSub(x)}>{x}</button>)}</div>;
}

function KeysView({ sub, setSub, say }: { sub: string; setSub: (s: string) => void; say: (s: string) => void }) {
  const [keys, setKeys] = useState(initialKeys); const [sel, setSel] = useState(0);
  return (<>
    <h3>Access &amp; credentials</h3><p className="td-feature-sub">Keys, reusable identities, trusted hosts and vault preferences.</p>
    <Tabs items={["Keys", "Identities", "Vaults & sync", "Known hosts"]} sub={sub} setSub={setSub} />
    {sub === "Keys" && <div className="td-feature-columns"><section>
      <div className="td-feature-actions" style={{ marginTop: 0, marginBottom: 18 }}><button onClick={() => { setKeys((k) => [...k, { name: `New key ${k.length - 2}`, sub: "Ed25519 · personal vault" }]); setSel(keys.length); say("Ed25519 key generated (simulated)"); }}><Plus /> Generate key</button><button onClick={() => say("Key import is simulated")}><Download /> Import</button></div>
      {keys.map((k, i) => <button key={k.name} className={cx("td-host-record", sel === i && "selected")} onClick={() => setSel(i)}><KeyRound /><span>{k.name}<small>{k.sub}</small></span></button>)}
    </section><section className="td-feature-card"><h4>{keys[sel]!.name}</h4><div className="td-share-summary">{keys[sel]!.sub}<br />Private key never leaves this device.</div><div className="td-form-label">Public key<div className="td-command-code">ssh-ed25519 AAAA… {keys[sel]!.name.toLowerCase().replaceAll(" ", "-")}</div></div>
      <div className="td-feature-actions"><button onClick={() => say("Public key copied")}>Copy public key</button><button onClick={() => say("Installed in dev-box:~/.ssh/authorized_keys (simulated)")}>Install on host…</button></div></section></div>}
    {sub === "Identities" && <div className="td-feature-columns"><section><button className="td-host-record selected"><ContactRound /><span>Work identity<small>vinh · Ed25519 · 2 hosts</small></span></button><button className="td-host-record" onClick={() => say("Production access · deploy · certificate")}><ContactRound /><span>Production access<small>deploy · OpenSSH certificate</small></span></button></section>
      <section className="td-feature-card"><h4>Work identity</h4><F label="Username" value="vinh" /><S label="SSH key" values={["Work · Ed25519", "Choose key…"]} /><S label="Certificate" values={["None", "Production · expires in 8h"]} /><div className="td-share-summary">Used by dev-box and gpu-lab.<br />Inherited from the Development group.</div><button className="td-primary" onClick={() => say("Identity saved")}>Save identity</button></section></div>}
    {sub === "Vaults & sync" && <div className="td-feature-columns"><section><button className="td-host-record selected"><LockKeyhole /><span>Personal vault<small>Only you · on this device</small></span></button><button className="td-host-record" onClick={() => say("Engineering vault · 3 members")}><Users /><span>Engineering<small>Shared vault · 3 members</small></span></button><div className="td-share-summary">Share host configuration separately from credentials.</div></section>
      <section className="td-feature-card"><h4>Personal sync</h4><S label="Sync destination" values={["Not configured", "Synced folder", "Self-hosted storage"]} /><label className="td-targets"><input type="checkbox" defaultChecked /> Sync hosts, groups and snippets</label><label className="td-targets"><input type="checkbox" /> Include keys and identities</label><label className="td-targets"><input type="checkbox" defaultChecked /> Lock vault when idle</label><div className="td-feature-actions"><button onClick={() => say("Vault unlocked (simulated)")}>Unlock vault</button><button className="td-primary" onClick={() => say("Sync preferences saved")}>Save</button></div></section></div>}
    {sub === "Known hosts" && <><h4>Trusted server identities</h4><table className="td-table"><thead><tr><th>Host</th><th>Key type</th><th>Verification</th></tr></thead><tbody><tr><td>dev-box<small>10.24.0.8:22</small></td><td>Ed25519</td><td className="td-green">Previously trusted</td></tr><tr><td>gpu-lab<small>gpu.internal:22</small></td><td>Ed25519</td><td className="td-green">Previously trusted</td></tr><tr><td>staging<small>staging.internal:22</small></td><td>RSA-SHA2</td><td className="td-amber">Key changed · connection blocked</td></tr></tbody></table><div className="td-share-summary">Compare the server fingerprint before updating a changed host key.</div></>}
  </>);
}

function TunnelsView({ say }: { say: (s: string) => void }) {
  const [rules, setRules] = useState(initialTunnels);
  const [type, setType] = useState("Local"); const [host, setHost] = useState("dev-box");
  const [listen, setListen] = useState("127.0.0.1:4300"); const [dest, setDest] = useState("127.0.0.1:3000");
  const explain = type.startsWith("Dynamic") ? `This device :${listen.split(":")[1]}\n        ↓ SOCKS over SSH\n${host} → any destination` : type === "Remote" ? `${host} :${listen.split(":")[1]}\n        ↓ SSH tunnel\nThis device → ${dest}` : `This device :${listen.split(":")[1]}\n        ↓ SSH tunnel\n${host} → ${dest}`;
  return (<>
    <h3>Port forwarding</h3><p className="td-feature-sub">Project previews and host-level tunnels, with explicit endpoints.</p>
    <table className="td-table"><thead><tr><th>Rule</th><th>Route</th><th>State</th><th style={{ width: 65 }} /></tr></thead><tbody>
      {rules.map((r, i) => <tr key={r.name + i}><td>{r.name}<small>{r.type}</small></td><td className="td-tunnel-route">{r.route}</td><td className={r.on ? "td-green" : "td-muted"}>{r.on ? "Forwarding" : "Stopped"}</td><td><button onClick={() => setRules((x) => x.map((y, j) => (j === i ? { ...y, on: !y.on } : y)))}>{r.on ? "Stop" : "Start"}</button></td></tr>)}
    </tbody></table>
    <div className="td-feature-columns" style={{ marginTop: 24 }}><section className="td-feature-card"><h4>New forwarding rule</h4>
      <div className="td-form-grid"><S label="Type" values={["Local", "Remote", "Dynamic (SOCKS)"]} value={type} onChange={setType} /><S label="SSH host" values={["dev-box", "gpu-lab"]} value={host} onChange={setHost} /></div>
      <F label={type === "Remote" ? "Listen on host" : "Listen on this device"} value={listen} onChange={setListen} />{!type.startsWith("Dynamic") && <F label={type === "Remote" ? "Destination reached from this device" : "Destination reached from host"} value={dest} onChange={setDest} />}
      <div className="td-feature-actions"><button className="td-primary" onClick={() => { setRules((x) => [...x, { name: `Rule ${x.length + 1}`, type: type.split(" ")[0]!, route: explain.split("\n")[0]!.trim() + " → " + explain.split("\n")[2]!, on: true }]); say("Rule saved · forwarding"); }}>Save rule</button></div>
    </section><section><h4>How this rule connects</h4><div className="td-command-code">{explain}</div><div className="td-share-summary">Forwarding reports the tunnel state. The application behind the port may still be starting.</div></section></div>
  </>);
}

function CommandsView({ sub, setSub, say }: { sub: string; setSub: (s: string) => void; say: (s: string) => void }) {
  const t = useTau();
  const [snip, setSnip] = useState(1); const [log, setLog] = useState(0); const [bc, setBc] = useState(false); const [cmd, setCmd] = useState("git ch");
  const s = initialSnippets[snip]!;
  const comps = [["git checkout", "Switch branches"], ["git cherry-pick", "Apply a commit"], ["git status", "Show working tree"], ["git stash", "Stash changes"]].filter(([c]) => c!.startsWith(cmd.trim()) && cmd.trim());
  return (<>
    <h3>Terminal tools</h3><p className="td-feature-sub">Reusable commands, session history and workspace controls.</p>
    <Tabs items={["Snippets", "Session logs", "Layouts & broadcast", "Autocomplete"]} sub={sub} setSub={setSub} />
    {sub === "Snippets" && <div className="td-feature-columns"><section><h4>Personal / Operations</h4>{initialSnippets.map((x, i) => <button key={x.name} className={cx("td-host-record", snip === i && "selected")} onClick={() => setSnip(i)}><Braces /><span>{x.name}<small>{x.cmd}</small></span></button>)}</section>
      <section className="td-feature-card"><h4>{s.name}</h4><div className="td-command-code">{s.cmd}</div>
        <div className="td-feature-actions"><button onClick={() => { const pid = t.focusedPaneId; if (pid) { t.setDrafts((d) => ({ ...d, [pid]: s.cmd })); t.setTools(null); } else say("Open a terminal first"); }}>Paste into terminal</button>
          <button className="td-primary" onClick={() => { const pid = t.focusedPaneId; if (pid && t.tab?.type !== "preview") { t.setTools(null); t.runCommand(pid, s.cmd); } else say("Open a terminal first"); }}>Run in current terminal</button></div>
        <p className="td-small td-muted" style={{ marginTop: 10 }}>Production hosts still ask for confirmation.</p></section></div>}
    {sub === "Session logs" && <div className="td-feature-columns"><section>{sessionLogs.map((l, i) => <button key={l.name} className={cx("td-host-record", log === i && "selected")} onClick={() => setLog(i)}><History /><span>{l.name}<small>{l.sub}</small></span><ChevronRight /></button>)}</section>
      <section className="td-feature-card"><h4>{sessionLogs[log]!.name}</h4><div className="td-command-code">{sessionLogs[log]!.body}</div><div className="td-feature-actions"><button onClick={() => say("Bookmarked")}>Bookmark</button></div></section></div>}
    {sub === "Layouts & broadcast" && <div className="td-feature-columns"><section><h4>Saved layouts</h4>{[["Coding", "Agent + tests · dev-box", "dev-synapse"], ["Training", "Agent + train · gpu-lab", "gpu-nlp"], ["Local build", "Shell + tests · This computer", "local-tauminus"]].map(([n, d, pid]) => <button key={n} className="td-host-record" onClick={() => t.openProject(pid!)}><PanelsTopLeft /><span>{n}<small>{d}</small></span><span className="td-tag">Open</span></button>)}</section>
      <section className="td-feature-card"><h4>Broadcast input</h4><p className="td-feature-sub">Choose the terminals that receive your input.</p><div className="td-targets"><label><input type="checkbox" defaultChecked /> staging-01</label><label><input type="checkbox" defaultChecked /> staging-02</label><label><input type="checkbox" /> production</label></div>
        <button className="td-primary" onClick={() => setBc(!bc)}>{bc ? "Stop broadcast" : "Enable broadcast"}</button>{bc && <div className="td-broadcast-banner">Broadcasting to staging-01 and staging-02 (simulated)</div>}</section></div>}
    {sub === "Autocomplete" && <div className="td-feature-columns"><section className="td-feature-card"><h4>Command entry</h4><label className="td-form-label">dev-box · ~/synapse<input value={cmd} onChange={(e) => setCmd(e.target.value)} aria-label="Command entry" /></label>
      {comps.map(([c, d]) => <button key={c} className="td-host-record" onClick={() => setCmd(c!)}>{c}<small>{d}</small></button>)}{!comps.length && <p className="td-small td-muted">No suggestions</p>}</section>
      <section><h4>Suggestions from</h4><label className="td-targets"><input type="checkbox" defaultChecked /> Shell history</label><label className="td-targets"><input type="checkbox" defaultChecked /> Snippets</label><label className="td-targets"><input type="checkbox" defaultChecked /> Paths and command arguments</label></section></div>}
  </>);
}
