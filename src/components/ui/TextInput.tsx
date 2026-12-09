// Plain typed text inputs (Slice 8, `components/ui`). No Radix primitive
// is needed for a text input / textarea; these are the Axis components
// every surface imports instead of raw `<input>` / `<textarea>`.
import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';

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
