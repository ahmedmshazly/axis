// Radix Dialog implementation in drawer presentation (Slice 10, D-26).
// Lives behind the lazy boundary in `./Drawer.js` — this file is the ONLY
// place (besides `DialogImpl.tsx`) that imports `@radix-ui/react-dialog`.
// No surface imports Radix directly.
//
// The drawer is a NON-MODAL Radix Dialog (`modal={false}`) — a deliberate
// choice, recorded because the modal variant was tried first and regressed
// two Phase Zero behaviours:
// - A modal Dialog runs `hideOthers`, which aria-hides the board behind
//   the drawer (breaking the G-18 test, which reads the project page's
//   "Project status" select with the drawer open) AND aria-hides the toast,
//   so a "Moved to …" toast is never announced to a screen reader while
//   the drawer is open.
// - A modal Dialog hardcodes `pointer-events: auto` on its Overlay scrim,
//   which — inside the `.drawer-layer` stacking context (z-index 30) —
//   paints above the body-level Select/Popover portals and intercepts
//   every click on a select option or calendar day inside the drawer.
//   (That same bug broke Selects inside the capture modal; the modal
//   Dialog keeps its fix in `DialogImpl.tsx`.)
// Non-modal reproduces the Phase Zero drawer contract exactly: the board
// stays visible (dimmed) and in the AT tree, toasts stay announced, the
// scrim is a plain button (hit-testable only when no nested popover has
// disabled body pointer events — the pre-Slice-10 behaviour), and the
// focus trap / Esc / focus restore are the proven ones:
// - Trap: the global Tab handler in `state/axis.tsx` (Phase Zero-proven
//   25-Tab behaviour), not Radix's FocusScope (`trapped: false` here).
// - Esc: Radix's DismissableLayer Escape handling + the global handler,
//   both idempotent.
// - Initial focus: owned here (the header close button, as before — the
//   axis.tsx effect runs before the lazy chunk mounts, so this is the
//   focus that actually lands).
// - Focus restore on unmount: captured here (no Radix Trigger is rendered;
//   `state/axis.tsx` closeDetail also restores; both target the same
//   element, so the double restore is harmless).
// - `aria-modal="true"` is passed explicitly to preserve the pre-Slice-10
//   contract (Radix sets no aria-modal itself); the trap is what makes it
//   behave modally for the keyboard.
// - `onPointerDownOutside` / `onFocusOutside` are prevented: a click on
//   the toast's Undo button, or focus moving into a confirmation dialog
//   opened above the drawer, must NOT dismiss the drawer (pre-Slice-10
//   behaviour — only the scrim, Esc, or the close button close it). Without
//   the focus prevention, the modal's auto-focus fires the layer's
//   focus-outside dismiss and the drawer unmounts under the modal.
// - `inert`: while a confirmation dialog opened from the drawer sits above
//   it, the drawer is inert (one overlay at a time, §3.8) — set as a DOM
//   property in an effect so focus can never re-enter the drawer behind
//   the dialog, even though the drawer's trap is still mounted.
import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { Button } from './Button.js';
import { restoreShellFocus } from '../../shell-navigation.mjs';

export interface DrawerImplProps {
  title: string;
  inert?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function DrawerImpl({ title, inert, onClose, children }: DrawerImplProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const prevFocusRef = useRef<Element | null>(null);
  useEffect(() => {
    prevFocusRef.current = document.activeElement;
    return () => {
      // Deferred a tick, as in `DialogImpl.tsx` (see `closeModal` in
      // `state/axis.tsx`): when the drawer closes together with a modal
      // above it, the drawer's inert flag clears in an effect, and a
      // synchronous focus() into it would be a no-op.
      const el = prevFocusRef.current;
      window.setTimeout(() => restoreShellFocus(el), 0);
    };
  }, []);
  useEffect(() => {
    (contentRef.current?.querySelector('.drawer-close') as HTMLElement | null)?.focus?.();
  }, []);
  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.inert = !!inert;
    return () => {
      el.inert = false;
    };
  }, [inert]);
  return (
    <RadixDialog.Root modal={false} open onOpenChange={(open) => (open ? undefined : onClose())}>
      <button className="scrim" tabIndex={-1} onClick={onClose} aria-label="Close task details" />
      <RadixDialog.Content
        ref={contentRef}
        className="drawer"
        aria-modal="true"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onFocusOutside={(e) => e.preventDefault()}
      >
        <div className="drawer-header">
          <RadixDialog.Title asChild>
            <span className="eyebrow">{title}</span>
          </RadixDialog.Title>
          <Button className="icon-button drawer-close" icon="x" ariaLabel="Close task details" onClick={onClose} />
        </div>
        {children}
      </RadixDialog.Content>
    </RadixDialog.Root>
  );
}
