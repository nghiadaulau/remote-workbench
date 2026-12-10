/** The pane layout menu, opened from the layout button at the right of the tab strip. */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ColumnsPlusRight, Equals, RowsPlusBottom } from "./icons";
import type { Tab } from "./data";
import { useTau } from "./store";
import { LAYOUT_CHOICES, currentChoice, fitsLayout, layoutReason, layoutTree, splitReason, type LayoutChoice, type LayoutNode, type SplitDir } from "./tabs-logic";

/** A tiny drawing of a layout with `n` panes, built from the same tree the work area renders. */
export function LayoutPreview({ choice, n }: { choice: LayoutChoice; n: number }) {
  const tree = choice === "single" ? "0" : layoutTree(choice, Array.from({ length: n }, (_, i) => String(i)));
  // Main and Side draws its main pane wider, as it opens at 60%.
  const draw = (node: LayoutNode | undefined): ReactNode =>
    typeof node === "object"
      ? <span className={node.dir}>{node.kids.map((k, i) => <span key={i} className="td-lp-slot" style={choice === "main" && node === tree && i === 0 ? { flexGrow: 1.5 } : undefined}>{draw(k)}</span>)}</span>
      : <i />;
  return <span className="td-layout-prev" aria-hidden>{draw(tree)}</span>;
}

/** Layout choices with previews (the current one checked, the ones that do not fit disabled with a reason), then Split Right,
 * Split Down and Equalize Sizes. Anchored under its button; arrows, Home and End move, Escape closes and returns focus. */
export function LayoutMenu({ tab, anchor, onClose }: { tab: Tab; anchor: HTMLElement; onClose: (refocus: boolean) => void }) {
  const t = useTau(); const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const r = anchor.getBoundingClientRect();
    setPos({ left: Math.max(8, Math.min(r.right - el.offsetWidth, window.innerWidth - el.offsetWidth - 8)), top: Math.max(8, Math.min(r.bottom + 4, window.innerHeight - el.offsetHeight - 8)) });
    (el.querySelector<HTMLElement>('[aria-checked="true"]:not([disabled])') ?? el.querySelector<HTMLElement>('[role^="menuitem"]:not([disabled])'))?.focus();
  }, [anchor]);
  useEffect(() => {
    const d = (e: PointerEvent) => { const n = e.target as Node; if (!ref.current?.contains(n) && !anchor.contains(n)) onClose(false); };
    document.addEventListener("pointerdown", d); return () => document.removeEventListener("pointerdown", d);
  });

  const n = tab.panes.length; const cur = currentChoice(tab.layout, n, t.maximized === tab.id);
  const choose = (c: LayoutChoice) => { onClose(true); if (c !== cur) t.setTabLayout(tab.id, c); };
  const split = (d: SplitDir) => { onClose(false); t.selectTab(tab.id); t.splitTab(tab.id, d); };
  const why = splitReason(tab); const one = n < 2 ? "Only one pane in this tab" : undefined;
  const keys = (e: React.KeyboardEvent) => {
    const items = Array.from(ref.current?.querySelectorAll<HTMLElement>('[role^="menuitem"]:not([disabled])') ?? []); const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (k: number) => { e.preventDefault(); items[(k + items.length) % items.length]?.focus(); };
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); onClose(true); }
    else if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i < 0 ? -1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(items.length - 1);
    else if (e.key === "Tab") onClose(false);
  };
  const action = (label: string, icon: ReactNode, run: () => void, reason?: string) => (
    <button role="menuitem" className="td-launch-item" disabled={!!reason} data-reason={reason} onClick={run}>
      {icon}<span>{label}</span>{reason && <small>{reason}</small>}
    </button>
  );
  return createPortal(
    <div className="tm"><div ref={ref} className="td-menu td-tab-menu td-tabbar-menu td-layout-menu anim-in" role="menu" aria-label="Pane layout" style={{ left: pos.left, top: pos.top }} onKeyDown={keys}>
      {LAYOUT_CHOICES.map((c) => {
        const reason = layoutReason(c.id, n); const on = cur === c.id;
        return (
          <button key={c.id} role="menuitemradio" aria-checked={on} className="td-launch-item" disabled={!!reason} data-reason={reason} onClick={() => choose(c.id)}>
            <LayoutPreview choice={c.id} n={fitsLayout(c.id, n) ? n : c.id === "grid" || c.id === "main" ? 3 : 2} /><span>{c.label}</span>
            {reason ? <small>{reason}</small> : on ? <Check className="td-layout-check" aria-hidden /> : null}
          </button>
        );
      })}
      <div className="td-menu-sep" role="separator" />
      {action("Split Right", <ColumnsPlusRight />, () => split("right"), why)}
      {action("Split Down", <RowsPlusBottom />, () => split("down"), why)}
      {action("Equalize Sizes", <Equals />, () => { onClose(true); t.equalizePanes(tab.id); }, one)}
    </div></div>, document.body);
}
