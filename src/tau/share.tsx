import { Select } from "./select";
import { useState } from "react";
import { Copy, Hand, Link2, UserMinus, Users, WifiOff } from "./icons";
import { TEAMMATES } from "./data";
import { useTau } from "./store";
import { Dialog } from "./dialog";
import { shareLine, type Role } from "./hosttools-logic";
import { cx } from "./parts";

/** Share session: invite by name or link, roles, control requests, revoke and end. Results show in the pane header too. */
export function ShareDialog({ paneId, onClose }: { paneId: string; onClose: () => void }) {
  const t = useTau(); const found = t.findPane(paneId); const s = t.shares[paneId];
  const [who, setWho] = useState(TEAMMATES[0]!); const [role, setRole] = useState<Role>("view"); const [note, setNote] = useState("");
  if (!found) return null;
  const p = t.projects.find((x) => x.id === found.tab.projectId); const h = t.hosts.find((x) => x.id === p?.hostId);
  const a = (x: Parameters<typeof t.share>[1]) => t.share(paneId, x);
  const free = TEAMMATES.filter((n) => !s?.participants.some((x) => x.name === n));
  const desc = `${found.pane.title} in ${p?.name ?? ""} on ${h?.kind === "local" ? "This computer" : h?.name ?? ""}`;
  if (!s?.active) return (
    <Dialog size="md" title="Share session" description={desc} onClose={onClose}
      footer={<><button onClick={onClose}>Cancel</button><button className="td-primary" disabled={h?.status !== "connected"} data-reason={`${h?.name} is ${h?.status}`} onClick={() => t.startShare(paneId)}><Users /> Start sharing</button></>}>
      {s?.ended && <p className="td-small td-muted" role="status">{s.ended}</p>}
      <p>Others see this terminal live. Viewers cannot type; you can hand over control to one person at a time and take it back.</p>
      {h?.env === "production" && <p className="td-red td-small">Production host: anyone you give control can run commands on {h.name}.</p>}
    </Dialog>
  );
  return (
    <Dialog size="md" title="Share session" description={desc} onClose={onClose}
      footer={<><span className="td-small td-muted td-foot-note">{s.controller === "You" ? "You have control" : `${s.controller} has control`}</span><button className="td-danger" onClick={() => a({ t: "end" })}>End sharing</button><button className="td-primary" onClick={onClose}>Done</button></>}>
      <div className="td-share-link"><Link2 /><span className="td-mono">{s.link}</span><button onClick={() => navigator.clipboard?.writeText(s.link).then(() => setNote("Link copied. It joins as a viewer."), () => setNote("Copy blocked by the browser"))}><Copy /> Copy link</button></div>
      <div className="td-form-row td-share-invite">
        <label className="td-field">Invite<Select value={free.includes(who) ? who : free[0] ?? ""} onChange={(e) => setWho(e.target.value)} disabled={!free.length}>{free.map((n) => <option key={n}>{n}</option>)}</Select></label>
        <label className="td-field">Role<Select value={role} onChange={(e) => setRole(e.target.value as Role)}><option value="view">View only</option><option value="control">Can request control</option></Select></label>
        <button className="td-share-add" disabled={!free.length} data-reason="Everyone on the team is invited" onClick={() => { const n = free.includes(who) ? who : free[0]!; a({ t: "invite", name: n, role }); setNote(`${n} joined as ${role === "view" ? "viewer" : "viewer who can request control"}`); }}>Invite</button>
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

/** Pane header marks: who is here, who has control, pending requests with Allow/Deny. */
export function ShareMarks({ paneId }: { paneId: string }) {
  const t = useTau(); const s = t.shares[paneId]; const line = shareLine(s);
  if (!s?.active || !line) return null;
  const req = s.requests[0];
  return (<span className="td-share-marks">
    <button className="td-share-faces" onClick={() => t.setOverlay({ kind: "share", paneId })} aria-label={`Shared: ${line}. Manage sharing`} data-tip="Manage sharing">
      {s.participants.filter((p) => p.conn === "connected").slice(0, 3).map((p) => <span key={p.name} className={cx("td-avatar sm", s.controller === p.name && "ctl")}>{p.name[0]}</span>)}
      <span>{line}</span>
    </button>
    {req && <span className="td-share-ask" role="alert">{req} requested control<button onClick={() => t.share(paneId, { t: "deny", name: req })}>Deny</button><button className="td-primary" onClick={() => t.share(paneId, { t: "allow", name: req })}>Allow</button></span>}
  </span>);
}
