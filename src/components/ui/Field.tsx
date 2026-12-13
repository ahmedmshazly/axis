// Field label wrapper (Slice 8, `components/ui`). Renders the label text
// and clones its child with the label as `aria-label` — the behaviour the
// old helpers had, and the reason the accessible names are the field
// labels. Callers disambiguate the labels themselves ("Task status" vs
// "Project status", G-18); Field never invents a name.
//
// Slice 17 (F-13/G-04, DESIGN_SYSTEM.md §3.2): the error contract.
// `error` renders an inline error under the control (`role="alert"`, the
// `.error-text` danger rule) and wires the child with `aria-invalid` +
// `aria-describedby` pointing at it; `hint` renders helper text the same
// way (no error styling, no alert). The child's value is never touched —
// a failed submit keeps the user's input in the field.
import type { ReactElement } from 'react';
import { cloneElement, useId } from 'react';
import { describedBy as mergeDescriptions } from './control-utils.mjs';

export function Field({ label, children, error, hint }: { label: string; children: ReactElement; error?: string | null; hint?: string | null }) {
  // React's useId returns ids like ":r1l:" — the colons are legal in HTML
  // but break `#id` CSS selectors, so strip them; the id only ever
  // travels via aria-describedby, never a stylesheet.
  const describedId = `field-${useId().replace(/:/g, '')}`;
  const message = error ?? hint ?? null;
  const props = children.props as Record<string, unknown>;
  const describedBy = mergeDescriptions(props['aria-describedby'], message ? describedId : undefined);
  return (
    <label className="field">
      <span>{label}</span>
      {cloneElement(
        children,
        {
          'aria-label': label,
          // Always present (true/false), like the drawer's title field —
          // omitting it reads the same to AT, but an explicit "false"
          // preserves any explicit child invalid state.
          'aria-invalid': error ? true : (props['aria-invalid'] ?? false),
          ...(describedBy ? { 'aria-describedby': describedBy } : {}),
        } as Record<string, unknown>,
      )}
      {error ? (
        <span id={describedId} role="alert" className="error-text">
          {error}
        </span>
      ) : hint ? (
        <span id={describedId} className="field-help">
          {hint}
        </span>
      ) : null}
    </label>
  );
}
