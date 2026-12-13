// OD-61: a static semantic wrapper. No scroll-driven entrance.
import { createElement } from 'react';
import type { CSSProperties, ReactNode } from 'react';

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

export function Reveal({ as = 'div', children, className, delay: _delay = 0, ...rest }: RevealProps) {
  const props: Record<string, unknown> = {
    ...rest,
    className: className ? `m-reveal ${className}` : 'm-reveal',
    'data-motion-piece': 'reveal',
  };

  return createElement(as, props, children);
}
