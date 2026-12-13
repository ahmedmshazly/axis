// Template list (Phase 5, §14): the picker body, split out of the
// first-paint bundle — it loads only when the picker opens (D-32/D-35).
// The button itself stays in `TemplatePicker.tsx` (entry chunk); this
// module carries the template loading + apply logic. Applying a template
// goes through the normal `commit` path — validated, with an Undo toast
// — never a raw write. `onApplied` lets the caller navigate (Projects
// view); `onClose` collapses the picker after a successful apply.
import { useEffect, useRef, useState } from 'react';
import type { Project, Task } from '../../schema.js';
import { useAxis } from '../../state/axis.js';

interface TemplateMeta {
  id: string;
  name: string;
  description: string;
  taskCount: number;
  build: () => { project: Project; tasks: Task[] };
}

export function TemplateList({ onApplied, onClose }: { onApplied?: (project: Project) => void; onClose: () => void }) {
  const { commit } = useAxis();
  const [templates, setTemplates] = useState<TemplateMeta[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [attempt, setAttempt] = useState(0);
  const applying = useRef(false);
  useEffect(() => {
    setLoading(true); setError(null);
    let cancelled = false;
    (async () => {
      try {
        const mod = await import('../../templates.mjs');
        if (!cancelled) setTemplates(mod.TEMPLATES as TemplateMeta[]);
      } catch {
        if (!cancelled) setError('Templates could not be loaded. Try again.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const apply = (t: TemplateMeta) => {
    if (applying.current) return;
    applying.current = true;
    setError(null);
    try {
      const { project, tasks } = t.build();
      if (commit((w) => ({ ...w, projects: [...w.projects, project], tasks: [...w.tasks, ...tasks] }), `${t.name} added`, true)) {
        onClose();
        onApplied?.(project);
        return;
      }
      setError('The template was not added. Check the workspace message and try again.');
    } catch { setError('Could not add the template. Try again.'); }
    applying.current = false;
  };

  return (
    <div className="template-list" role="group" aria-label="Templates">
      {loading ? <p className="muted" role="status">Loading templates…</p> : null}
      {error ? (
        <p className="error-text" role="alert">
          {error}
        </p>
      ) : null}
      {error && !templates ? <button className="button" type="button" onClick={()=>setAttempt(a=>a+1)}>Retry loading</button>:null}
      {templates ? <p className="template-intro">Each template adds a new project and editable example tasks. Nothing is overwritten.</p>:null}
      {(templates ?? []).map((t) => (
        <button key={t.id} type="button" className="template-option" onClick={() => apply(t)}>
          <strong>{t.name}</strong>
          <span>{t.description}</span>
          <span className="template-meta">1 project · {t.taskCount} tasks <span aria-hidden="true">→</span></span>
        </button>
      ))}
    </div>
  );
}
