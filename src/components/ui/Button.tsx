// Axis button (Slice 8, `components/ui`). Plain Axis component — no Radix
// primitive exists for a button, and none is needed. This is the ONLY
// button any surface imports.
//
// Contract (Slice 7, preserved exactly): `className || 'button'` — a falsy
// className (including '') becomes 'button'. The view-switch and
// project-tabs buttons rely on the unselected one still carrying `.button`
// (min-height 35px); without it the board toolbar loses 7px.
//
// Slice 19 (G-07): an icon-only button (no children) with an aria-label
// and no explicit title gets `title` = the aria-label, so hover shows a
// tooltip with the same text. Buttons with visible text keep no tooltip.
import type { ReactNode } from 'react';
import { Icon } from '../icons.js';

export interface ButtonProps {
  onClick?: () => void;
  className?: string;
  icon?: string;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
  children?: ReactNode;
}

export function Button({ onClick, className, icon, title, ariaLabel, disabled, type = 'button', children }: ButtonProps) {
  return (
    <button type={type} className={className || 'button'} onClick={onClick} title={title ?? (children ? undefined : ariaLabel)} aria-label={ariaLabel} disabled={disabled}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}
