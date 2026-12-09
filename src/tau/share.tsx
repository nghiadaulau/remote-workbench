import { Select } from "./select";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { AlertTriangle, Copy, Eye, Hand, Link2, Radio, UserMinus, Users, WifiOff, X } from "./icons";
import { TEAM, type Tab } from "./data";
import { useTau } from "./store";
import { Dialog } from "./dialog";
import { inviteMatches, LINK_EXPIRY, resolveInvitee, scrollbackLines, scrollbackText, SHARE_SCOPE, shareLine, shareMark, sharingStatus, type LinkExpiry, type Member, type Role, type ShareScope } from "./hosttools-logic";
import { cx } from "./parts";

const copiedText = (e: LinkExpiry) => `Link copied. It joins as a viewer and expires in ${LINK_EXPIRY[e]}.`;

/** Share session: scope and link expiry are decided before starting; then invite by name or link, roles, control requests, revoke and end. */
export function ShareDialog({ paneId, onClose }: { paneId: string; onClose: () => void }) {
  const t = useTau(); const found = t.findPane(paneId); const s = t.shares[paneId];
  const [picked, setPicked] = useState<Member[]>([]); const [role, setRole] = useState<Role>("view"); const [note, setNote] = useState("");
  const [scope, setScope] = useState<ShareScope>("now"); const [expiry, setExpiry] = useState<LinkExpiry>("1h");
  const rid = useId();
  if (!found) return null;
  const p = t.projects.find((x) => x.id === found.tab.projectId); const h = t.hosts.find((x) => x.id === p?.hostId);
  const a = (x: Parameters<typeof t.share>[1]) => t.share(paneId, x);
  const joined = s?.participants.map((x) => x.name) ?? [];
  const allIn = TEAM.every((m) => joined.includes(m.name));
  const invite = (people: Member[]) => {
    people.forEach((m) => a({ t: "invite", name: m.name, role }));
    const names = people.map((m) => m.name); const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
    setNote(`${who} joined as ${role === "view" ? (names.length > 1 ? "viewers" : "viewer") : names.length > 1 ? "viewers who can request control" : "viewer who can request control"}`); setPicked([]);
  };
  const desc = `${found.pane.title} in ${p?.name ?? ""} on ${h?.kind === "local" ? "This computer" : h?.name ?? ""}`;
  if (!s?.active) return (
    <Dialog size="md" title="Share session" description={desc} onClose={onClose}
      footer={<><button onClick={onClose}>Cancel</button><button className="td-primary" disabled={h?.status !== "connected"} data-reason={`${h?.name} is ${h?.status}`} onClick={() => t.startShare(paneId, { scope, linkExpiry: expiry })}><Users /> Start sharing</button></>}>
      {s?.ended && <p className="td-small td-muted" role="status">{s.ended}</p>}
      <p>Others see this terminal live. Viewers cannot type; you can hand over control to one person at a time and take it back.</p>
      {h?.env === "production" && <p className="td-red td-small">Production host: anyone you give control can run commands on {h.name}.</p>}
      <fieldset className="td-fieldset td-share-scope">
        <legend id={`${rid}-scope`}>What viewers see</legend>
        <div className="td-choice-list" role="radiogroup" aria-labelledby={`${rid}-scope`}>
          <label className="td-choice"><input type="radio" name={`${rid}-scope`} value="now" checked={scope === "now"} onChange={() => setScope("now")} />
            <span>From now on<small>Viewers see output from this point. Earlier output stays private.</small></span></label>
          <label className="td-choice"><input type="radio" name={`${rid}-scope`} value="start" checked={scope === "start"} onChange={() => setScope("start")} />
            <span>From the start of the session<small>{scrollbackText(scrollbackLines(found.pane.lines))}</small>
              <small className="td-share-warn"><AlertTriangle aria-hidden /> Earlier output can contain secrets, tokens or prod data.</small></span></label>
        </div>
      </fieldset>
      <div className="td-share-expiry"><span id={`${rid}-exp`}>Link expires after</span>
        <Select aria-label="Link expires after" value={expiry} onChange={(e) => setExpiry(e.target.value as LinkExpiry)}>{(Object.keys(LINK_EXPIRY) as LinkExpiry[]).map((k) => <option key={k} value={k}>{LINK_EXPIRY[k]}</option>)}</Select></div>
    </Dialog>
  );
  return (
    <Dialog size="md" title="Share session" description={desc} onClose={onClose}
      footer={<><span className="td-small td-muted td-foot-note">{s.controller === "You" ? "You have control" : `${s.controller} has control`}</span><button className="td-danger" onClick={() => { a({ t: "end" }); onClose(); }}>End sharing</button><button className="td-primary" onClick={onClose}>Done</button></>}>
      <div className="td-share-link"><Link2 /><span className="td-mono">{s.link}</span>
        <Select aria-label="Link expires after" value={s.linkExpiry} onChange={(e) => a({ t: "expiry", value: e.target.value as LinkExpiry })}>{(Object.keys(LINK_EXPIRY) as LinkExpiry[]).map((k) => <option key={k} value={k}>Expires in {LINK_EXPIRY[k]}</option>)}</Select>
        <button onClick={() => navigator.clipboard?.writeText(s.link).then(() => setNote(copiedText(s.linkExpiry)), () => setNote("Copy blocked by the browser"))}><Copy /> Copy link</button></div>
      <p className="td-share-sees" data-testid="share-scope"><Eye aria-hidden />Viewers see: <strong>{SHARE_SCOPE[s.scope]}</strong></p>
      <div className="td-form-row td-share-invite">
        <InviteField picked={picked} setPicked={setPicked} taken={joined} disabled={allIn} onSubmit={invite} />
        <label className="td-field td-share-role">Role<Select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="view">View only</option><option value="control">Can request control</option></Select></label>
        <button className="td-share-add td-primary" disabled={allIn || !picked.length} data-reason={allIn ? "Everyone on the team is invited" : "Add a name or email first"} onClick={() => invite(picked)}>{picked.length > 1 ? `Invite ${picked.length}` : "Invite"}</button>
      </div>
      {note && <p className="td-small td-muted" role="status">{note}</p>}
      {s.requests.map((r) => <div key={r} className="td-share-req" role="alert"><Hand /><span><strong>{r}</strong> requested control</span><button onClick={() => a({ t: "deny", name: r })}>Deny</button><button className="td-primary" onClick={() => a({ t: "allow", name: r })}>Allow</button></div>)}
      <ul className="td-share-people">
        <li><span className="td-avatar">V</span><span>You<small>Owner{s.controller === "You" ? ", has control" : ""}</small></span>{s.controller !== "You" && <button onClick={() => a({ t: "take-back" })}>Take back control</button>}</li>
        {s.participants.map((x) => (
          <li key={x.name} className={cx(x.conn === "lost" && "lost")}><span className="td-avatar">{x.name[0]}</span>
            <span>{x.name}<small>{x.conn === "lost" ? <><WifiOff /> Connection lost. Rejoins automatically.</> : s.controller === x.name ? "Has control. Typing goes to the shell." : x.role === "view" ? "View only" : "Viewing, can request control"}</small></span>
            <Select aria-label={`Role for ${x.name}`} value={x.role} onChange={(e) => a({ t: "role", name: x.name, role: e.target.value as Role })}><option value="view">View only</option><option value="control">Can request control</option></Select>
            {s.controller === x.name ? <button onClick={() => a({ t: "take-back" })}>Revoke control</button> : x.role === "control" && x.conn === "connected" ? <button onClick={() => a({ t: "allow", name: x.name })}>Give control</button> : null}
            <button aria-label={`Remove ${x.name}`} data-tip="Remove from session" onClick={() => a({ t: "revoke", name: x.name })}><UserMinus /></button>
          </li>))}
        {!s.participants.length && <li className="td-muted td-small">Nobody has joined yet. Invite someone or send the link.</li>}
      </ul>
    </Dialog>
  );
}

/** The tab strip and tree mark of a shared tab: a live icon, the viewer count, an amber dot for a waiting control request. */
export function ShareMark({ tab }: { tab: Tab }) {
  const t = useTau(); const m = shareMark(tab.panes.map((p) => t.shares[p.id]));
  if (!m) return null;
  return (<span className={cx("td-share-mark", m.pending && "pending")} role="img" aria-label={m.tip} data-tip={m.tip} data-testid="share-mark">
    <Radio weight="bold" aria-hidden />{m.viewers > 0 && <span className="td-share-n" aria-hidden>{m.viewers}</span>}{m.pending && <span className="td-share-dot" aria-hidden />}
  </span>);
}

/** The bar at the top of a shared pane: who is here, what they see, control requests, and the share's own actions. */
export function ShareBar({ paneId }: { paneId: string }) {
  const t = useTau(); const s = t.shares[paneId];
  if (!s?.active) return null;
  const a = (x: Parameters<typeof t.share>[1]) => t.share(paneId, x);
  const on = s.participants.filter((p) => p.conn === "connected"); const req = s.requests[0]; const other = s.controller !== "You";
  const copy = () => navigator.clipboard?.writeText(s.link).then(() => t.toast(copiedText(s.linkExpiry)), () => t.toast("Copy blocked by the browser"));
  return (
    <div className="td-share-bar" role="region" aria-label="Session sharing">
      <div className="td-share-bar-in">
        <span className="td-share-live"><span className="td-share-pulse" aria-hidden />Sharing</span>
        {on.length > 0 && <span className="td-share-faces" aria-label={on.map((p) => p.name).join(", ")} role="img">
          {on.slice(0, 4).map((p) => <span key={p.name} className={cx("td-avatar", s.controller === p.name && "ctl")} data-tip={p.name} aria-hidden>{p.name[0]}</span>)}
          {on.length > 4 && <span className="td-share-more" aria-hidden>+{on.length - 4}</span>}</span>}
        {other ? <span className="td-share-who"><span className="td-trunc"><strong>{s.controller}</strong> has control</span><button onClick={() => a({ t: "take-back" })}>Take back control</button></span>
          : <span className="td-share-who td-trunc">{on.length ? shareLine(s) : "Nobody has joined yet"}</span>}
        <span className="td-share-scope-tag" data-tip={s.scope === "now" ? "Viewers see output from when sharing started" : "Viewers see the whole scrollback"}>{SHARE_SCOPE[s.scope]}</span>
        <span className="td-share-gap" />
        {req && <span className="td-share-ask" role="alert" data-tip={`${req} requested control`}><Hand aria-hidden /><span className="td-trunc"><strong>{req}</strong><span className="td-share-ask-text"> requested control</span></span>
          <button onClick={() => a({ t: "deny", name: req })}>Deny</button><button className="allow" onClick={() => a({ t: "allow", name: req })}>Allow</button></span>}
        <span className="td-share-acts">
          <button className="td-share-copy" onClick={copy}>Copy link</button>
          <button onClick={() => t.setOverlay({ kind: "share", paneId })}>Manage…</button>
          <button className="td-share-stop" aria-label="Stop sharing" onClick={() => a({ t: "end" })}>Stop<span className="td-share-long">{"\u00a0"}sharing</span></button>
        </span>
      </div>
    </div>
  );
}

/** Status bar item while any session is shared. Opens the share of the first pane with a waiting request, else the first shared pane. */
export function ShareStatus() {
  const t = useTau();
  const live = Object.entries(t.shares).filter(([id, s]) => s.active && t.findPane(id));
  if (!live.length) return null;
  const [id] = live.find(([, s]) => s.requests.length) ?? live[0]!;
  const open = () => { const f = t.findPane(id); if (!f) return; t.openProject(f.tab.projectId, f.tab.id, id); t.setOverlay({ kind: "share", paneId: id }); };
  const label = sharingStatus(live.length);
  return <button className={cx("td-footer-share", live.some(([, s]) => s.requests.length) && "pending")} aria-haspopup="dialog" data-tip="Manage sharing" onClick={open}><Radio weight="bold" aria-hidden />{label}</button>;
}

/** Names or emails of team members as chips, with suggestions. Enter, comma or Tab adds; Backspace on empty removes the last chip. */
function InviteField({ picked, setPicked, taken, disabled, onSubmit }: { picked: Member[]; setPicked: (m: Member[]) => void; taken: string[]; disabled: boolean; onSubmit: (m: Member[]) => void }) {
  const [text, setText] = useState(""); const [err, setErr] = useState(""); const [open, setOpen] = useState(false); const [hi, setHi] = useState(0);
  const id = useId(); const input = useRef<HTMLInputElement>(null);
  const used = [...taken, ...picked.map((m) => m.name)];
  const list = open ? inviteMatches(text, TEAM, used) : [];
  const add = (m: Member) => { setPicked([...picked, m]); setText(""); setErr(""); setHi(0); input.current?.focus(); };
  const commit = (): boolean => { const r = resolveInvitee(text, TEAM, used); if (!r) return false; if ("error" in r) { setErr(r.error); return true; } add(r.member); return true; };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOpen(true); if (list.length) setHi((h) => (h + (e.key === "ArrowDown" ? 1 : list.length - 1)) % list.length); return; }
    if (e.key === "Enter") { e.preventDefault(); if (list.length && text.trim() && list[hi]) { add(list[hi]!); return; } if (!commit() && picked.length) onSubmit(picked); return; }
    if ((e.key === "," || e.key === ";" || (e.key === "Tab" && text.trim())) ) { e.preventDefault(); if (list.length && text.trim() && list[hi]) add(list[hi]!); else commit(); return; }
    if (e.key === "Backspace" && !text && picked.length) { setPicked(picked.slice(0, -1)); return; }
    if (e.key === "Escape" && list.length) { e.stopPropagation(); setOpen(false); }
  };
  return (
    <div className="td-field td-invite">
      <label htmlFor={`${id}-in`}>Invite</label>
      <div className={cx("td-invite-box", !!err && "err", disabled && "off")} onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); input.current?.focus(); } }}>
        {picked.map((m) => <span key={m.name} className="td-chip" title={m.email}>{m.name}<button type="button" aria-label={`Remove ${m.name}`} onClick={() => setPicked(picked.filter((x) => x.name !== m.name))}><X /></button></span>)}
        <input ref={input} id={`${id}-in`} role="combobox" aria-expanded={list.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list" aria-activedescendant={list.length ? `${id}-o${hi}` : undefined}
          aria-invalid={!!err} aria-describedby={err ? `${id}-err` : undefined} disabled={disabled} autoComplete="off" spellCheck={false}
          placeholder={disabled ? "Everyone on the team is invited" : picked.length ? "" : "Name or email"} value={text}
          onChange={(e) => { setText(e.target.value); setErr(""); setOpen(true); setHi(0); }} onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} onKeyDown={onKey} />
      </div>
      {list.length > 0 && <ul id={`${id}-list`} role="listbox" className="td-invite-list">
        {list.map((m, i) => <li key={m.name} id={`${id}-o${i}`} role="option" aria-selected={i === hi} className={cx(i === hi && "hi")} onMouseEnter={() => setHi(i)} onMouseDown={(e) => { e.preventDefault(); add(m); }}>
          <span className="td-avatar sm">{m.name[0]}</span><span>{m.name}</span><small>{m.email}</small></li>)}
      </ul>}
      {err && <span id={`${id}-err`} className="td-field-err" role="alert">{err}</span>}
    </div>
  );
}
