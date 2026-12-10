// FLIP: a list that changes order, or a card that moves between two lists,
// without animating a single layout property.
//
// The rule it keeps (docs/MOTION.md R3): the DOM changes in the frame of the
// click, so the person's action has already taken effect. The browser has
// already closed the gap. What the eye sees is the survivors sliding from
// where they were to where they are now, in transforms, for 220ms.
//
// Identity comes from `data-flip-key` on each item, not from the DOM node:
// a card that moves between two lanes is a new element in React, and the key
// is what lets it travel from its old position instead of popping in.
//
//   const { capture } = useFlip(listRef);
//   <div ref={listRef}>
//     {items.map((item) => <li key={item.id} data-flip-key={item.id}>...</li>)}
//   </div>
//
//   const onMove = () => { capture(); setItems(next); };
//
// A key that was not there before arrives with the standard 8px rise; a key
// that is gone leaves nothing behind, because the gap closed instantly.

import { useCallback, useRef } from 'react';
import type { RefObject } from 'react';
import { motionAllowed, readDuration, readEasing, rise, useIsomorphicLayoutEffect } from './use-motion.js';

export type Rect = { top: number; left: number; width: number; height: number };

/** Where every keyed item is now. Call this immediately before the change. */
export function captureRects(root: Element): Map<string, Rect> {
  const rects = new Map<string, Rect>();
  for (const node of Array.from(root.querySelectorAll<HTMLElement>('[data-flip-key]'))) {
    const key = node.dataset.flipKey;
    if (!key) continue;
    const rect = node.getBoundingClientRect();
    rects.set(key, { top: rect.top, left: rect.left, width: rect.width, height: rect.height });
  }
  return rects;
}

export type FlipOptions = {
  /** Overrides --m-move. */
  duration?: number;
  /** Travel longer than this starts to earn extra time, up to --m-move-max,
   * so a card crossing five lanes keeps the speed of a card nudged one lane. */
  near?: number;
  /** Items further than this many pixels apart animate. Below it, they are
   * treated as not having moved, so a sub-pixel layout nudge does not turn
   * into a visible slide. */
  threshold?: number;
  /** Milliseconds between arrivals, for items that are genuinely new. */
  stagger?: number;
};

/**
 * Animate the difference between the captured rects and the DOM as it is now.
 * Call it after the change has been painted into the DOM (in a layout effect).
 */
export function playRects(root: Element, before: Map<string, Rect>, options: FlipOptions = {}): Animation[] {
  if (!motionAllowed()) return [];
  const base = options.duration ?? readDuration('--m-move', 220);
  const far = readDuration('--m-move-max', 320);
  const near = options.near ?? 240;
  const easing = readEasing();
  const threshold = options.threshold ?? 1;
  const animations: Animation[] = [];
  let arrivals = 0;

  for (const node of Array.from(root.querySelectorAll<HTMLElement>('[data-flip-key]'))) {
    const key = node.dataset.flipKey;
    if (!key) continue;
    const now = node.getBoundingClientRect();
    const previous = before.get(key);

    if (!previous) {
      // New to this list: the standard arrival, staggered if several arrive.
      const animation = rise(node, { delay: (options.stagger ?? 0) * arrivals });
      if (animation) {
        arrivals += 1;
        animations.push(animation);
      }
      continue;
    }

    const dx = previous.left - now.left;
    const dy = previous.top - now.top;
    const distance = Math.hypot(dx, dy);
    if (distance < threshold) continue;
    if (typeof node.animate !== 'function') continue;

    // Roughly constant speed: 220ms up to a quarter of a board's width, then
    // about a third of a millisecond per extra pixel, never past 320ms.
    const duration = Math.min(far, base + Math.max(0, distance - near) * 0.35);

    node.classList.add('m-travel');
    const animation = node.animate(
      [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0px, 0px)' }],
      { duration, easing, fill: 'none' },
    );
    animation.addEventListener('finish', () => node.classList.remove('m-travel'));
    animation.addEventListener('cancel', () => node.classList.remove('m-travel'));
    animations.push(animation);
  }

  return animations;
}

/**
 * The React shape of the same thing: capture before the state change, and the
 * survivors animate themselves after the next render. One capture is one
 * render; a second change before the first paints starts again from the
 * current positions, which is what R6 asks for.
 */
export function useFlip(root: RefObject<Element | null>, options: FlipOptions = {}) {
  const before = useRef<Map<string, Rect> | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const capture = useCallback(() => {
    before.current = root.current ? captureRects(root.current) : null;
  }, [root]);

  useIsomorphicLayoutEffect(() => {
    const element = root.current;
    const previous = before.current;
    if (!previous || !element) return;
    before.current = null;
    playRects(element, previous, optionsRef.current);
  });

  return { capture };
}
