// Radix DropdownMenu implementation (Slice 8, D-26). Lives behind the lazy
// boundary in `./DropdownMenu.js` — this file is the ONLY place that imports
// `@radix-ui/react-dropdown-menu`. No surface imports Radix directly.
//
// Positioning is Radix's (side bottom, align end, 4px offset) — the old
// hand-rolled `.menu-pop` absolute positioning is retired with it; the
// visual styles (background, border, radius, shadow, padding) are kept
// and the positioning rules are neutralised in `ui.css`.
import * as RadixMenu from '@radix-ui/react-dropdown-menu';
import { Icon } from '../icons.js';

export interface MenuItemDef {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  action: () => void;
}

export interface DropdownMenuImplProps {
  triggerLabel: string;
  items: MenuItemDef[];
}

export function DropdownMenuImpl({ triggerLabel, items }: DropdownMenuImplProps) {
  return (
    <RadixMenu.Root>
      <RadixMenu.Trigger asChild>
        {/* Slice 19 (G-07): icon-only trigger — title mirrors the label so
            hover shows a tooltip with the same text. */}
        <button type="button" className="icon-button" aria-label={triggerLabel} title={triggerLabel}>
          <Icon name="more" />
        </button>
      </RadixMenu.Trigger>
      <RadixMenu.Portal>
        <RadixMenu.Content className="menu-pop" side="bottom" align="end" sideOffset={4}>
          {items.map((item) => (
            <RadixMenu.Item
              key={item.label}
              disabled={item.disabled}
              className={`menu-item${item.danger ? ' danger' : ''}`}
              onSelect={() => { if (!item.disabled) item.action(); }}
            >
              {item.label}
            </RadixMenu.Item>
          ))}
        </RadixMenu.Content>
      </RadixMenu.Portal>
    </RadixMenu.Root>
  );
}
