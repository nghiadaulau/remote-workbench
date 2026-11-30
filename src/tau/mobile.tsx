import { plural } from "./copy";
import { useState } from "react";
import { Settings2, Wrench } from "./icons";
import { ArrowRightLeft, ArrowUp, Ellipsis, Folder, GitPullRequest, Globe, KeyRound, PanelLeft, PanelsTopLeft, Plug, Plus, Server, Terminal as TerminalIcon, TextCursorInput, Users, ArrowLeft, MessageSquareDot } from "./icons";
import { useTau, type MobileView } from "./store";
import { initialKeys, shellLabel } from "./data";
import { GoneBanner, StartScreen } from "./start";
import { DiffTab } from "./files-ui";
import { HostStatus, ProjectRows, TabIcon, AttentionItems, DiffView, HostSettings, InspectorBody, LaunchContent, Overlays, PaneBody, PreviewView, Sidebar, cx, paneStatus } from "./parts";
import { HostTools, TransferQueue } from "./tools";
import { DocumentView } from "./files-ui";
import { AgentsList } from "./agents-ui";
import { WindowSwitcher } from "./parts";
import { Bot, Signal, BatteryMedium, Home, Laptop, X } from "./icons";

export const MOBILE_NAV: [MobileView, typeof TerminalIcon][] = [["Terminal", TerminalIcon], ["Agents", Bot], ["Hosts", Server], ["More", Ellipsis]];
export const MORE_ITEMS = ["Files", "Changes", "Ports", "Host tools", "Settings", "Start screen"] as const;

/** Mobile Hosts tab: hosts with connection state, project cards (markers, collapsed tabs, overflow with Files/Changes), Add host last. */
function MobileHosts({ onPick, onView }: { onPick: () => void; onView: (v: "Files" | "Changes") => void }) {
  const t = useTau();
  const groups = t.hosts.filter((h) => t.projects.some((p) => p.hostId === h.id));
  return (
    <div className="td-mobile-hosts" role="tree" aria-label="Hosts and projects">
      {groups.map((h) => {
        const k = `h:${h.id}`; const open = t.isOpen(k);
        return (
          <div key={h.id} className="td-host" role="treeitem" aria-expanded={open}>
            <div className="td-host-row">
              <button className="td-host-toggle" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} projects on ${h.name}`} onClick={() => t.toggleNode(k)}>
                {h.kind === "local" ? <Laptop /> : <Server />}<span className="td-host-name td-trunc">{h.name}</span>
              </button>
              <HostStatus h={h} />
            </div>
            {open && <div role="group">{t.projects.filter((p) => p.hostId === h.id).map((p) => <ProjectRows key={p.id} projectId={p.id} onPick={onPick} onOpenView={onView} />)}</div>}
          </div>
        );
      })}
      <button className="td-agent-result td-mobile-addhost" onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /> Add host</button>
    </div>
  );
}

export function Mobile() {
  const t = useTau(); const v = t.mobileView; const tab = t.tab; const h = t.host;
  const pane = tab?.panes.find((p) => p.id === t.focusedPaneId) ?? tab?.panes[0];
  const [text, setText] = useState(""); const [ctrl, setCtrl] = useState(false);
  const [tabSheet, setTabSheet] = useState(false); const [sx, setSx] = useState<number | null>(null);
  const step = (d: number) => { const ts = t.projectTabs; const i = ts.findIndex((x) => x.id === tab?.id); const n = ts[i + d]; if (n) t.selectTab(n.id); };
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
    body = !tab ? <div className="td-center-empty"><strong>No open tabs</strong><span>{t.project.path} on {h.name}</span><button className="td-primary" onClick={() => go("New tab")}>New tab</button></div>
      : tab.type === "preview" ? <div className="td-mobile-content"><PreviewView /></div>
      : tab.type === "settings" ? <div className="td-mobile-content"><HostSettings /></div>
      : tab.type === "diff" && tab.diffFile ? <div className="td-mobile-doc"><DiffTab file={tab.diffFile} /></div>
      : pane ? <><WindowSwitcher tab={tab} /><PaneBody pane={pane} mobile /></> : null;
  } else if (v === "Files" || v === "Ports") body = <div className="td-mobile-content"><h3>{v === "Files" ? `Files in ${t.project.name}` : v}</h3><InspectorBody kind={v} mobile /></div>;
  else if (v === "Changes") body = t.doc ? <div className="td-mobile-doc"><DocumentView /></div> : <div className="td-mobile-content"><h3>Changes in {t.project.name}</h3><InspectorBody kind="Changes" mobile /></div>;
  else if (v === "New tab") body = <div className="td-mobile-content td-mobile-launch"><h3>New tab</h3><LaunchContent onDone={() => go("Terminal")} /></div>;
  else if (v === "Hosts") body = <div className="td-mobile-content"><h3>Hosts</h3><MobileHosts onPick={() => go("Terminal")} onView={(x) => { if (x === "Changes") t.setDoc(null); go(x); }} /></div>;
  else if (v === "Host settings") body = <div className="td-mobile-content"><HostSettings /></div>;
  else if (v === "Preview") body = <div className="td-mobile-content"><h3>Preview</h3><PreviewView /></div>;
  else if (v === "Agents") body = <div className="td-mobile-content"><h3>Agents on all hosts</h3><AgentsList touch onPick={() => go("Terminal")} /></div>;
  else if (v === "Needs you") body = <div className="td-mobile-content"><h3>Needs input</h3><AttentionItems onGo={() => go("Terminal")} /></div>;
  else if (v === "Panes") body = (
    <div className="td-mobile-content"><h3>{tab ? `${tab.name}, ${plural(tab.panes.length, "pane")}` : "Tabs"}</h3>
      <div className="td-mobile-grid">{t.projectTabs.flatMap((x) => x.panes.map((p) => { const s = paneStatus(p); return <button key={p.id} className={cx("td-mini-pane", p.id === pane?.id && "selected")} onClick={() => { t.selectTab(x.id); t.focusPane(x.id, p.id); go("Terminal"); }}><TerminalIcon /> {p.title}<span className={s.cls}>{s.text}</span></button>; }))}</div>
      <button className="td-agent-result" onClick={() => { t.setDoc(null); go("Changes"); }}><GitPullRequest /> Review changes</button>
      <button className="td-agent-result" onClick={() => go("Preview")}><Globe /> Preview</button>
      <button className="td-agent-result" onClick={() => go("New tab")}><Plus /> New tab</button></div>
  );
  else if (v === "Compose") body = (
    <div className="td-mobile-content td-compose"><h3>{pane?.kind === "agent" ? `Message ${pane.title}` : `Run on ${h.name}`}</h3><label htmlFor="td-prompt-input">{t.project.name} on {h.name}{t.project.branch ? `, ${t.project.branch}` : ""}</label>
      <textarea id="td-prompt-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={pane?.kind === "agent" ? "Continue with the offline retry…" : "git status"} autoFocus />
      <button className="td-primary" disabled={!text.trim() || !pane} onClick={send}>Send to terminal <ArrowUp /></button></div>
  );
  else if (v === "Transfers") body = <div className="td-mobile-content"><h3>SFTP transfers</h3><TransferQueue /><button className="td-primary td-mobile-cta" onClick={() => t.setTools("SFTP")}>New transfer</button></div>;
  else if (v === "Keychain") body = <div className="td-mobile-content"><h3>Keychain</h3>{initialKeys.map((k) => <button key={k.name} className="td-agent-result" onClick={() => t.toast(`${k.name} public key copied`)}><KeyRound /><span>{k.name}<small>{k.sub}</small></span></button>)}</div>;
  else if (v === "Sharing") body = <div className="td-mobile-content"><h3>Share session</h3><div className="td-port"><div>{pane?.title ?? "Terminal"} in {t.project.name}</div><div className="td-muted td-small" style={{ marginTop: 8 }}>You have input control.</div></div><button className="td-primary" onClick={() => t.toast("Demo invite copied. View only, expires in 1 hour.")}>Create view-only invite</button></div>;
  else {
    const act: Record<(typeof MORE_ITEMS)[number], [typeof TerminalIcon, () => void]> = {
      Files: [Folder, () => go("Files")], Changes: [GitPullRequest, () => { t.setDoc(null); go("Changes"); }], Ports: [Plug, () => go("Ports")],
      "Host tools": [Wrench, () => t.setTools("Hosts")], Settings: [Settings2, () => t.openSettings()], "Start screen": [Home, () => t.setStartOpen(true)],
    };
    body = (
      <div className="td-mobile-content"><h3>More</h3>
        {MORE_ITEMS.map((id) => { const [I, fn] = act[id]; return <button key={id} className="td-agent-result" onClick={fn}><I /> {id}</button>; })}
        <p className="td-small td-muted" style={{ marginTop: 12 }}>Phones resume sessions running on your computer or hosts; there is no phone-native shell.</p></div>
    );
  }
  if (t.startOpen) body = <StartScreen />;
  return (
    <div className="tm td-mobile-page">
      <div className="td-phone">
        <div className="td-phone-status"><span>9:41</span><span aria-hidden="true"><Signal /><BatteryMedium /></span></div>
        <header className="td-phone-head" onPointerDown={(e) => setSx(e.clientX)} onPointerUp={(e) => { if (sx !== null && v === "Terminal" && Math.abs(e.clientX - sx) > 50) step(e.clientX < sx ? 1 : -1); setSx(null); }}>
          <div className="td-phone-context"><button onClick={() => { if (v === "Terminal" && tab) setTabSheet(true); else go("Terminal"); }} aria-haspopup={v === "Terminal" && tab ? "dialog" : undefined} aria-label={tab ? `${tab.name}. Show tabs in ${t.project.name}` : "Terminal"}><strong>{tab?.name ?? t.project.name}</strong><small>{t.project.name} on {h.name}{t.project.branch ? `, ${t.project.branch}` : ""}</small></button></div>
          <button onClick={() => go("New tab")} aria-label="New tab" data-tip="New tab"><Plus /></button>
        </header>
        <main className="td-phone-main">{v === "Terminal" && !t.startOpen && <GoneBanner projectId={t.project.id} />}{body}</main>
        {v === "Terminal" && !t.startOpen && pane && !pane.question && tab?.type !== "preview" && tab?.type !== "settings" && <>
          <div className="td-phone-input"><input aria-label="Command" disabled={t.host.status !== "connected"} placeholder={t.host.status !== "connected" ? `Input locked: ${t.host.name} is not connected` : pane.kind === "agent" ? "Message agent…" : "Type a command…"} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} /></div>
          <div className="td-keybar">{["Esc", "Ctrl", "Tab", "↑", "↓"].map((k) => <button key={k} aria-pressed={k === "Ctrl" ? ctrl : undefined} onClick={() => key(k)}>{k}</button>)}<button onClick={() => go("Compose")} aria-label="Expand input"><TextCursorInput /></button></div>
        </>}
        <nav className="td-phone-nav" aria-label="Workspace views">{MOBILE_NAV.map(([id, I]) => <button key={id} className={v === id && !t.startOpen ? "active" : undefined} aria-current={v === id && !t.startOpen ? "page" : undefined} aria-label={id === "Agents" && t.needsInput ? `Agents, ${t.needsInput} need input` : id} onClick={() => go(id)}><span className="td-nav-ico"><I />{id === "Agents" && t.needsInput > 0 && <span className="td-nav-badge" data-testid="agents-badge">{t.needsInput}</span>}</span>{id}</button>)}</nav>
        {tabSheet && tab && <div className="td-tab-sheet-wrap" onClick={() => setTabSheet(false)}><div className="td-tab-sheet" role="dialog" aria-label={`Tabs in ${t.project.name}`} onClick={(e) => e.stopPropagation()}>
          <div className="td-tab-sheet-head"><strong>Tabs in {t.project.name}</strong><button aria-label="Close" onClick={() => setTabSheet(false)}><X /></button></div>
          {t.projectTabs.map((x) => <button key={x.id} className={cx("td-agent-result", x.id === tab.id && "selected")} aria-current={x.id === tab.id ? "page" : undefined} onClick={() => { t.selectTab(x.id); setTabSheet(false); }}><TabIcon tab={x} /><span className="td-trunc">{x.name}</span></button>)}
        </div></div>}
        <div className="td-phone-home" />
        {t.toastMsg && <div className="td-toast" role="status">{t.toastMsg}</div>}
        <Overlays />
        {t.tools && <HostTools />}
      </div>
    </div>
  );
}
