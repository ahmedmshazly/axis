// The two switches, the token readers, and the one entrance helper every
// primitive in this folder goes through. docs/MOTION.md sections 3, 4, 8.
//
// Nothing here reads a hard-coded duration or distance: the numbers live in
// motion.css as custom properties and are read back at the moment of use, so
// there is exactly one place to change the language.

import { useEffect, useLayoutEffect, useState } from 'react';

/** The OS preference. */
export const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
/** The app's own switch, set on <html> by the settings screen. */
export const MOTION_ATTR = 'data-motion';
/** The value of MOTION_ATTR that means "no motion". */
export const MOTION_REDUCED = 'reduced';

const FALLBACK_SETTLE = 'cubic-bezier(.2, .75, .2, 1)';

/**
 * R7: reduced motion is a state, not a shorter animation. Both switches are
 * read on every event, so flipping either one takes effect immediately.
 */
export function motionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia(REDUCED_QUERY).matches) return false;
  return document.documentElement.getAttribute(MOTION_ATTR) !== MOTION_REDUCED;
}

// Only animations owned by this module are cancelled. A single observer is
// active while any owned animation runs; CSS transitions have their own rules.
const activeMotion = new Set<Animation>();
let stopWatching: (() => void) | undefined;

export function cancelOwnedMotion(element: Element) {
  for (const animation of activeMotion) {
    if ((animation.effect as KeyframeEffect | null)?.target === element) animation.cancel();
  }
}

export function ownMotion(animation: Animation, cleanup?: () => void): Animation {
  activeMotion.add(animation);
  const done = () => {
    if (!activeMotion.delete(animation)) return;
    cleanup?.();
    if (!activeMotion.size) { stopWatching?.(); stopWatching = undefined; }
  };
  animation.addEventListener('finish', done, { once: true });
  animation.addEventListener('cancel', done, { once: true });
  if (!stopWatching) {
    const check = () => {
      if (!motionAllowed()) for (const running of activeMotion) running.cancel();
    };
    const mq = window.matchMedia?.(REDUCED_QUERY);
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(check) : null;
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: [MOTION_ATTR] });
    mq?.addEventListener('change', check);
    stopWatching = () => { observer?.disconnect(); mq?.removeEventListener('change', check); };
  }
  if (!motionAllowed()) animation.cancel();
  return animation;
}

/** Layout effect that does not warn when a page is rendered without a DOM. */
export const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** motionAllowed(), as a value that re-renders when either switch changes. */
export function useMotionAllowed(): boolean {
  const [allowed, setAllowed] = useState<boolean>(() => motionAllowed());

  useEffect(() => {
    const read = () => setAllowed(motionAllowed());
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia(REDUCED_QUERY) : null;
    if (mq) mq.addEventListener('change', read);
    const observer =
      typeof MutationObserver === 'function'
        ? new MutationObserver(read)
        : null;
    observer?.observe(document.documentElement, { attributes: true, attributeFilter: [MOTION_ATTR] });
    read();
    return () => {
      if (mq) mq.removeEventListener('change', read);
      observer?.disconnect();
    };
  }, []);

  return allowed;
}

/** A px custom property, in pixels. */
export function readDistance(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const value = Number.parseFloat(raw);
  return Number.isFinite(value) ? value : fallback;
}

/** A time custom property, in milliseconds. */
export function readDuration(name: string, fallback: number): number {
  if (typeof window === 'undefined') return fallback;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value)) return fallback;
  return raw.endsWith('ms') || raw === '' ? value : value * 1000;
}

/** The settle curve, from the token. */
export function readEasing(name = '--m-settle', fallback = FALLBACK_SETTLE): string {
  if (typeof window === 'undefined') return fallback;
  const raw = window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw === '' ? fallback : raw;
}

export type RiseOptions = {
  /** Milliseconds to wait before moving. Used by the stagger. */
  delay?: number;
  /** Overrides --m-arrive. The page change and the toast use the default. */
  duration?: number;
};

/**
 * The arrival: 8px up into place, no opacity, ever (R1, R2, R3).
 * Returns null when motion is off or the browser has no WAAPI, and the caller
 * has nothing to clean up: the element is already at rest in CSS.
 */
export function rise(element: Element, options: RiseOptions = {}): Animation | null {
  cancelOwnedMotion(element);
  if (!motionAllowed()) return null;
  if (typeof (element as HTMLElement).animate !== 'function') return null;

  const distance = readDistance('--m-rise', 8);
  const duration = options.duration ?? readDuration('--m-arrive', 200);
  // fill: 'backwards' holds the displaced state through the delay, so a
  // staggered item does not sit at rest and then jump down to start.
  return ownMotion(element.animate(
    [{ transform: `translateY(${distance}px)` }, { transform: 'translateY(0px)' }],
    {
      duration,
      delay: options.delay ?? 0,
      easing: readEasing(),
      fill: 'backwards',
    },
  ));
}

/** True when the element is on screen now, or close enough that animating it
 * would move content the reader is already looking at (R1, R9). */
export function isOnScreen(element: Element, margin = 0.9): boolean {
  if (typeof window === 'undefined') return true;
  const rect = element.getBoundingClientRect();
  return rect.top < window.innerHeight * margin;
}

export type FrameLog = {
  frames: number;
  worst: number;
  median: number;
  /** Frames that took longer than a 60fps budget. */
  over: number[];
  /** Wall time the log covered. */
  span: number;
};

/**
 * Records frame times while `run` executes. The bench uses this instead of
 * claiming 60fps: worst and median are measured, not asserted.
 */
export function frameLog(run: () => void, ms = 500): Promise<FrameLog> {
  return new Promise((resolve) => {
    const times: number[] = [];
    let last = 0;
    let start = 0;

    const tick = (now: number) => {
      if (start === 0) {
        start = now;
        last = now;
        run();
      } else {
        times.push(now - last);
        last = now;
      }
      if (now - start < ms) {
        requestAnimationFrame(tick);
        return;
      }
      const sorted = [...times].sort((a, b) => a - b);
      resolve({
        frames: times.length,
        worst: sorted.length ? sorted[sorted.length - 1] : 0,
        median: sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0,
        over: times.filter((t) => t > 17),
        span: now - start,
      });
    };

    requestAnimationFrame(tick);
  });
}
