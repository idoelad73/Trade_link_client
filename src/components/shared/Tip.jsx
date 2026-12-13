import { useId, useRef, useState, useEffect, cloneElement, isValidElement } from 'react';
import { createPortal } from 'react-dom';

/**
 * Tooltip for anything the user clicks or decides on.
 *
 *   <Tip text="Sends the request to the trade pro">
 *     <button …>Ask availability</button>
 *   </Tip>
 *
 * Shows on mouse hover (short delay), on keyboard focus and on tap (tapping
 * focuses the control). The bubble is drawn at the top level of the page, so
 * scrolling rows, rounded cards and modals can't clip it; it flips below the
 * control when there's no room above and stays inside the screen edges.
 *
 * Screen readers: the text is linked with aria-describedby (a visually hidden
 * copy next to the control) — the control's own name and behaviour don't change.
 *
 * Props
 *   text       the tooltip (one short sentence). Falsy → children render alone.
 *   side       'top' (default) | 'bottom' — preferred side
 *   block      true when the child is full-width (w-full / flex-1 buttons)
 *   className  extra classes for the wrapper (e.g. 'flex-1')
 */
const MAX_W = 240;          // px — keep in sync with max-w below
const EDGE  = 8;            // px — gap kept from the screen edges

export default function Tip({ text, children, side = 'top', block = false, className = '' }) {
  const id      = useId();
  const wrapRef = useRef(null);
  const timer   = useRef(null);
  const [pos, setPos] = useState(null);   // null = hidden

  const place = () => {
    const el = wrapRef.current;
    if (!el) return;
    const r     = el.getBoundingClientRect();
    const vw    = window.innerWidth;
    const below = side === 'bottom' || r.top < 56;           // no room above → below
    const half  = Math.min(MAX_W, vw - EDGE * 2) / 2;
    const x     = Math.min(Math.max(r.left + r.width / 2, EDGE + half), vw - EDGE - half);
    setPos({ x, y: below ? r.bottom + 6 : r.top - 6, below });
  };
  const show = (delay) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(place, delay);
  };
  const hide = () => { clearTimeout(timer.current); setPos(null); };

  // Hide when the page scrolls or resizes — the bubble would drift off its control
  useEffect(() => {
    if (!pos) return undefined;
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [pos]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => clearTimeout(timer.current), []);

  if (!text) return children;

  const child = isValidElement(children)
    ? cloneElement(children, { 'aria-describedby': [children.props['aria-describedby'], id].filter(Boolean).join(' ') })
    : children;

  return (
    <span
      ref={wrapRef}
      className={`relative ${block ? 'flex w-full' : 'inline-flex'} ${className}`}
      onMouseEnter={() => show(300)}
      onMouseLeave={hide}
      onFocus={() => show(0)}
      onBlur={hide}
    >
      {child}
      {/* Read by screen readers via aria-describedby; never shown. It sits
          inside whatever wraps the control — often an ALL-CAPS field label — so
          it gets its own normal-case style: otherwise the help text is read
          out (and copied, and extracted) IN CAPITALS. */}
      <span id={id} className="sr-only normal-case tracking-normal font-normal">{text}</span>
      {pos && typeof document !== 'undefined' && createPortal(
        <span
          role="tooltip"
          aria-hidden="true"
          style={{
            position:  'fixed',
            left:      pos.x,
            top:       pos.y,
            transform: `translate(-50%, ${pos.below ? '0' : '-100%'})`,
            maxWidth:  Math.min(MAX_W, window.innerWidth - EDGE * 2),
          }}
          className="pointer-events-none z-[1000] w-max rounded-lg bg-slate-800 px-2.5 py-1.5 text-left text-[11px] font-medium leading-snug normal-case tracking-normal text-white shadow-lg whitespace-normal"
        >
          {text}
        </span>,
        document.body,
      )}
    </span>
  );
}

/**
 * Small ⓘ next to a field label or decision, for when there is no button to
 * attach the tooltip to (selects, sliders, toggles, section titles).
 *
 *   <label>Work type <InfoTip text="…" /></label>
 */
export function InfoTip({ text, label = 'More information', side = 'top' }) {
  if (!text) return null;
  return (
    <Tip text={text} side={side} className="align-middle ml-1">
      <button
        type="button"
        aria-label={label}
        onClick={(e) => e.preventDefault()}
        className="w-4 h-4 rounded-full bg-sky-100 text-sky-600 text-[10px] font-bold leading-none inline-flex items-center justify-center hover:bg-sky-200 focus:outline-none focus:ring-2 focus:ring-sky-300 normal-case"
      >
        i
      </button>
    </Tip>
  );
}
