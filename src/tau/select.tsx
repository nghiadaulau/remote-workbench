/**
 * The app's dropdown. Same props as a native <select> (value, onChange, disabled, id, aria-label, <option> children),
 * so a native one is replaced by renaming the tag. It renders a button and a listbox drawn by the app, never the OS menu.
 * Keys: Up and Down open and move, Home and End jump, Enter or Space picks, Escape closes, a letter jumps to the next match.
 */
import { Children, isValidElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "./icons";

type Opt = { value: string; label: string; disabled: boolean };
type OptionProps = { value?: string | number; children?: ReactNode; disabled?: boolean };

const text = (n: ReactNode): string => Children.toArray(n).map((c) => (typeof c === "string" || typeof c === "number" ? String(c) : isValidElement<{ children?: ReactNode }>(c) ? text(c.props.children) : "")).join("");
/** Reads <option> elements, also inside arrays and fragments. */
function readOptions(children: ReactNode): Opt[] {
  const out: Opt[] = [];
  Children.forEach(children, (c) => {
    if (!isValidElement(c)) return;
    if (c.type === "option") { const p = (c as ReactElement<OptionProps>).props; const label = text(p.children); out.push({ value: p.value !== undefined ? String(p.value) : label, label, disabled: !!p.disabled }); }
    else out.push(...readOptions((c as ReactElement<{ children?: ReactNode }>).props.children));
  });
  return out;
}

export interface SelectProps {
  value: string | number | undefined; onChange: (e: { target: { value: string } }) => void; children: ReactNode;
  disabled?: boolean | undefined; id?: string | undefined; className?: string | undefined; "aria-label"?: string | undefined;
}

export function Select({ value, onChange, children, disabled, id, className, "aria-label": ariaLabel }: SelectProps) {
  const opts = readOptions(children); const v = value === undefined ? "" : String(value);
  const cur = opts.find((o) => o.value === v) ?? opts[0];
  const [open, setOpen] = useState(false); const [hi, setHi] = useState(0);
  const btn = useRef<HTMLButtonElement>(null); const list = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; width: number; up: boolean }>({ left: 0, top: 0, width: 0, up: false });
  const lid = useId();
  const enabled = opts.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  useLayoutEffect(() => {
    if (!open || !btn.current) return;
    const r = btn.current.getBoundingClientRect(); const h = Math.min(280, opts.length * 30 + 10);
    const up = r.bottom + h + 8 > window.innerHeight && r.top > h + 8;
    setPos({ left: r.left, top: up ? r.top - h - 4 : r.bottom + 4, width: r.width, up });
  }, [open, opts.length]);
  useEffect(() => {
    if (!open) return; setHi(Math.max(0, opts.findIndex((o) => o.value === v))); list.current?.focus();
    const down = (e: PointerEvent) => { const n = e.target as Node; if (!list.current?.contains(n) && !btn.current?.contains(n)) setOpen(false); };
    const away = () => setOpen(false);
    document.addEventListener("pointerdown", down); window.addEventListener("resize", away);
    return () => { document.removeEventListener("pointerdown", down); window.removeEventListener("resize", away); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { list.current?.querySelector(`[data-i="${hi}"]`)?.scrollIntoView?.({ block: "nearest" }); }, [hi, open]);
  const pick = (i: number) => { const o = opts[i]; if (!o || o.disabled) return; setOpen(false); btn.current?.focus(); if (o.value !== v) onChange({ target: { value: o.value } }); };
  const step = (d: number) => { const k = enabled.indexOf(hi); const n = enabled[(k + d + enabled.length) % enabled.length]; if (n !== undefined) setHi(n); };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); step(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); step(-1); }
    else if (e.key === "Home") { e.preventDefault(); setHi(enabled[0] ?? 0); }
    else if (e.key === "End") { e.preventDefault(); setHi(enabled[enabled.length - 1] ?? 0); }
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(hi); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); setOpen(false); btn.current?.focus(); }
    else if (e.key === "Tab") setOpen(false);
    else if (e.key.length === 1) { const q = e.key.toLowerCase(); const n = enabled.find((i) => i > hi && opts[i]!.label.toLowerCase().startsWith(q)) ?? enabled.find((i) => opts[i]!.label.toLowerCase().startsWith(q)); if (n !== undefined) setHi(n); }
  };
  return (
    <>
      <button ref={btn} id={id} type="button" className={["td-select", className].filter(Boolean).join(" ")} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? lid : undefined} {...(ariaLabel ? { "aria-label": ariaLabel } : {})}
        onClick={() => setOpen((x) => !x)} onKeyDown={(e) => { if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) { e.preventDefault(); setOpen(true); } }}>
        <span className="td-select-value">{cur?.label ?? ""}</span><ChevronDown className="td-select-chev" aria-hidden />
      </button>
      {open && createPortal(
        <div className="tm"><ul ref={list} id={lid} className={`td-select-list anim-in${pos.up ? " up" : ""}`} role="listbox" tabIndex={-1} aria-activedescendant={`${lid}-${hi}`} style={{ left: pos.left, top: pos.top, minWidth: pos.width }} onKeyDown={keys}>
          {opts.map((o, i) => (
            <li key={`${o.value}-${i}`} id={`${lid}-${i}`} data-i={i} role="option" aria-selected={o.value === v} aria-disabled={o.disabled || undefined} className={["td-select-opt", i === hi && "hi", o.disabled && "off"].filter(Boolean).join(" ")} onMouseEnter={() => !o.disabled && setHi(i)} onClick={() => pick(i)}>
              <span className="td-trunc">{o.label}</span>{o.value === v && <Check className="td-select-check" aria-hidden />}
            </li>
          ))}
        </ul></div>, document.body)}
    </>
  );
}
