// PageEnter: how a page change feels.
//
// One rule decides this component: a page change has no exit animation. The
// new page is simply there, 8px low, and settles over 200ms. Leaving would
// delay the person for no information (docs/MOTION.md §7).
//
// Render it once, inside the layout, around the routed content, and do NOT
// key it on the pathname: it has to stay mounted to notice the change itself.

import { useRef } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { motionAllowed, rise, useIsomorphicLayoutEffect } from './use-motion.js';

export type PageEnterProps = {
  children?: ReactNode;
  className?: string;
};

export function PageEnter({ children, className }: PageEnterProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  // Seeded with the entry that mounted the app, so the first page never
  // animates (R1) and a StrictMode double-effect cannot replay it.
  const settledFor = useRef<string>(location.key);

  useIsomorphicLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (settledFor.current === location.key) return;
    settledFor.current = location.key;
    if (!motionAllowed()) return;
    rise(element);
  }, [location.key]);

  return (
    <div ref={ref} className={className ? `m-page ${className}` : 'm-page'} data-motion-piece="page">
      {children}
    </div>
  );
}
