// Reveal: a section that arrives once, when it comes into view.
//
// The rules it enforces (docs/MOTION.md §2):
//   R1  nothing animates on first paint: an element already on screen when it
//       mounts never moves, so the first screen is at rest.
//   R2  text never animates through partial opacity, so this is transform only.
//   R4  one entrance per element: the observer disconnects on the first
//       intersection and marks the element.
//   R7  with reduced motion on, no observer is even created.
//   R9  it never re-animates when it scrolls back out and in.
//
// Without JavaScript the element is plain, visible and at rest: the displaced
// state lives only in the animation, never in CSS.

import { createElement, useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { isOnScreen, motionAllowed, rise } from './use-motion.js';

export type RevealTag = 'div' | 'section' | 'article' | 'aside' | 'header' | 'footer' | 'figure' | 'ol' | 'ul' | 'li';

export type RevealProps = {
  /** The element to render. Defaults to a div. */
  as?: RevealTag;
  children?: ReactNode;
  className?: string;
  id?: string;
  /** Milliseconds of delay. The stagger uses this; a single reveal leaves it 0. */
  delay?: number;
  style?: CSSProperties;
  'aria-labelledby'?: string;
  'aria-label'?: string;
};

export function Reveal({ as = 'div', children, className, delay = 0, ...rest }: RevealProps) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (!motionAllowed()) return;
    if (element.dataset.shown === 'true') return;
    // R1: already on screen at mount, so it is simply there.
    if (isOnScreen(element)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.disconnect();
          element.dataset.shown = 'true';
          rise(element, { delay });
        }
      },
      { threshold: 0, rootMargin: '0px 0px -10% 0px' },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [delay]);

  const props: Record<string, unknown> = {
    ...rest,
    ref,
    className: className ? `m-reveal ${className}` : 'm-reveal',
    'data-motion-piece': 'reveal',
  };

  return createElement(as, props, children);
}
