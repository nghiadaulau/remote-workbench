import { plural } from "./copy";
import { useState } from "react";
import { Settings2, Wrench } from "./icons";
import { ArrowRightLeft, ArrowUp, Ellipsis, Folder, GitPullRequest, Globe, KeyRound, PanelLeft, PanelsTopLeft, Plug, Plus, Server, Terminal as TerminalIcon, TextCursorInput, Users, ArrowLeft, MessageSquareDot } from "./icons";
import { useTau, type MobileView } from "./store";
import { initialKeys, shellLabel } from "./data";
import { GoneBanner, StartScreen } from "./start";
import { DiffTab } from "./files-ui";
import { HostIcon, HostStatus, ProjectRows, TabIcon, TabName, AttentionItems, DiffView, HostSettings, InspectorBody, LaunchContent, Overlays, PaneBody, PreviewView, Sidebar, cx, paneStatus } from "./parts";
import { HostTools, TransferQueue } from "./tools";
import { FileView } from "./files-ui";
import { AgentsList } from "./agents-ui";
import { GROUPS, groupSessions } from "./agents";
import { ActionSheet, useLongPress } from "./mobile-gestures";
import { hostMenuItems } from "./tree-menu";
import type { Host } from "./data";
import { WindowSwitcher } from "./parts";
import { ShareBar } from "./share";
import { docSuffixes } from "./tabs-logic";
import { Bot, Signal, BatteryMedium, Home, Laptop, X, ChevronDown, ChevronRight } from "./icons";

export const MOBILE_NAV: [MobileView, typeof TerminalIcon][] = [["Terminal", TerminalIcon], ["Agents", Bot], ["Hosts", Server], ["More", Ellipsis]];
export const MORE_ITEMS = ["Files", "Changes", "Ports", "Host tools", "Settings", "Start screen"] as const;

/** Where the back button of a sub-screen goes. Main tabs have no back button. */
const BACK: Partial<Record<MobileView, MobileView>> = { Files: "More", Changes: "More", Ports: "More", "New tab": "Terminal", Compose: "Terminal", Panes: "Terminal", Preview: "Terminal", Sharing: "Terminal", Transfers: "More", Keychain: "More", "Host settings": "Hosts", "Needs you": "Agents" };

/** A screen's own header: a large title on main tabs, a back button and a centred title on sub-screens. */
function ScreenHead({ title, sub, back, onBack, trailing, collapsed }: { title: string; sub?: React.ReactNode; back?: string | undefined; onBack?: () => void; trailing?: React.ReactNode; collapsed?: boolean }) {
  if (back) return (
    <header className="td-m-head sub">
      <button className="td-m-back" onClick={onBack} aria-label={`Back to ${back}`}><ArrowLeft /><span>{back}</span></button>
      <h2 className="td-trunc">{title}</h2>
      <span className="td-m-head-trail">{trailing}</span>
    </header>
  );
  return (
    <header className={cx("td-m-head large", collapsed && "collapsed")}>
      <span className="td-m-bar-title" aria-hidden>{title}</span>
      <div className="td-m-title"><h2>{title}</h2>{sub && <p>{sub}</p>}</div>
      {trailing && <span className="td-m-head-trail">{trailing}</span>}
    </header>
  );
}

/** Mobile Hosts tab: hosts with connection state, project cards (markers, collapsed tabs, overflow with Files/Changes), Add host last. */
/** A host card's header: tap opens or closes its projects, a long press opens the host's actions. */
function HostHeader({ h, open }: { h: Host; open: boolean }) {
  const t = useTau(); const [sheet, setSheet] = useState(false); const lp = useLongPress(() => setSheet(true)); const k = `h:${h.id}`;
  return (<div className="td-host-row td-m-host-row">
    <button className="td-host-toggle" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} projects on ${h.name}`} onClick={() => { if (lp.fired()) return; t.toggleNode(k); }} {...lp.props}>
      <span className="td-m-host-ico"><HostIcon h={h} /></span>
      <span className="td-m-host-text"><span className="td-host-name td-trunc">{h.name}</span><small className="td-trunc">{h.kind === "local" ? h.os : `${h.user}@${h.addr}`}</small></span>
      <ChevronDown className={cx("td-m-chev", open && "open")} aria-hidden />
    </button>
    <HostStatus h={h} />
    {sheet && <ActionSheet title={h.name} sub={h.kind === "local" ? h.os : `${h.user}@${h.addr}`} items={hostMenuItems(t, h)} onClose={() => setSheet(false)} />}
  </div>);
}

function MobileHosts({ onPick, onView }: { onPick: () => void; onView: (v: "Files" | "Changes") => void }) {
  const t = useTau();
  return (
    <div className="td-mobile-hosts td-m-hosts" role="tree" aria-label="Hosts and projects">
      {t.hosts.map((h) => {
        const k = `h:${h.id}`; const open = t.isOpen(k); const ps = t.projects.filter((p) => p.hostId === h.id);
        return (
          <section key={h.id} className={cx("td-host td-m-host", open && "open")} role="treeitem" aria-expanded={open}>
            <HostHeader h={h} open={open} />
            {open && <div role="group" className="td-m-projects">{ps.map((p) => <ProjectRows key={p.id} projectId={p.id} onPick={onPick} onOpenView={onView} />)}{!ps.length && <p className="td-m-empty">No projects on {h.name}.</p>}</div>}
          </section>
        );
      })}
      <button className="td-agent-result td-mobile-addhost td-m-add" onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /> Add host</button>
    </div>
  );
}

export function Mobile() {
  const t = useTau(); const v = t.mobileView; const tab = t.tab; const h = t.host;
  const pane = tab?.panes.find((p) => p.id === t.focusedPaneId) ?? tab?.panes[0];
  const [text, setText] = useState(""); const [ctrl, setCtrl] = useState<"off" | "once" | "locked">("off"); const [collapsed, setCollapsed] = useState(false);
  const [tabSheet, setTabSheet] = useState(false); const [sx, setSx] = useState<number | null>(null);
  const step = (d: number) => { const ts = t.projectTabs; const i = ts.findIndex((x) => x.id === tab?.id); const n = ts[i + d]; if (n) t.selectTab(n.id); };
  const go = (x: MobileView) => { t.setStartOpen(false); t.setMobileView(x); setCollapsed(false); };
  const send = () => { if (!pane || !text.trim()) return; if (pane.kind === "agent") t.sendToAgent(pane.id, text); else t.runCommand(pane.id, text); setText(""); go("Terminal"); };
  // Ctrl latches like a phone's Shift: one tap holds it for the next key, a second tap locks it, a third releases it.
  const key = (k: string) => {
    if (!pane) return;
    if (k === "Ctrl") { setCtrl((c) => (c === "off" ? "once" : c === "once" ? "locked" : "off")); return; }
    if (ctrl !== "off") { if (ctrl === "once") setCtrl("off"); if (k === "C") { setText(""); t.toast("Interrupt sent (simulated)"); } else t.toast(`Ctrl+${k} sent`); return; }
    if (k === "↑") { t.toast("Previous command recalled"); return; }
    if (k === "Esc") { setText(""); t.toast("Esc sent"); return; }
    t.toast(`${k} sent`);
  };
  let body: React.ReactNode;
  if (v === "Terminal") {
    body = !tab ? <div className="td-center-empty"><strong>No open tabs</strong><span>{t.project.path} on {h.name}</span><button className="td-primary" onClick={() => go("New tab")}>New tab</button></div>
      : tab.type === "preview" ? <div className="td-mobile-content"><PreviewView /></div>
      : tab.type === "settings" ? <div className="td-mobile-content"><HostSettings /></div>
      : tab.type === "diff" && tab.diffFile ? <div className="td-mobile-doc"><DiffTab file={tab.diffFile} /></div>
      : tab.type === "file" && tab.filePath ? <div className="td-mobile-doc"><FileView key={`${tab.id}:${tab.filePath}`} tab={tab} /></div>
      : pane ? <><WindowSwitcher tab={tab} /><ShareBar paneId={pane.id} /><PaneBody pane={pane} mobile /></> : null;
  } else if (v === "Files" || v === "Ports") body = <div className="td-mobile-content"><InspectorBody kind={v} mobile /></div>;
  else if (v === "Changes") body = <div className="td-mobile-content"><InspectorBody kind="Changes" mobile /></div>;
  else if (v === "New tab") body = <div className="td-mobile-content td-mobile-launch"><LaunchContent onDone={() => go("Terminal")} /></div>;
  else if (v === "Hosts") body = <div className="td-mobile-content"><MobileHosts onPick={() => go("Terminal")} onView={go} /></div>;
  else if (v === "Host settings") body = <div className="td-mobile-content"><HostSettings /></div>;
  else if (v === "Preview") body = <div className="td-mobile-content"><PreviewView /></div>;
  else if (v === "Agents") body = <div className="td-mobile-content"><AgentsList touch onPick={() => go("Terminal")} /></div>;
  else if (v === "Needs you") body = <div className="td-mobile-content"><AttentionItems onGo={() => go("Terminal")} /></div>;
  else if (v === "Panes") body = (
    <div className="td-mobile-content">
      <div className="td-mobile-grid">{t.projectTabs.flatMap((x) => x.panes.map((p) => { const s = paneStatus(p); return <button key={p.id} className={cx("td-mini-pane", p.id === pane?.id && "selected")} onClick={() => { t.selectTab(x.id); t.focusPane(x.id, p.id); go("Terminal"); }}><TerminalIcon /> {p.title}<span className={s.cls}>{s.text}</span></button>; }))}</div>
      <button className="td-agent-result" onClick={() => go("Changes")}><GitPullRequest /> Review changes</button>
      <button className="td-agent-result" onClick={() => go("Preview")}><Globe /> Preview</button>
      <button className="td-agent-result" onClick={() => go("New tab")}><Plus /> New tab</button></div>
  );
  else if (v === "Compose") body = (
    <div className="td-mobile-content td-compose"><label htmlFor="td-prompt-input">{t.project.name} on {h.name}{t.project.branch ? `, ${t.project.branch}` : ""}</label>
      <textarea id="td-prompt-input" value={text} onChange={(e) => setText(e.target.value)} placeholder={pane?.kind === "agent" ? "Continue with the offline retry…" : "git status"} autoFocus />
      <button className="td-primary" disabled={!text.trim() || !pane} onClick={send}>Send to terminal <ArrowUp /></button></div>
  );
  else if (v === "Transfers") body = <div className="td-mobile-content"><TransferQueue /><button className="td-primary td-mobile-cta" onClick={() => t.setTools("SFTP")}>New transfer</button></div>;
  else if (v === "Keychain") body = <div className="td-mobile-content">{initialKeys.map((k) => <button key={k.name} className="td-agent-result" onClick={() => t.toast(`${k.name} public key copied`)}><KeyRound /><span>{k.name}<small>{k.sub}</small></span></button>)}</div>;
  else if (v === "Sharing") body = <div className="td-mobile-content"><div className="td-port"><div>{pane?.title ?? "Terminal"} in {t.project.name}</div><div className="td-muted td-small" style={{ marginTop: 8 }}>You have input control.</div></div><button className="td-primary" onClick={() => t.toast("Demo invite copied. View only, expires in 1 hour.")}>Create view-only invite</button></div>;
  else {
    const act: Record<(typeof MORE_ITEMS)[number], [typeof TerminalIcon, () => void]> = {
      Files: [Folder, () => go("Files")], Changes: [GitPullRequest, () => go("Changes")], Ports: [Plug, () => go("Ports")],
      "Host tools": [Wrench, () => t.setTools("Hosts")], Settings: [Settings2, () => t.openSettings()], "Start screen": [Home, () => t.setStartOpen(true)],
    };
    body = (
      <div className="td-mobile-content td-m-more">
        <p className="td-m-group-label">{t.project.name} on {h.name}</p>
        <div className="td-m-group">{MORE_ITEMS.slice(0, 3).map((id) => { const [I, fn] = act[id]; return <button key={id} className="td-agent-result td-m-cell" onClick={fn}><span className={cx("td-m-cell-ico", `ci-${id.replace(/\s/g, "")}`)}><I /></span><span className="td-m-cell-label">{id}</span><ChevronRight className="td-m-cell-chev" aria-hidden /></button>; })}</div>
        <p className="td-m-group-label">App</p>
        <div className="td-m-group">{MORE_ITEMS.slice(3).map((id) => { const [I, fn] = act[id]; return <button key={id} className="td-agent-result td-m-cell" onClick={fn}><span className={cx("td-m-cell-ico", `ci-${id.replace(/\s/g, "")}`)}><I /></span><span className="td-m-cell-label">{id}</span><ChevronRight className="td-m-cell-chev" aria-hidden /></button>; })}</div>
        <p className="td-m-foot">The phone resumes sessions that run on your computer or your hosts. It has no shell of its own.</p></div>
    );
  }
  const titles: Partial<Record<MobileView, string>> = { Files: `Files`, Changes: "Changes", Ports: "Ports", "New tab": "New tab", Preview: "Preview", "Needs you": "Needs input", Panes: tab?.name ?? "Tabs", Compose: pane?.kind === "agent" ? `Message ${pane.title}` : `Run on ${h.name}`, Transfers: "Transfers", Keychain: "Keychain", Sharing: "Share session", "Host settings": "Host settings" };
  // The same groups the list shows, so the header never disagrees with it.
  const grouped = groupSessions(t.sessions); const countOf = (i: number) => grouped.find((g) => g.id === GROUPS[i]?.id)?.rows.length ?? 0;
  const counts = { attention: countOf(0), running: countOf(1) };
  let head: React.ReactNode;
  if (v === "Terminal") head = (
    <header className="td-phone-head td-m-head term" onPointerDown={(e) => setSx(e.clientX)} onPointerUp={(e) => { if (sx !== null && tab && Math.abs(e.clientX - sx) > 50) step(e.clientX < sx ? 1 : -1); setSx(null); }}>
      <div className="td-phone-context"><button onClick={() => { if (tab) setTabSheet(true); }} aria-haspopup={tab ? "dialog" : undefined} aria-label={tab ? `${tab.name}. Show tabs in ${t.project.name}` : "Terminal"}>
        <span className="td-m-term-ico">{tab ? <TabIcon tab={tab} /> : <TerminalIcon />}</span>
        <span className="td-m-term-text"><strong className="td-trunc">{tab?.name ?? t.project.name}<ChevronDown aria-hidden /></strong><small className="td-trunc"><span className={cx("td-m-dot", h.kind !== "local" && h.status !== "connected" && "off")} aria-hidden />{t.project.name} on {h.name}{t.project.branch ? <span className="td-m-branch">{t.project.branch}</span> : null}</small></span>
      </button></div>
      {t.projectTabs.length > 1 && <button className="td-m-count" onClick={() => setTabSheet(true)} aria-label={`${t.projectTabs.length} tabs`}>{t.projectTabs.length}</button>}
      <button onClick={() => go("New tab")} aria-label="New tab" data-tip="New tab"><Plus /></button>
    </header>);
  else if (v === "Agents") head = <ScreenHead collapsed={collapsed} title="Agents" sub={<>{counts.attention > 0 && <span className="td-m-sum warn">{counts.attention} need attention</span>}{counts.running > 0 && <span className="td-m-sum run">{counts.running} running</span>}<span className="td-m-sum">all hosts</span></>} />;
  else if (v === "Hosts") head = <ScreenHead collapsed={collapsed} title="Hosts" sub={`${t.hosts.length} hosts, ${t.hosts.filter((x) => x.kind === "local" || x.status === "connected").length} connected`} trailing={<button className="td-m-head-btn" aria-label="Add host" onClick={() => t.setOverlay({ kind: "addhost" })}><Plus /></button>} />;
  else if (v === "More") head = <ScreenHead collapsed={collapsed} title="More" />;
  else head = <ScreenHead title={titles[v] ?? v} back={BACK[v] ?? "Terminal"} onBack={() => go(BACK[v] ?? "Terminal")} />;
  if (t.startOpen) { body = <StartScreen />; head = null; }
  return (
    <div className="tm td-mobile-page">
      <div className="td-phone">
        <div className="td-phone-status"><span>9:41</span><span aria-hidden="true"><Signal /><BatteryMedium /></span></div>
        {head}
        <main className="td-phone-main" onScroll={(e) => { const c = e.currentTarget.scrollTop > 40; if (c !== collapsed) setCollapsed(c); }}>{v === "Terminal" && !t.startOpen && <GoneBanner projectId={t.project.id} />}{body}</main>
        {v === "Terminal" && !t.startOpen && pane && !pane.question && tab?.type !== "preview" && tab?.type !== "settings" && <>
          <div className="td-keybar td-m-keys" role="toolbar" aria-label="Terminal keys">{["Esc", "Ctrl", "Tab", "↑", "↓", "←", "→"].map((k) => <button key={k} className={k === "Ctrl" && ctrl !== "off" ? `ctrl-${ctrl}` : undefined} aria-pressed={k === "Ctrl" ? (ctrl === "locked" ? true : ctrl === "once" ? "mixed" : false) : undefined} aria-label={k === "Ctrl" ? `Ctrl${ctrl === "once" ? ", held for the next key" : ctrl === "locked" ? ", locked" : ""}` : undefined} onClick={() => key(k)}>{k}</button>)}<button onClick={() => go("Compose")} aria-label="Expand input"><TextCursorInput /></button></div>
          <div className="td-phone-input td-m-input"><input aria-label="Command" disabled={t.host.status !== "connected"} placeholder={t.host.status !== "connected" ? `Input locked: ${t.host.name} is not connected` : pane.kind === "agent" ? "Message the agent" : "Type a command"} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") send(); }} /><button className="td-m-send" aria-label="Send" disabled={!text.trim() || t.host.status !== "connected"} onClick={send}><ArrowUp /></button></div>
        </>}
        {v === "Terminal" && !t.startOpen && pane?.question && <div className="td-keybar td-m-keys smart" role="toolbar" aria-label={`Answers for ${pane.title}`}>
          {pane.question.options.map((o, i) => <button key={o} className={i === 0 ? "accept" : undefined} onClick={() => t.answer(pane.id, i)} aria-label={`Answer ${i + 1}: ${o}`}><b>{i + 1}</b><span>{o}</span></button>)}
          <button className="stop" onClick={() => { const s0 = t.sessions.find((x) => x.paneId === pane.id); if (s0) t.cancelSession(s0.id); }} aria-label={`Stop ${pane.title}`}><b>Esc</b><span>Stop</span></button>
        </div>}
        <nav className="td-phone-nav" aria-label="Workspace views">{MOBILE_NAV.map(([id, I]) => <button key={id} className={v === id && !t.startOpen ? "active" : undefined} aria-current={v === id && !t.startOpen ? "page" : undefined} aria-label={id === "Agents" && t.needsInput ? `Agents, ${t.needsInput} need input` : id} onClick={() => go(id)}><span className="td-nav-ico"><I />{id === "Agents" && t.needsInput > 0 && <span className="td-nav-badge" data-testid="agents-badge">{t.needsInput}</span>}</span>{id}</button>)}</nav>
        {tabSheet && tab && <div className="td-tab-sheet-wrap" onClick={() => setTabSheet(false)}><div className="td-tab-sheet" role="dialog" aria-label={`Tabs in ${t.project.name}`} onClick={(e) => e.stopPropagation()}>
          <div className="td-tab-sheet-head"><strong>Tabs in {t.project.name}</strong><button aria-label="Close" onClick={() => setTabSheet(false)}><X /></button></div>
          {t.projectTabs.map((x) => <button key={x.id} className={cx("td-agent-result", x.id === tab.id && "selected")} aria-current={x.id === tab.id ? "page" : undefined} onClick={() => { t.selectTab(x.id); setTabSheet(false); }}><TabIcon tab={x} /><TabName tab={x} suffix={docSuffixes(t.projectTabs)[x.id]} /></button>)}
        </div></div>}
        <div className="td-phone-home" />
        {t.toastMsg && <div className="td-toast" role="status">{t.toastMsg}</div>}
        <Overlays />
        {t.tools && <HostTools />}
      </div>
    </div>
  );
}
