import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import type { ReactNode } from "react";
import { TauProvider, useTau, showStartAtLaunch, CONFIRMED_KEY, clampRegion } from "@/tau/store";
import { acceptHostKey, applyQuick, back, canBeReady, connect, emptyForm, finishEnvironment, initialFlow, install, parseQuick, runPreflight, validate, type FlowState, type Scenario } from "@/tau/addhost-logic";
import { matchProject } from "@/tau/discovery";
import { hosts, projects } from "@/tau/data";

const wrap = ({ children }: { children: ReactNode }) => <TauProvider>{children}</TauProvider>;
beforeEach(() => localStorage.clear());
const form = () => applyQuick({ ...emptyForm() }, "vinh@build-01.internal:2222");

describe("quick connect parser", () => {
  it("parses user@host:port, host only and IPv6", () => {
    expect(parseQuick("vinh@build-01.internal:2222")).toEqual({ user: "vinh", host: "build-01.internal", port: "2222" });
    expect(parseQuick("10.0.0.5")).toEqual({ host: "10.0.0.5" });
    expect(parseQuick("root@[fe80::1]:22")).toEqual({ user: "root", host: "fe80::1", port: "22" });
    expect(parseQuick("vinh@ bad")).toBeNull();
  });
  it("fills the form live and names the host after it", () => {
    const f = form();
    expect([f.user, f.host, f.port, f.name]).toEqual(["vinh", "build-01.internal", "2222", "build-01"]);
    expect(applyQuick({ ...f, name: "builder" }, "vinh@other:22").name).toBe("builder");
  });
});

describe("field validation", () => {
  it("names the field that is wrong", () => {
    expect(validate({ ...form(), port: "70000" }).port).toBe("Port must be 1 to 65535");
    expect(validate({ ...form(), port: "0" }).port).toBe("Port must be 1 to 65535");
    expect(validate({ ...form(), user: "" }).user).toBeTruthy();
    expect(validate({ ...form(), host: "bad host" }).host).toBeTruthy();
    expect(validate(form())).toEqual({});
  });
});

const run = (sc: Scenario): FlowState => {
  let s = connect(initialFlow(form()), sc); s = acceptHostKey(s); s = runPreflight(s, sc); return s;
};
describe("step machine", () => {
  it("success reaches Ready only through every step", () => {
    let s = run("success"); expect(s.step).toBe("environment"); expect(s.shell).toBe("zsh");
    s = finishEnvironment(s); expect(s.step).toBe("ready"); expect(canBeReady(s)).toBe(true);
  });
  it("offline and auth stay on Connection with data kept", () => {
    for (const sc of ["offline", "auth"] as Scenario[]) { const s = connect(initialFlow(form()), sc); expect(s.step).toBe("connection"); expect(s.failure?.kind).toBe(sc); expect(s.form.host).toBe("build-01.internal"); }
  });
  it("host key changed needs explicit acceptance", () => {
    const s = connect(initialFlow(form()), "hostkey"); expect(s.step).toBe("verify"); expect(s.hostKeyChanged).toBe(true);
    expect(runPreflight(s, "hostkey").step).toBe("verify");
  });
  it("failed preflight and failed installs never reach Ready", () => {
    const pf = run("preflight-failed"); expect(pf.step).toBe("preflight"); expect(finishEnvironment(pf).step).toBe("preflight");
    for (const sc of ["sudo", "install-failed"] as Scenario[]) {
      const s = install({ ...run(sc), runtime: "tmux" }, sc); expect(s.step).toBe("environment"); expect(s.failure).toBeTruthy(); expect(canBeReady(s)).toBe(false);
      expect(finishEnvironment(s).step).toBe("environment");
    }
  });
  it("install only runs on explicit call and re-checks the version", () => {
    const s = run("sudo"); expect(s.runtime).toBeNull();
    const ok = install({ ...s, runtime: "tmux" }, "success"); expect(ok.step).toBe("ready"); expect(ok.preflight?.runtimes).toContainEqual({ name: "tmux", version: "3.4" });
  });
  it("Back keeps every value entered", () => {
    const s = run("success"); const b = back(back(s));
    expect(b.form).toEqual(s.form); expect(b.shell).toBe("zsh");
  });
});

describe("round 6 follow-ups and start screen", () => {
  it("home-folder projects are not automatic catch-alls", () => {
    expect(matchProject("C:\\Users\\vinh\\Downloads", "local", projects, hosts)).toBeNull();
    expect(matchProject("C:\\work\\tauminus\\src", "local", projects, hosts)?.projectId).toBe("local-tauminus");
  });
  it("confirmed mappings survive a reload", () => {
    const a = renderHook(() => useTau(), { wrapper: wrap });
    const d = a.result.current.placements.find((x) => x.session.name === "work")!;
    act(() => a.result.current.attachDiscovered(d.key, "dev-cloudops"));
    expect(JSON.parse(localStorage.getItem(CONFIRMED_KEY)!)[d.key]).toBe("dev-cloudops");
    a.unmount();
    const b = renderHook(() => useTau(), { wrapper: wrap });
    expect(b.result.current.confirmed[d.key]).toBe("dev-cloudops");
  });
  it("region split is clamped and start screen rules hold", () => {
    expect(clampRegion(95)).toBe(75); expect(clampRegion(5)).toBe(20); expect(clampRegion(NaN)).toBe(40);
    expect(showStartAtLaunch({ startup: "restore", showStart: true }, false)).toBe(true);
    expect(showStartAtLaunch({ startup: "restore", showStart: true }, true)).toBe(false);
    expect(showStartAtLaunch({ startup: "new", showStart: true }, true)).toBe(true);
    expect(showStartAtLaunch({ startup: "new", showStart: false }, true)).toBe(false);
  });
});
