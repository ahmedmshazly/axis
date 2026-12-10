// Count: a number that changes, and the only place in the language where a
// number is allowed to move.
//
// Two rules it keeps:
//   R3  it never animates layout. The span carries tabular figures, so the
//       digits that pass through it occupy the same width and nothing beside
//       it shifts.
//   the count arrives at the exact final value, and a screen reader hears
//   that value once, at the end, not every intermediate number.
//
// Under reduced motion the number is simply the new value.

import { useEffect, useRef, useState } from 'react';
import { motionAllowed, readDuration } from './use-motion.js';

export type CountProps = {
  value: number;
  className?: string;
  /** Overrides --m-count. */
  duration?: number;
  /** Render the number for display (currency, percent, grouping). */
  format?: (value: number) => string;
  /** Announce the final value politely. Off if an ancestor is already a live
   * region covering this number, so it is not announced twice. */
  announce?: boolean;
};

export function Count({ value, className, duration, format, announce = true }: CountProps) {
  const [shown, setShown] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    const from = previous.current;
    previous.current = value;
    if (from === value) {
      setShown(value);
      return;
    }
    if (!motionAllowed()) {
      setShown(value);
      return;
    }

    const span = duration ?? readDuration('--m-count', 450);
    const start = performance.now();
    let frame = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / span);
      // The settle curve, sampled: fast out of the old value, soft into the
      // new one, and monotone so the number never appears to change its mind.
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (t < 1) frame = requestAnimationFrame(step);
      else setShown(value);
    };

    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, duration]);

  const text = format ? format(shown) : String(shown);

  return (
    <>
      <span className={className ? `m-count ${className}` : 'm-count'} aria-hidden={announce ? 'true' : undefined}>
        {text}
      </span>
      {announce ? (
        <span className="m-sr-only" aria-live="polite" aria-atomic="true">
          {format ? format(value) : String(value)}
        </span>
      ) : null}
    </>
  );
}
