import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { Monitor, Smartphone } from "lucide-react";
import { TauProvider, readSettings, useTau } from "@/tau/store";
import { Desktop } from "@/tau/desktop";
import { Mobile } from "@/tau/mobile";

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

/** Review-only control, outside the product chrome. */
function DeviceSwitch() {
  const t = useTau();
  return (
    <div className="tm"><div className="td-device" role="group" aria-label="Prototype device">Prototype
      {(["desktop", "mobile"] as const).map((d) => <button key={d} aria-pressed={t.device === d} onClick={() => t.setDevice(d)}>{d === "desktop" ? <Monitor /> : <Smartphone />}{d === "desktop" ? "Desktop" : "Mobile"}</button>)}
    </div></div>
  );
}

function App() {
  const t = useTau();
  useEffect(() => {
    if (window.innerWidth < 760) t.setDevice("mobile");
    t.boot(readSettings());
    t.setBooted(true);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t.booted) return <div className="tm td-app" />;
  return <>{t.device === "mobile" ? <Mobile /> : <Desktop />}<DeviceSwitch /></>;
}
