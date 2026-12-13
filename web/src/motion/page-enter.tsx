// OD-61: route changes are immediate. Keep the compatibility wrapper static.
import type { ReactNode } from 'react';
export type PageEnterProps = { children?: ReactNode; className?: string };
export function PageEnter({ children, className }: PageEnterProps) {
  return <div className={className ? `m-page ${className}` : 'm-page'} data-motion-piece="page">{children}</div>;
}
