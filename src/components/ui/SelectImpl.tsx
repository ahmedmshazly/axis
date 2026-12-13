// Radix Select implementation (Slice 8, D-26). Lives behind the lazy
// boundary in `./Select.js` — this file is the ONLY place that imports
// `@radix-ui/react-select`. No surface imports Radix directly.
import type { ReactNode } from 'react';
import * as RadixSelect from '@radix-ui/react-select';
import { Icon } from '../icons.js';

export interface SelectImplProps {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
  renderOption?: (value: string, label: string) => ReactNode;
  ariaLabel?: string;
  // Slice 17 (F-13/G-04): forwarded to the trigger from `Select` —
  // the Field error contract (`aria-invalid` + `aria-describedby`).
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  disabledValues?: readonly string[];
  placeholder?: string;
}

export function SelectImpl({ value, onChange, options, renderOption, ariaLabel, describedBy, invalid, disabled, disabledValues, placeholder }: SelectImplProps) {
  return (
    <RadixSelect.Root value={value} onValueChange={onChange} disabled={disabled}>
      <RadixSelect.Trigger className="ui-select-trigger" aria-label={ariaLabel} aria-describedby={describedBy} aria-invalid={invalid}>
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon className="ui-select-chevron">
          <Icon name="down" size={13} />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content className="ui-select-content" position="popper" sideOffset={4}>
          <RadixSelect.Viewport className="ui-select-viewport">
            {options.map(([v, l]) => (
              <RadixSelect.Item key={v} value={v} disabled={disabledValues?.includes(v)} className="ui-select-item">
                <RadixSelect.ItemText>{renderOption ? renderOption(v, l) : l}</RadixSelect.ItemText>
                <RadixSelect.ItemIndicator className="ui-select-check">
                  <Icon name="check" size={13} />
                </RadixSelect.ItemIndicator>
              </RadixSelect.Item>
            ))}
          </RadixSelect.Viewport>
        </RadixSelect.Content>
      </RadixSelect.Portal>
    </RadixSelect.Root>
  );
}
