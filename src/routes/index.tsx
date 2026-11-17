import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, FlaskConical, Laptop2, Monitor, Moon, NotebookText, Smartphone, Sun } from "lucide-react";
import { TauProvider, readSettings, useTau, type Platform, type ThemePref } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import { Mobile } from "@/tau/mobile";
import { cx } from "@/tau/parts";
import { SCENARIOS, type Scenario } from "@/tau/addhost-logic";
import { DEP_SCENARIOS, type DepScenario } from "@/tau/settings-data";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Tauminus — Local terminal, remote hosts when you need them" },
      { name: "description", content: "Open a local shell immediately. Add SSH hosts when you need them. Keep every host, project, tab and agent in one workspace." },
      { property: "og:title", content: "Tauminus — Terminal workspace" },
      { property: "og:description", content: "Local shells first, SSH hosts when you need them, every tab and agent in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: () => <TauProvider><App /></TauProvider>,
});

function Seg<T extends string>({ label, value, set, items }: { label: string; value: T; set: (v: T) => void; items: [T, string, typeof Monitor][] }) {
  return <div className="td-review-seg" role="group" aria-label={label}>{items.map(([v, l, I]) => <button key={v} aria-pressed={value === v} onClick={() => set(v)}><I />{l}</button>)}</div>;
}

/** Review layer: lives in its own strip below the simulated screen, never over app actions. */
function ReviewLayer() {
  const t = useTau(); const [open, setOpen] = useState(true);
  useEffect(() => { if (window.innerWidth < 480) setOpen(false); }, []);
  return (
    <div className="td-review-bar" aria-label="Prototype review controls">
      <div className="td-review-pill">
        {open ? <>
          <span className="td-review-label"><FlaskConical /> Prototype</span>
          <Seg label="Device" value={t.device} set={t.setDevice} items={[["desktop", "Desktop", Monitor], ["mobile", "Mobile", Smartphone]]} />
          <Seg<ThemePref> label="Theme" value={t.theme} set={t.setTheme} items={[["system", "System", Laptop2], ["dark", "Dark", Moon], ["light", "Light", Sun]]} />
          {t.device === "desktop" && <Seg<Platform> label="Platform" value={t.platform} set={t.setPlatform} items={[["windows", "Windows", Monitor], ["mac", "macOS", Laptop2]]} />}
          <span className="td-review-group"><label className="td-review-select"><span>Add host scenario</span><select aria-label="Add host scenario" value={t.scenario} onChange={(e) => t.setScenario(e.target.value as Scenario)}>{SCENARIOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <button className="td-review-btn" onClick={() => t.setOverlay({ kind: "addhost" })}>Open Add host</button></span>
          <ShareEvents />
          <span className="td-review-group"><label className="td-review-select"><span>Updates scenario</span><select aria-label="Updates scenario" value={t.depScenario} onChange={(e) => t.setDepScenario(e.target.value as DepScenario)}>{DEP_SCENARIOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <button className="td-review-btn" onClick={() => t.openSettings("updates")}>Open Updates</button></span>
          <DemoScenarios />
          <Notes />
          <button aria-label="Collapse review controls" onClick={() => setOpen(false)}><ChevronLeft /></button>
        </> : <button aria-label="Show review controls" onClick={() => setOpen(true)}><FlaskConical /></button>}
      </div>
    </div>
  );
}

const DEMOS: [string, string][] = [["start", "Start screen"], ["first", "First launch (clears saved state)"], ["restore", "Restore on next launch (reload)"], ["local-only", "This computer only, no hosts"], ["empty", "No project session"], ["rail", "Sidebar as rail"], ["collapsed", "Tree collapsed"], ["tray", "Closed to tray"]];
/** Prototype-only: jump to a review scenario; Reset demo is the only action that restores the mock data. */
function DemoScenarios() {
  const t = useTau(); const [k, setK] = useState("start");
  return (<span className="td-review-group">
    <label className="td-review-select"><span>Scenario</span><select aria-label="Demo scenario" value={k} onChange={(e) => setK(e.target.value)}>{DEMOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
    <button className="td-review-btn" onClick={() => t.applyDemo(k)}>Apply</button>
    <label className="td-review-select"><span>Agent cancel</span><select aria-label="Agent cancel result" value={t.cancelScenario} onChange={(e) => t.setCancelScenario(e.target.value as "confirm" | "fail")}><option value="confirm">Confirms</option><option value="fail">Not confirmed</option></select></label>
    <button className="td-review-btn" onClick={() => { if (window.confirm("Reset demo? All mock data, layout and settings return to the initial state.")) t.applyDemo("reset"); }}>Reset demo</button>
  </span>);
}

/** Prototype notes: what is simulated. A popover so the strip stays one line. */
function Notes() {
  const [open, setOpen] = useState(false);
  return (<span className="td-review-notes">
    <button className="td-review-btn" aria-expanded={open} onClick={() => setOpen(!open)} onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}><NotebookText /> Notes</button>
    {open && <div className="td-review-pop" role="dialog" aria-label="Prototype notes"><ul>
      <li>Simulated: Git stage &amp; commit, file writes, installs and downloads.</li>
      <li>Keys &amp; vaults: any passphrase unlocks; “wrong” shows the error.</li>
      <li>Updates scenario sets the result of Check, Install/Update and app download.</li>
      <li>Fonts marked “not installed” show the fallback on purpose.</li>
    </ul></div>}
  </span>);
}

/** Prototype-only: fire collaboration events on the first active share so each state can be reviewed. */
function ShareEvents() {
  const t = useTau(); const [ev, setEv] = useState("request");
  const id = Object.keys(t.shares).find((k) => t.shares[k]!.active);
  const fire = () => {
    if (!id) return;
    const s = t.shares[id]!; const has = (n: string) => s.participants.some((p) => p.name === n);
    if (ev === "request") { if (!has("Minh")) t.share(id, { t: "invite", name: "Minh", role: "control" }); t.share(id, { t: "request", name: "Minh" }); }
    if (ev === "join") t.share(id, { t: "invite", name: "Linh", role: "view" });
    if (ev === "drop") { if (!has("Linh")) t.share(id, { t: "invite", name: "Linh", role: "view" }); t.share(id, { t: "drop", name: "Linh" }); }
    if (ev === "rejoin") t.share(id, { t: "rejoin", name: "Linh" });
  };
  return (<span className="td-review-group">
    <label className="td-review-select"><span>Share event</span><select aria-label="Share event" value={ev} onChange={(e) => setEv(e.target.value)}><option value="join">Linh joins</option><option value="request">Minh requests control</option><option value="drop">Linh loses connection</option><option value="rejoin">Linh reconnects</option></select></label>
    <button className="td-review-btn" disabled={!id} title={id ? undefined : "Start sharing a session first"} onClick={fire}>Send</button>
  </span>);
}

function App() {
  const t = useTau();
  useEffect(() => {
    if (window.innerWidth < 760) t.setDevice("mobile");
    t.boot(readSettings());
    t.setBooted(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="tm td-stage">
      {!t.booted ? <div className="td-stage-area maximized" /> : t.device === "mobile" ? <div className={cx("td-stage-area", "maximized")}><Mobile /></div> : <Desktop />}
      <ReviewLayer />
    </div>
  );
}
