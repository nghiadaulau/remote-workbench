import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ChevronLeft, FlaskConical, Laptop2, Monitor, Moon, Smartphone, Sun } from "lucide-react";
import { TauProvider, readSettings, useTau, type Platform, type ThemePref } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import { Mobile } from "@/tau/mobile";
import { cx } from "@/tau/parts";
import { SCENARIOS, type Scenario } from "@/tau/addhost-logic";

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
          <label className="td-review-select"><span>Add host scenario</span><select aria-label="Add host scenario" value={t.scenario} onChange={(e) => t.setScenario(e.target.value as Scenario)}>{SCENARIOS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <button className="td-review-btn" onClick={() => t.setOverlay({ kind: "addhost" })}>Open Add host</button>
          <button aria-label="Collapse review controls" onClick={() => setOpen(false)}><ChevronLeft /></button>
        </> : <button aria-label="Show review controls" onClick={() => setOpen(true)}><FlaskConical /></button>}
      </div>
    </div>
  );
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
