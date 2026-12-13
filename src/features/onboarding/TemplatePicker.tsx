// Template picker (Phase 5, §14): "Start from a template", used in the
// first-run panel and in the Projects view. The picker is a disclosure —
// one subtle button that reveals the three templates — so it never
// competes with the view's single primary action (§4.3).
//
// Budget: the picker body (`TemplateList.tsx`) AND the template
// definitions (`src/templates.mjs`) load ONLY when the picker opens
// (dynamic import / React.lazy). They never enter the board's first-paint
// bundle (D-32/D-35) — the entry chunk carries only this button.
// `onApplied` lets the caller navigate (Projects view); the panel passes
// none and stays on the board.
import { lazy, Suspense, useId, useState } from 'react';
import type { Project } from '../../schema.js';

const TemplateList = lazy(() => import('./TemplateList.js').then((m) => ({ default: m.TemplateList })));

export function TemplatePicker({ onApplied }: { onApplied?: (project: Project) => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  return (
    <div className="template-picker">
      <button type="button" className="button subtle" aria-expanded={open} aria-controls={open?panelId:undefined} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide templates' : 'Start from a template'}
      </button>
      {open ? (
        <div id={panelId}><Suspense fallback={<p className="muted" role="status">Loading templates…</p>}>
          <TemplateList onApplied={onApplied} onClose={() => setOpen(false)} />
        </Suspense></div>
      ) : null}
    </div>
  );
}
