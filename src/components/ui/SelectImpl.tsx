// Radix Select implementation (Slice 8, D-26). Lives behind the lazy
// boundary in `./Select.js` — this file is the ONLY place that imports
// `@radix-ui/react-select`. No surface imports Radix directly.
import * as RadixSelect from '@radix-ui/react-select';
import { Icon } from '../icons.js';

export interface SelectImplProps {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
  ariaLabel?: string;
  disabled?: boolean;
  placeholder?: string;
}

export function SelectImpl({ value, onChange, options, ariaLabel, disabled, placeholder }: SelectImplProps) {
  return (
    <RadixSelect.Root value={value} onValueChange={onChange} disabled={disabled}>
      <RadixSelect.Trigger className="ui-select-trigger" aria-label={ariaLabel}>
        <RadixSelect.Value placeholder={placeholder} />
        <RadixSelect.Icon className="ui-select-chevron">
          <Icon name="down" size={13} />
        </RadixSelect.Icon>
      </RadixSelect.Trigger>
      <RadixSelect.Portal>
        <RadixSelect.Content className="ui-select-content" position="popper" sideOffset={4}>
          <RadixSelect.Viewport className="ui-select-viewport">
            {options.map(([v, l]) => (
              <RadixSelect.Item key={v} value={v} className="ui-select-item">
                <RadixSelect.ItemText>{l}</RadixSelect.ItemText>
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
