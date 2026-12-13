// Axis Dialog (Slice 8, `components/ui`). Thin wrapper over Radix Dialog
// (D-26) — the ONLY dialog any surface imports. The Radix implementation
// loads behind `React.lazy` (dialogs open on user action, so the chunk is
// fetched on first open, not on first paint).
import { Suspense, lazy, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { restoreShellFocus } from '../../shell-navigation.mjs';

const DialogImpl = lazy(() => import('./DialogImpl.js').then((m) => ({ default: m.DialogImpl })));

export interface DialogProps {
  title: string;
  /** True for §3.29 confirmations: role="alertdialog" + focus on Cancel. */
  alert?: boolean;
  describedBy?: string;
  initialFocus?: 'first-field' | 'cancel';
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({ title, alert, describedBy, initialFocus = 'first-field', onClose, children }: DialogProps) {
  // Capture the active element synchronously on mount — before any sibling
  // DrawerImpl useLayoutEffect marks the drawer inert and before lazy
  // DialogImpl resolves — so closing a nested confirmation restores focus.
  const prevFocusRef = useRef<Element | null>(typeof document === 'undefined' ? null : document.activeElement);
  useEffect(() => () => {
    const el = prevFocusRef.current;
    window.setTimeout(() => restoreShellFocus(el), 0);
  }, []);
  return (
    <div className="modal-layer">
      <Suspense fallback={null}>
        <DialogImpl title={title} alert={alert} describedBy={describedBy} initialFocus={initialFocus} onClose={onClose}>
          {children}
        </DialogImpl>
      </Suspense>
    </div>
  );
}
