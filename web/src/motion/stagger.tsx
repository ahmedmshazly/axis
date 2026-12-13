// OD-61: static list wrapper; explicit user-triggered stagger remains available.
import { createElement } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { motionAllowed, rise } from './use-motion.js';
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

export function Stagger({ as = 'div', children, className, step: _step = 60, max: _max = 6, ...rest }: StaggerProps) {
  const props: Record<string, unknown> = {
    ...rest,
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
