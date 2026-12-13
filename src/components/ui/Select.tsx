// Axis Select (Slice 8, `components/ui`). Thin wrapper over Radix Select
// (D-26) — the ONLY select any surface imports; the native `<select>` is
// retired. This is the public component; the Radix implementation loads
// behind `React.lazy` so the Radix chunk is not in the entry bundle
// (budget: entry JS must stay ≤110 KB gzip — see the slice log).
//
// While the chunk loads, the fallback is a non-interactive lookalike with
// the same dimensions and the current value's label, so the layout does
// not shift and no duplicate accessible name appears (it is aria-hidden).
import { Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { Icon } from '../icons.js';

const SelectImpl = lazy(() => import('./SelectImpl.js').then((m) => ({ default: m.SelectImpl })));

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
  renderOption?: (value: string, label: string) => ReactNode;
  /** Accessible name (set by `Field` via cloneElement, or directly). */
  'aria-label'?: string;
  ariaLabel?: string;
  // Slice 17 (F-13/G-04): `Field` wires the error contract through
  // these — the trigger carries `aria-invalid` + `aria-describedby`
  // pointing at the field's error/helper text.
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
  disabled?: boolean;
  disabledValues?: readonly string[];
  placeholder?: string;
}

export function Select({ value, onChange, options, renderOption, disabled, disabledValues, placeholder, ...rest }: SelectProps) {
  const label = rest['aria-label'] ?? rest.ariaLabel;
  const selected = options.find(([v]) => v === value)?.[1] ?? placeholder ?? '';
  return (
    <Suspense
      fallback={
        <span className="ui-select-fallback" aria-hidden="true">
          <span className="ui-select-fallback-label">{renderOption ? renderOption(value, selected) : selected}</span>
          <Icon name="down" size={13} />
        </span>
      }
    >
      <SelectImpl
        value={value}
        onChange={onChange}
        options={options}
        renderOption={renderOption}
        ariaLabel={label}
        describedBy={rest['aria-describedby']}
        invalid={rest['aria-invalid']}
        disabled={disabled}
        disabledValues={disabledValues}
        placeholder={placeholder}
      />
    </Suspense>
  );
}
