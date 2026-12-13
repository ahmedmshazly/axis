// Radix Dialog implementation (Slice 8, D-26). Lives behind the lazy
// boundary in `./Dialog.js` — this file is the ONLY place that imports
// `@radix-ui/react-dialog`. No surface imports Radix directly.
//
// Notes:
// - No Portal: the Content renders inside the `.modal-layer` div the
//   public wrapper provides, so the existing modal CSS (flex centering,
//   `modal-in` animation) applies unchanged.
// - `role="alertdialog"` overrides Radix's default `role="dialog"`
//   (content props spread after the default in the Radix source), so the
//   §3.29 confirmation keeps its alertdialog role.
// - Initial focus is owned here (Radix's open-autofocus is prevented):
//   'cancel' focuses the footer Cancel button (confirmations, §3.29 —
//   never the destructive action); otherwise the first field. This also
//   replaces the Slice 7 30ms focus timeout in `state/axis.tsx`, which
//   focused the header close button (first `button` in DOM order) — a
//   latent quirk this slice removes.
// - The scrim stays the existing `.scrim` button (same DOM as Slice 7);
//   Radix's dismiss-on-outside-pointer also closes, idempotently.
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import * as RadixDialog from '@radix-ui/react-dialog';
import { Button } from './Button.js';

export interface DialogImplProps {
  title: string;
  alert?: boolean;
  describedBy?: string;
  initialFocus?: 'first-field' | 'cancel';
  onClose: () => void;
  children: ReactNode;
}

export function DialogImpl({ title, alert, describedBy, initialFocus = 'first-field', onClose, children }: DialogImplProps) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  // Focus restore on unmount is owned synchronously by the outer `Dialog`
  // wrapper so it captures the trigger before a drawer becomes inert.
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    if (initialFocus === 'cancel') {
      const cancel = el.querySelector<HTMLElement>('.modal-footer .cancel-btn:not(:disabled)');
      (cancel ?? el.querySelector<HTMLElement>('.modal-header button:not(:disabled)') ?? el).focus();
      return;
    }
    const fields = Array.from(el.querySelectorAll<HTMLElement>('input:not([type=hidden]):not(:disabled), textarea:not(:disabled), [role="combobox"]:not(:disabled), select:not(:disabled)'));
    const field = fields.find(f => f.getClientRects().length && !f.closest('[hidden],[inert]') && f.getAttribute('aria-disabled') !== 'true');
    if (field) {
      field.focus();
      return;
    }
    // No field (e.g. a confirmation body of text only): focus the first
    // button in the dialog (the header close) so focus is inside the
    // modal, never left on the trigger behind it.
    (el.querySelector<HTMLElement>('button:not(:disabled)') ?? el).focus();
  }, [initialFocus]);
  return (
    <RadixDialog.Root open onOpenChange={(open) => (open ? undefined : onClose())}>
      <RadixDialog.Overlay asChild>
        {/* Slice 10: the scrim MUST NOT take pointer events — see the same
            comment in `DrawerImpl.tsx`. Radix hardcodes `pointer-events:
            auto` on its Overlay, which paints above the body-level
            Select/Popover portals and intercepts every click on a select
            option inside the modal (the capture modal's Task status select
            was unclickable for this reason). With `none` the scrim is a
            visual dim only; a click on it still closes the dialog via
            Radix's outside-pointerdown dismissal on the Content. */}
        <button className="scrim" tabIndex={-1} style={{ pointerEvents: 'none' }} onClick={onClose} aria-label="Close dialog" />
      </RadixDialog.Overlay>
      <RadixDialog.Content
        ref={contentRef}
        tabIndex={-1}
        className="modal"
        {...(alert ? { role: 'alertdialog' } : {})}
        aria-describedby={describedBy}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="modal-header">
          <RadixDialog.Title asChild>
            <h2>{title}</h2>
          </RadixDialog.Title>
          <Button className="icon-button" icon="x" ariaLabel="Close dialog" onClick={onClose} />
        </div>
        {children}
      </RadixDialog.Content>
    </RadixDialog.Root>
  );
}
