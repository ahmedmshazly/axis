// Axis Drawer (Slice 10, `components/ui`). Thin wrapper over Radix Dialog
// (D-26) in a drawer presentation — the ONLY drawer any surface imports.
// The Radix implementation loads behind `React.lazy` (drawers open on user
// action, so the chunk is fetched on first open, not on first paint).
// Mirrors `./Dialog.js`: the wrapper never imports Radix, the Impl file is
// the only Radix importer.
import { Suspense, lazy } from 'react';
import type { ReactNode } from 'react';

const DrawerImpl = lazy(() => import('./DrawerImpl.js').then((m) => ({ default: m.DrawerImpl })));

export interface DrawerProps {
  /** Accessible name of the drawer (rendered as the Radix Title). */
  title: string;
  /** True while another overlay (e.g. a confirmation dialog) sits above
      the drawer: the drawer becomes inert — one overlay at a time (§3.8). */
  inert?: boolean;
  onClose: () => void;
  children: ReactNode;
}

export function Drawer({ title, inert, onClose, children }: DrawerProps) {
  return (
    <div className="drawer-layer">
      <Suspense fallback={null}>
        <DrawerImpl title={title} inert={inert} onClose={onClose}>
          {children}
        </DrawerImpl>
      </Suspense>
    </div>
  );
}
