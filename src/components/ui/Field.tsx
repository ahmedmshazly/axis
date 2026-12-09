// Field label wrapper (Slice 8, `components/ui`). Renders the label text
// and clones its child with the label as `aria-label` — the behaviour the
// old helpers had, and the reason the accessible names are the field
// labels. Callers disambiguate the labels themselves ("Task status" vs
// "Project status", G-18); Field never invents a name.
import type { ReactElement } from 'react';
import { cloneElement } from 'react';

export function Field({ label, children }: { label: string; children: ReactElement }) {
  return (
    <label className="field">
      <span>{label}</span>
      {cloneElement(children, { 'aria-label': label } as Record<string, string>)}
    </label>
  );
}
