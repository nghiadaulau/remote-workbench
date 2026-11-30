/**
 * Phone gestures: long press, swipe a row to reveal an action, and a bottom action sheet. Pointer events only, so a
 * mouse in the prototype behaves like a finger. Each gesture also has a visible way in (a button or a menu), so nothing
 * is reachable only by gesture.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { MenuEntry } from "./tree-menu";

const buzz = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* not supported */ } };

/**
 * Fires after `ms` of holding still. Moving more than 8 px cancels, as a scroll would. Returns handlers and whether
 * the last press fired, so the click that ends a long press can be ignored.
 */
export function useLongPress(onLong: () => void, ms = 400) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null); const start = useRef<{ x: number; y: number } | null>(null); const fired = useRef(false);
  const clear = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; };
  useEffect(() => clear, []);
  return {
    fired: () => { const f = fired.current; fired.current = false; return f; },
    props: {
      onPointerDown: (e: React.PointerEvent) => { fired.current = false; start.current = { x: e.clientX, y: e.clientY }; clear(); timer.current = setTimeout(() => { fired.current = true; buzz(15); onLong(); }, ms); },
      onPointerMove: (e: React.PointerEvent) => { const s0 = start.current; if (s0 && Math.hypot(e.clientX - s0.x, e.clientY - s0.y) > 8) clear(); },
      onPointerUp: clear, onPointerCancel: clear, onPointerLeave: clear,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    },
  };
}

export interface SwipeAction { label: string; tone: "blue" | "muted" | "red"; run: () => void }
const WIDTH = 84;
/** Clamps a drag to the action width on the side that has an action. */
export function swipeOffset(dx: number, left?: SwipeAction, right?: SwipeAction): number {
  if (dx > 0) return right ? Math.min(dx, WIDTH * 1.4) : 0;
  return left ? Math.max(dx, -WIDTH * 1.4) : 0;
}
/** Which action a release triggers: past half the action width on a side that has one. */
export function swipeResult(dx: number, left?: SwipeAction, right?: SwipeAction): SwipeAction | undefined {
  if (dx > WIDTH / 2) return right; if (dx < -WIDTH / 2) return left; return undefined;
}

/**
 * A row that slides to reveal an action behind it. Swiping right shows `right` (behind the left edge), swiping left
 * shows `left`. The gesture starts after 12 px sideways and gives way to a vertical scroll after 10 px down.
 */
export function SwipeRow({ left, right, children, onSwiped }: { left?: SwipeAction | undefined; right?: SwipeAction | undefined; children: ReactNode; onSwiped?: () => void }) {
  const [dx, setDx] = useState(0); const [drag, setDrag] = useState(false);
  const s0 = useRef<{ x: number; y: number; on: boolean; off: boolean } | null>(null);
  const end = () => { const a = swipeResult(dx, left, right); s0.current = null; setDrag(false); setDx(0); if (a) { buzz(); a.run(); onSwiped?.(); } };
  const shown = dx > 0 ? right : dx < 0 ? left : undefined;
  return (
    <div className="td-swipe" onPointerDown={(e) => { s0.current = { x: e.clientX, y: e.clientY, on: false, off: false }; }}
      onPointerMove={(e) => { const s = s0.current; if (!s || s.off) return; const mx = e.clientX - s.x, my = e.clientY - s.y;
        if (!s.on) { if (Math.abs(my) > 10) { s.off = true; return; } if (Math.abs(mx) < 12) return; s.on = true; setDrag(true); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }
        setDx(swipeOffset(mx, left, right)); }}
      onPointerUp={end} onPointerCancel={() => { s0.current = null; setDrag(false); setDx(0); }}
      onClickCapture={(e) => { if (drag || Math.abs(dx) > 4) { e.stopPropagation(); e.preventDefault(); } }}>
      {shown && <div className={`td-swipe-act ${dx > 0 ? "at-left" : "at-right"} tone-${shown.tone}${Math.abs(dx) > WIDTH / 2 ? " armed" : ""}`} aria-hidden>{shown.label}</div>}
      <div className={`td-swipe-body${drag ? " dragging" : ""}`} style={{ transform: dx ? `translateX(${dx}px)` : undefined }}>{children}</div>
    </div>
  );
}

/** A bottom sheet of actions with the subject on top. Tapping outside or Esc closes it. */
export function ActionSheet({ title, sub, items, onClose }: { title: string; sub?: string; items: MenuEntry[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus(); }, []);
  const root = document.querySelector(".td-phone") ?? document.body;
  return createPortal(
    <div className="td-asheet-wrap" onClick={onClose} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div ref={ref} className="td-asheet anim-in" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="td-asheet-handle" aria-hidden />
        <div className="td-asheet-subject"><strong className="td-trunc">{title}</strong>{sub && <small className="td-trunc">{sub}</small>}</div>
        <div className="td-asheet-group" role="menu" aria-label={`${title} actions`}>
          {items.map((it, i) => it === "sep" ? <div key={`s${i}`} className="td-asheet-sep" role="separator" /> : (
            <button key={it.label} role="menuitem" className={it.danger ? "danger" : undefined} disabled={!it.run} onClick={() => { onClose(); it.run?.(); }}>
              {it.icon}<span>{it.label}</span>{!it.run && it.reason && <small>{it.reason}</small>}
            </button>
          ))}
        </div>
        <button className="td-asheet-cancel" onClick={onClose}>Cancel</button>
      </div>
    </div>, root);
}
