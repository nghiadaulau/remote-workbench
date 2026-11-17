import { useState } from "react";
import { Settings2, Wrench } from "lucide-react";
import { ArrowRightLeft, ArrowUp, Ellipsis, Folder, GitPullRequest, Globe, KeyRound, PanelLeft, PanelsTopLeft, Plug, Plus, Server, Terminal as TerminalIcon, TextCursorInput, Users, ArrowLeft, MessageSquareDot } from "lucide-react";
import { useTau, type MobileView } from "./store";
import { initialKeys, shellLabel } from "./data";
import { StartScreen } from "./start";
import { AttentionItems, DiffView, HostSettings, InspectorBody, LaunchContent, Overlays, PaneBody, PreviewView, Sidebar, cx, paneStatus } from "./parts";
import { HostTools, TransferQueue } from "./tools";
import { DocumentView } from "./files-ui";
import { AgentsList } from "./agents-ui";
import { WindowSwitcher } from "./parts";
import { Bot, Signal, BatteryMedium, Home, ShieldAlert } from "lucide-react";

const NAV: [MobileView, typeof TerminalIcon][] = [["Terminal", TerminalIcon], ["Files", Folder], ["Changes", GitPullRequest], ["Agents", Bot], ["More", Ellipsis]];

export function Mobile() {
  const t = useTau(); const v = t.mobileView; const tab = t.tab; const h = t.host;
  const pane = tab?.panes.find((p) => p.id === t.focusedPaneId) ?? tab?.panes[0];
  const [text, setText] = useState(""); const [ctrl, setCtrl] = useState(false);
  const go = (x: MobileView) => { t.setStartOpen(false); t.setMobileView(x); };
  const send = () => { if (!pane || !text.trim()) return; if (pane.kind === "agent") t.sendToAgent(pane.id, text); else t.runCommand(pane.id, text); setText(""); go("Terminal"); };
  const key = (k: string) => {
    if (!pane) return;
    if (k === "Ctrl") { setCtrl(!ctrl); return; }
    if (k === "↑") { t.toast("Previous command recalled"); return; }
    if (k === "Esc" || (ctrl && k === "C")) { setText(""); setCtrl(false); t.toast("Interrupt sent (simulated)"); return; }
    t.toast(`${k} sent`);
  };
  let body: React.ReactNode;
  if (v === "Terminal") {
    body = !tab ? <div className="td-center-empty"><strong>No open tabs</strong><span>{h.name} · {t.project.path}</span><button className="td-primary" onClick={() => go("New tab")}>New tab</button></div>
      : tab.type === "preview" ? <div className="td-mobile-content"><PreviewView /></div>
      : tab.type === "settings" ? <div className="td-mobile-content"><HostSettings /></div>
      : pane ? <><WindowSwitcher tab={tab} /><PaneBody pane={pane} mobile /></> : null;
  } else if (v === "Files" || v === "Ports") body = <div className="td-mobile-content"><h3>{v}</h3><InspectorBody kind={v} mobile /></div>;
  else if (v === "Changes") body = t.doc ? <div className="td-mobile-doc"><DocumentView /></div> : <div className="td-mobile-content"><h3>Changes</h3><InspectorBody kind="Changes" mobile /></div>;
  else if (v === "New tab") body = <div className="td-mobile-content td-mobile-launch"><h3>New tab</h3><LaunchContent onDone={() => go("Terminal")} /></div>;
  else if (v === "Hosts") body = <div className="td-mobile-content"><h3>Hosts</h3><Sidebar onPick={() => go("Terminal")} /></div>;
  else if (v === "Host settings") body = <div className="td-mobile-content"><HostSettings /></div>;
  else if (v === "Preview") body = <div className="td-mobile-content"><h3>Preview</h3><PreviewView /></div>;
  else if (v === "Agents") body = <div className="td-mobile-content"><h3>Agents · all hosts</h3><AgentsList onPick={() => go("Terminal")} /></div>;
  else if (v === "Needs you") body = <div className="td-mobile-content"><h3>Needs input</h3><AttentionItems onGo={() => go("Terminal")} /></div>;
  else if (v === "Panes") body = (
    <div className="td-mobile-content"><h3>{tab ? `${tab.name} · ${tab.panes.length} pane${tab.panes.length === 1 ? "" : "s"}` : "Tabs"}</h3>
      <div className="td-mobile-grid">{t.projectTabs.flatMap((x) => x.panes.map((p) => { const s = paneStatus(p); return <button key={p.id} className={cx("td-mini-pane", p.id === pane?.id && "selected")} onClick={() => { t.selectTab(x.id); t.focusPane(x.id, p.id); go("Terminal"); }}><TerminalIcon /> {p.title}<span className={s.cls}>{s.text}</span></button>; }))}</div>
      <button className="td-agent-result" onClick={() => { t.setDoc(null); go("Changes"); }}><GitPullRequest /> Review changes</button>
      <button className="td-agent-result" onClick={() => go("Preview")}><Globe /> Preview</button>
      <button className="td-agent-result" onClick={() => go("New tab")}><Plus /> New tab</button></div>
  );
  else if (v === "Compose") body = (
    <div className="td-mobile-content td-compose"><h3>{pane?.kind === "agent" ? `Message ${pane.title}` : `Run on ${h.name}`}</h3><label htmlFor="td-prompt-input">{t.project.name} · {h.name}{t.project.branch ? ` · ${t.project.branch}` : ""}</label>
      <textarea id="td-prompt-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={pane?.kind === "agent" ? "Continue with the offline retry…" : "git status"} autoFocus />
      <button className="td-primary" disabled={!text.trim() || !pane} onClick={send}>Send to terminal <ArrowUp /></button></div>
  );
  else if (v === "Transfers") body = <div className="td-mobile-content"><h3>SFTP transfers</h3><TransferQueue /><button className="td-primary td-mobile-cta" onClick={() => t.setTools("SFTP")}>New transfer</button></div>;
  else if (v === "Keychain") body = <div className="td-mobile-content"><h3>Keychain</h3>{initialKeys.map((k) => <button key={k.name} className="td-agent-result" onClick={() => t.toast(`${k.name} · public key copied`)}><KeyRound /><span>{k.name}<small>{k.sub}</small></span></button>)}</div>;
  else if (v === "Sharing") body = <div className="td-mobile-content"><h3>Share session</h3><div className="td-port"><div>{pane?.title ?? "Terminal"} · {t.project.name}</div><div className="td-muted td-small" style={{ marginTop: 8 }}>You have input control.</div></div><button className="td-primary" onClick={() => t.toast("Demo invite copied · view-only · 1 hour")}>Create view-only invite</button></div>;
  else body = (
    <div className="td-mobile-content"><h3>Workspace tools</h3>
      {([["Needs you", MessageSquareDot, `Needs input · ${t.needsInput}`], ["Panes", PanelsTopLeft, "Tabs & panes"], ["Preview", Globe, "Web preview"], ["Ports", Plug, "Ports & forwards"], ["Transfers", ArrowRightLeft, "SFTP transfers"], ["Hosts", Server, "Hosts"], ] as [MobileView, typeof TerminalIcon, string][]).map(([id, I, l]) => <button key={id} className="td-agent-result" onClick={() => go(id)}><I /> {l}</button>)}
      <button className="td-agent-result" onClick={() => t.setTools("Hosts")}><Wrench /> Host tools</button>
      <button className="td-agent-result" onClick={() => t.setStartOpen(true)}><Home /> Start screen</button>
      <button className="td-agent-result" onClick={() => t.openSettings()}><Settings2 /> Settings</button>
      <button className="td-agent-result" onClick={() => t.setTools("Keys & vaults")}><KeyRound /> Keys &amp; vaults</button>
      {pane && <button className="td-agent-result" onClick={() => t.setOverlay({ kind: "share", paneId: pane.id })}><Users /> Share session</button>}
      <button className="td-agent-result" onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /> Add SSH host</button>
      <p className="td-small td-muted" style={{ marginTop: 12 }}>Phones resume sessions running on your computer or hosts; there is no phone-native shell.</p></div>
  );
  if (t.startOpen) body = <StartScreen />;
  return (
    <div className="tm td-mobile-page">
      <div className={cx("td-phone", h.env === "production" && "td-prod")}>
        <div className="td-phone-status"><span>9:41</span><span aria-hidden="true"><Signal /><BatteryMedium /></span></div>
        <header className="td-phone-head">
          <button onClick={() => go("Hosts")} aria-label="Choose host"><PanelLeft /></button>
          <div className="td-phone-context"><button onClick={() => go("Hosts")}><strong>{h.name}{h.env === "production" && <span className="td-prod-label"> · prod</span>}</strong><small>{t.project.path}{t.project.branch ? ` · ${t.project.branch}` : ""}{tab && pane ? ` · ${pane.kind === "shell" ? shellLabel(pane.shell ?? "") : pane.title}` : ""}</small></button></div>
          <button onClick={() => go("Panes")} aria-label="View panes"><PanelsTopLeft /></button>
          <button onClick={() => go("New tab")} aria-label="New tab"><Plus /></button>
        </header>
        {h.env === "production" && <div className="td-prod-banner" role="note"><ShieldAlert /> Production · {h.name} · commands run on live systems</div>}
        <main className="td-phone-main">{body}</main>
        {v === "Terminal" && !t.startOpen && pane && !pane.question && tab?.type !== "preview" && tab?.type !== "settings" && <>
          <div className="td-phone-input"><input aria-label="Command" placeholder={pane.kind === "agent" ? "Message agent…" : "Type a command…"} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} /></div>
          <div className="td-keybar">{["Esc", "Ctrl", "Tab", "↑", "↓"].map((k) => <button key={k} aria-pressed={k === "Ctrl" ? ctrl : undefined} onClick={() => key(k)}>{k}</button>)}<button onClick={() => go("Compose")} aria-label="Expand input"><TextCursorInput /></button></div>
        </>}
        <nav className="td-phone-nav" aria-label="Workspace views">{NAV.map(([id, I]) => <button key={id} className={v === id && !t.startOpen ? "active" : undefined} aria-current={v === id && !t.startOpen ? "page" : undefined} onClick={() => { if (id === "Changes") t.setDoc(null); go(id); }}><I />{id}</button>)}</nav>
        <div className="td-phone-home" />
        {t.toastMsg && <div className="td-toast" role="status">{t.toastMsg}</div>}
        <Overlays />
        {t.tools && <HostTools />}
      </div>
    </div>
  );
}
