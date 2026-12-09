// Axis DropdownMenu (Slice 8, `components/ui`). Thin wrapper over Radix
// DropdownMenu (D-26) — the ONLY menu any surface imports. The Radix
// implementation loads behind `React.lazy` so the menu chunk is not in the
// entry bundle; the fallback is a non-interactive ⋯ lookalike in the same
// `.icon-button` box, so cards do not shift while it loads.
import { Suspense, lazy } from 'react';
import { Icon } from '../icons.js';
import type { MenuItemDef } from './DropdownMenuImpl.js';

export type { MenuItemDef } from './DropdownMenuImpl.js';

const DropdownMenuImpl = lazy(() => import('./DropdownMenuImpl.js').then((m) => ({ default: m.DropdownMenuImpl })));

export interface DropdownMenuProps {
  triggerLabel: string;
  items: MenuItemDef[];
}

export function DropdownMenu({ triggerLabel, items }: DropdownMenuProps) {
  return (
    <div className="menu-wrap">
      <Suspense
        fallback={
          <span className="icon-button" aria-hidden="true">
            <Icon name="more" />
          </span>
        }
      >
        <DropdownMenuImpl triggerLabel={triggerLabel} items={items} />
      </Suspense>
    </div>
  );
}
