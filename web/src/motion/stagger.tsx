// Stagger: a list whose items arrive one after another, in reading order.
//
// Same rules as Reveal, plus two of its own:
//   - the delay is capped, so a long list does not turn into a cascade. Six
//     items at 60ms is 360ms of tail; an eighth item waits no longer than the
//     seventh.
//   - it animates its own direct children, nothing else, so a nested list
//     inside an item is not staggered twice.

import { createElement, useEffect, useRef } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { isOnScreen, motionAllowed, rise } from './use-motion.js';
import type { RevealTag } from './reveal.js';

export type StaggerProps = {
  as?: RevealTag;
  children?: ReactNode;
  className?: string;
  /** Milliseconds between items. */
  step?: number;
  /** The most steps that are ever applied. Items past this share the last delay. */
  max?: number;
  style?: CSSProperties;
  id?: string;
  'aria-labelledby'?: string;
  'aria-label'?: string;
};

export function Stagger({ as = 'div', children, className, step = 60, max = 6, ...rest }: StaggerProps) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (!motionAllowed()) return;
    if (element.dataset.shown === 'true') return;
    if (isOnScreen(element)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          observer.disconnect();
          element.dataset.shown = 'true';
          const items = Array.from(element.children).filter(
            (child): child is HTMLElement => child instanceof HTMLElement,
          );
          items.forEach((item, index) => {
            rise(item, { delay: Math.min(index, max) * step });
          });
        }
      },
      { threshold: 0, rootMargin: '0px 0px -10% 0px' },
    );

    observer.observe(element);
    return () => observer.disconnect();
  }, [step, max]);

  const props: Record<string, unknown> = {
    ...rest,
    ref,
    className: className ? `m-stagger ${className}` : 'm-stagger',
    'data-motion-piece': 'stagger',
  };

  return createElement(as, props, children);
}

/** The stagger's behaviour without its observer, for a replay control or a
 * list that is already on screen. Same cap, same order. */
export function staggerChildren(
  container: Element,
  { step = 60, max = 6 }: { step?: number; max?: number } = {},
): Animation[] {
  if (!motionAllowed()) return [];
  const items = Array.from(container.children).filter(
    (child): child is HTMLElement => child instanceof HTMLElement,
  );
  return items
    .map((item, index) => rise(item, { delay: Math.min(index, max) * step }))
    .filter((animation): animation is Animation => animation !== null);
}
