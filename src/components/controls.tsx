// Shared form primitives (Slice 7). These render the exact DOM the old
// `btn`/`field`/`input`/`select`/`area` helpers in `src/app.mjs` produced
// (same class names, same `aria-label` behaviour — `Field` clones its child
// with the label as `aria-label`, which is also why the drawer and the
// project context both expose a select named "Status"; that duplicate is
// Slice 8's G-18 fix, not this slice's). They are plain JSX components,
// not wrappers around the retired `h`/`el` helpers.
import type { InputHTMLAttributes, ReactElement, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { cloneElement } from 'react';
import { Icon } from './icons.js';

export interface ButtonProps {
  onClick?: () => void;
  className?: string;
  icon?: string;
  title?: string;
  ariaLabel?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
  children?: ReactNode;
}

export function Button({ onClick, className, icon, title, ariaLabel, disabled, type = 'button', children }: ButtonProps) {
  return (
    // The class's `btn()` helper was `className: opts.className || 'button'`:
    // a falsy className (including '') became 'button'. Keep that contract —
    // the view-switch and project-tabs buttons rely on the unselected one
    // still carrying `.button` (min-height 35px); without it the toolbar
    // loses 7px (Slice 7 visual diff vs Slice 6).
    <button type={type} className={className || 'button'} onClick={onClick} title={title} aria-label={ariaLabel} disabled={disabled}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactElement }) {
  return (
    <label className="field">
      <span>{label}</span>
      {cloneElement(children, { 'aria-label': label } as Record<string, string>)}
    </label>
  );
}

export type TextInputProps = {
  value: string;
  onChange: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>;

export function TextInput({ value, onChange, ...rest }: TextInputProps) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export type TextAreaProps = {
  value: string;
  onChange: (value: string) => void;
} & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'>;

export function TextArea({ value, onChange, ...rest }: TextAreaProps) {
  return <textarea value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

export type SelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<readonly [string, string]>;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>;

export function SelectInput({ value, onChange, options, ...rest }: SelectProps) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} {...rest}>
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
