// Axis Popover (Slice 8, `components/ui`). Thin wrapper over Radix Popover
// (D-26) — the ONLY popover any surface imports. It is the popup shell for
// the hand-built DatePicker and ComboBox.
//
// BUDGET NOTE: this file imports `@radix-ui/react-popover` EAGERLY (it
// pulls `@floating-ui` with it). It must only be imported from components
// that are themselves lazy-loaded (DatePicker, ComboBox) — never from an
// eager first-paint component. The entry-bundle budget (≤110 KB gzip)
// depends on that; see the slice log.
import type { ReactElement, ReactNode } from 'react';
import * as RadixPopover from '@radix-ui/react-popover';

export interface PopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Element the popup anchors to (rendered via `asChild`). */
  anchor: ReactElement;
  /**
   * 'trigger' — the anchor toggles the popup on click (DatePicker button).
   * 'anchor' — open is fully controlled by the owner (ComboBox input).
   */
  mode?: 'trigger' | 'anchor';
  children: ReactNode;
  contentClassName?: string;
  collisionPadding?: number;
}

export function Popover({ open, onOpenChange, anchor, mode = 'trigger', children, contentClassName, collisionPadding }: PopoverProps) {
  return (
    <RadixPopover.Root open={open} onOpenChange={onOpenChange}>
      {mode === 'trigger' ? (
        <RadixPopover.Trigger asChild>{anchor}</RadixPopover.Trigger>
      ) : (
        <RadixPopover.Anchor asChild>{anchor}</RadixPopover.Anchor>
      )}
      <RadixPopover.Portal>
        <RadixPopover.Content
          className={contentClassName ?? 'ui-popover-content'}
          side="bottom"
          align="start"
          sideOffset={4}
          collisionPadding={collisionPadding}
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          {children}
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
