// Axis RadioGroup (Slice 14, §3.5). Hand-built on native radio semantics —
// a `fieldset` + `legend` with real `<input type="radio">` elements, so
// arrow-key movement, Tab-as-one-stop and screen-reader announcements come
// from the platform, not from owned ARIA. Used where all options should be
// visible at once (Theme: Dark/Light/System; Density: Comfortable/Compact).
// No Radix package: none is installed and D-34 forbids adding one.
import { useId } from 'react';

export interface RadioOption {
  value: string;
  label: string;
  description?: string;
}

export interface RadioGroupProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<RadioOption>;
}

export function RadioGroup({ label, value, onChange, options }: RadioGroupProps) {
  const groupName = useId();
  return (
    <fieldset className="ui-radiogroup">
      <legend>{label}</legend>
      {options.map((opt) => (
        <label key={opt.value} className="ui-radio-row">
          <input type="radio" name={groupName} value={opt.value} checked={value === opt.value} onChange={() => onChange(opt.value)} />
          <span className="ui-radio-text">
            <span className="ui-radio-label">{opt.label}</span>
            {opt.description ? <span className="ui-radio-desc">{opt.description}</span> : null}
          </span>
        </label>
      ))}
    </fieldset>
  );
}
