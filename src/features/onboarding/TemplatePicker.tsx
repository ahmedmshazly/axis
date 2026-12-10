// Template picker (Phase 5, §14): "Start from a template", used in the
// first-run panel and in the Projects view. The picker is a disclosure —
// one subtle button that reveals the three templates — so it never
// competes with the view's single primary action (§4.3).
//
// Budget: the template definitions (`src/templates.mjs`) load ONLY when
// the picker opens (dynamic import). They never enter the board's
// first-paint bundle (D-32/D-35). Applying a template goes through the
// normal `commit` path — validated, with an Undo toast — never a raw
// write. `onApplied` lets the caller navigate (Projects view); the panel
// passes none and stays on the board.
import { useState } from 'react';
import type { Project, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';

interface TemplateMeta {
  id: string;
  name: string;
  description: string;
  build: () => { project: Project; tasks: Task[] };
}

export function TemplatePicker({ onApplied }: { onApplied?: (project: Project) => void }) {
  const { commit } = useAxis();
  const [open, setOpen] = useState(false);
  const [templates, setTemplates] = useState<TemplateMeta[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggle = async () => {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (templates) return;
    setLoading(true);
    setError(null);
    try {
      const mod = await import('../../templates.mjs');
      setTemplates(mod.TEMPLATES as TemplateMeta[]);
    } catch {
      setError('Templates could not be loaded. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const apply = (t: TemplateMeta) => {
    const { project, tasks } = t.build();
    if (commit((w) => ({ ...w, projects: [...w.projects, project], tasks: [...w.tasks, ...tasks] }), `${t.name} added`, true)) {
      setOpen(false);
      onApplied?.(project);
    }
  };

  return (
    <div className="template-picker">
      <button type="button" className="button subtle" aria-expanded={open} onClick={toggle}>
        {open ? 'Hide templates' : 'Start from a template'}
      </button>
      {open ? (
        <div className="template-list" role="group" aria-label="Templates">
          {loading ? <p className="muted">Loading templates…</p> : null}
          {error ? (
            <p className="error-text" role="alert">
              {error}
            </p>
          ) : null}
          {(templates ?? []).map((t) => (
            <button key={t.id} type="button" className="template-option" onClick={() => apply(t)}>
              <strong>{t.name}</strong>
              <span>{t.description}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
