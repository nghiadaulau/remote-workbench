import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(" ");
const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

export type DialogSize = "sm" | "md" | "lg" | "palette";

/**
 * The one dialog used by every modal. Centred in the app window (the nearest positioned `.tm` container),
 * full-screen when that container is narrow or short. Traps focus and returns it to the opener.
 * Exception: `anchor="top"` (command palette only) fixes the top edge where the full-height dialog would sit
 * when centred, so the box never jumps as its result count changes.
 * `dirty` makes Escape / Close ask before discarding, inside the same dialog (no stacked modal).
 */
export function Dialog({ onBack, title, description, size = "md", onClose, footer, children, label, dirty, bare, className, anchor = "center" }: {
  anchor?: "center" | "top";
  /** Full-screen back button: pops one level (page → section → item) instead of closing. */
  onBack?: (() => void) | undefined;
  title?: ReactNode; description?: ReactNode | undefined; size?: DialogSize; onClose: () => void; footer?: ReactNode; children?: ReactNode; label?: string | undefined; dirty?: boolean; bare?: boolean; className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const root = ref.current;
    const first = root?.querySelector<HTMLElement>("[data-autofocus]") ?? root?.querySelector<HTMLElement>(".td-dialog-body input:not([disabled]),.td-dialog-body textarea,.td-dialog-body select") ?? root?.querySelector<HTMLElement>(".td-dialog-foot .td-primary:not(.td-danger)") ?? root?.querySelector<HTMLElement>(FOCUSABLE);
    first?.focus();
    return () => { if (opener && document.contains(opener)) opener.focus(); };
  }, []);
  useEffect(() => { if (asking) ref.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus(); }, [asking]);
  const tryClose = () => { if (dirty && !asking) setAsking(true); else onClose(); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); if (asking) setAsking(false); else tryClose(); return; }
    if (e.key !== "Tab" || !ref.current) return;
    const els = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => x.offsetParent !== null || x === document.activeElement);
    if (!els.length) return;
    const a = els[0]!, z = els[els.length - 1]!;
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
    else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  };
  const name = label ?? (typeof title === "string" ? title : "Dialog");
  return (
    <div className={cx("td-scrim", anchor === "top" && "anchor-top")} onMouseDown={(e) => { if (e.target === e.currentTarget) tryClose(); }}>
      <div ref={ref} className={cx("td-dialog anim-in", `size-${size}`, className)} role="dialog" aria-modal="true" aria-label={name} onKeyDown={onKey} onFocus={(e) => { const el = e.target as HTMLElement; if (el.matches("input,textarea")) setTimeout(() => el.scrollIntoView({ block: "center" }), 250); }}>
        {asking ? (<>
          <div className="td-dialog-head"><h2>Discard unsaved input?</h2></div>
          <div className="td-dialog-body"><p>What you typed in “{name}” will be lost.</p></div>
          <div className="td-dialog-foot"><button data-autofocus onClick={() => setAsking(false)}>Keep editing</button><button className="td-danger" onClick={onClose}>Discard</button></div>
        </>) : (<>
          {!bare && <div className="td-dialog-head">
            <button className="td-dialog-back" aria-label="Back" onClick={onBack ?? tryClose}><ArrowLeft /></button>
            <div className="td-dialog-titles"><h2>{title}</h2>{description && <p>{description}</p>}</div>
            <button className="td-dialog-close" aria-label="Close" onClick={tryClose}><X /></button>
          </div>}
          <div className="td-dialog-body">{children}</div>
          {footer && <div className="td-dialog-foot">{footer}</div>}
        </>)}
      </div>
    </div>
  );
}
