// Axis Switch (Slice 14, D-34). Hand-built on native semantics —
// `<button role="switch" aria-checked>` — no new Radix package. The
// §3.6 anatomy: 40×24 px track, 20 px thumb; on = accent track, thumb
// right; off = `border-strong` track, `surface2` fill, thumb left. A
// switch MUST have a visible label (§3.6), so the label is rendered here
// next to the control, never left to the caller.
import { useId } from 'react';
import type { ReactNode } from 'react';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: ReactNode;
  disabled?: boolean;
}

export function Switch({ checked, onChange, label, description, disabled }: SwitchProps) {
  const descriptionId = useId();
  return (
    <span className="ui-switch-row">
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        aria-describedby={description ? descriptionId : undefined}
        className="ui-switch"
        data-on={checked ? 'true' : 'false'}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span className="ui-switch-track" aria-hidden="true"><span className="ui-switch-thumb" /></span>
      </button>
      <span className="ui-switch-text">
        <span className="ui-switch-label">{label}</span>
        {description ? <span id={descriptionId} className="ui-switch-desc">{description}</span> : null}
      </span>
    </span>
  );
}
