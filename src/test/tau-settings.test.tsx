import { describe, expect, it } from "vitest";
import { EMPTY_PREFS, applyCheck, canUpdate, clearOverride, effective, findConflict, override, resetGroup, restartPlan, setBinding, setValue, updateImpact, comboFromEvent, type Dep } from "@/tau/settings-logic";
import { matchShortcut } from "@/tau/store";

describe("scope inheritance and override", () => {
  it("host inherits the app value until overridden", () => {
    let p = setValue(EMPTY_PREFS, "connections.timeout", 30);
    expect(effective(p, "connections.timeout", "dev-box")).toMatchObject({ value: 30, inherited: true });
    p = setValue(override(p, "connections.timeout", "dev-box"), "connections.timeout", 60, "dev-box");
    expect(effective(p, "connections.timeout", "dev-box").value).toBe(60);
    expect(effective(p, "connections.timeout").value).toBe(30);
    expect(effective(p, "connections.timeout", "gpu-lab").value).toBe(30);
    expect(effective(clearOverride(p, "connections.timeout", "dev-box"), "connections.timeout", "dev-box").value).toBe(30);
  });
  it("app-only settings cannot be set in a host scope", () => {
    expect(setValue(EMPTY_PREFS, "appearance.theme", "light", "dev-box")).toBe(EMPTY_PREFS);
  });
});

describe("reset per group", () => {
  it("app reset restores defaults of that group only and keeps host overrides", () => {
    let p = setValue(setValue(EMPTY_PREFS, "appearance.theme", "light"), "terminal.size", 15);
    p = setValue(p, "terminal.bell", "off", "dev-box");
    const r = resetGroup(p, "appearance");
    expect(effective(r, "appearance.theme").value).toBe("system");
    expect(effective(r, "terminal.size").value).toBe(15);
    const t = resetGroup(r, "terminal");
    expect(effective(t, "terminal.size").value).toBe(12);
    expect(effective(t, "terminal.bell", "dev-box").value).toBe("off");
  });
  it("host reset drops only that host's overrides", () => {
    let p = setValue(EMPTY_PREFS, "terminal.bell", "sound");
    p = setValue(p, "terminal.bell", "off", "dev-box");
    const r = resetGroup(p, "terminal", "dev-box");
    expect(effective(r, "terminal.bell", "dev-box")).toMatchObject({ value: "sound", inherited: true });
    expect(effective(r, "terminal.bell").value).toBe("sound");
  });
});

describe("shortcut conflicts", () => {
  it("names the clashing command and follows rebinding in matching", () => {
    expect(findConflict(EMPTY_PREFS, "palette", "Ctrl+Shift+H", "windows")?.label).toBe("Toggle sidebar tree or rail");
    expect(findConflict(EMPTY_PREFS, "palette", "Ctrl+Alt+P", "windows")).toBeNull();
    const p = setBinding(EMPTY_PREFS, "palette", "windows", "Ctrl+P");
    const ev = { key: "p", ctrlKey: true, metaKey: false, shiftKey: false };
    expect(comboFromEvent(ev, "windows")).toBe("Ctrl+P");
    expect(matchShortcut(ev, "windows", p)).toBe("palette");
    expect(matchShortcut({ key: "k", ctrlKey: true, metaKey: false, shiftKey: false }, "windows", p)).toBeNull();
  });
});

const dep = (x: Partial<Dep> = {}): Dep => ({ hostId: "dev-box", name: "tmux", installed: "3.3a", available: "3.4", source: "apt", permission: { needs: "sudo", ok: true }, state: "update-available", compat: "", phase: "idle", log: [], ...x });
describe("dependency state machine", () => {
  it("a failed check never becomes Not installed", () => {
    const d = applyCheck(dep(), { kind: "failed", error: "timeout" }, "14:00");
    expect(d.state).toBe("check-failed"); expect(d.installed).toBe("3.3a");
    expect(applyCheck(dep({ installed: undefined as unknown as string, state: "unknown" }), { kind: "failed", error: "x" }, "14:00").state).toBe("check-failed");
  });
  it("running sessions require a choice and never restart automatically", () => {
    const im = updateImpact(dep(), 3);
    expect(im.mustChoose).toBe(true); expect(im.autoRestart).toBe(false); expect(im.restartsServer).toBe(false);
    const r = restartPlan({ terminals: 2, agents: 0, transfers: 1, forwards: 0 });
    expect(r.autoRestart).toBe(false); expect(r.mustConfirm).toBe(true); expect(r.items).toHaveLength(2);
  });
  it("blocks updates without permission, on manual installs and while offline", () => {
    expect(canUpdate(dep({ permission: { needs: "sudo", ok: false } }), true).ok).toBe(false);
    expect(canUpdate(dep({ source: "manual" }), true).ok).toBe(false);
    expect(canUpdate(dep(), false).ok).toBe(false);
    expect(canUpdate(dep(), true)).toMatchObject({ ok: true, verb: "Update" });
  });
});
