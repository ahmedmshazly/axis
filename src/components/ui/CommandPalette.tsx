// Hand-built command palette (Slice 8, D-26 — Radix ships none). Search
// input + grouped results (Actions / Tasks / Projects) in the Axis Dialog
// shell; the palette itself is only the body — `Modals.tsx` (search) and
// the `/ui` harness provide the Dialog.
//
// Contract (DESIGN_SYSTEM.md §3.12, spike §3/§5):
// - `Ctrl/Cmd+K` opens (owned by the global key handler in `state/axis.tsx`);
//   Arrow Up/Down + Enter, Esc closes, focus returns to the trigger.
// - Results have `role="option"` + `aria-selected`; the result count is
//   `aria-live="polite"` on settle (150 ms debounce after the query stops
//   changing — not announced on every keystroke).
// - No spinner for fast local filtering.
// - The palette takes typed props only — no app state, router, or domain
//   imports (D-22 shareability).
import { useEffect, useMemo, useRef, useState } from 'react';

export interface PaletteAction {
  id: string;
  label: string;
  run: () => void;
}

export interface PaletteTask {
  id: string;
  title: string;
  /** Extra searchable text (description, project, links, checklist) — the
   * same field list as `matchTask` in the domain. Matched, never shown. */
  haystack?: string;
}

export interface PaletteProject {
  id: string;
  name: string;
}

export interface CommandPaletteProps {
  actions: PaletteAction[];
  tasks: PaletteTask[];
  projects: PaletteProject[];
  onSelectTask: (id: string) => void;
  onSelectProject: (id: string) => void;
  onClose: () => void;
}

interface FlatItem {
  key: string;
  group: string;
  label: string;
  run: () => void;
}

export function CommandPalette({ actions, tasks, projects, onSelectTask, onSelectProject, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [settled, setSettled] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [announced, setAnnounced] = useState('');
  const listboxId = useRef(`palette-list-${Math.random().toString(36).slice(2, 8)}`).current;

  // Debounce ≤150 ms: filtering and the count announcement settle after
  // the query stops changing.
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(query), 150);
    return () => window.clearTimeout(t);
  }, [query]);

  const groups = useMemo(() => {
    const q = settled.trim().toLowerCase();
    const match = (s: string) => !q || s.toLowerCase().includes(q);
    const a = actions.filter((x) => match(x.label));
    const t = tasks.filter((x) => match(`${x.title} ${x.haystack ?? ''}`)).slice(0, 12);
    const p = projects.filter((x) => match(x.name)).slice(0, 5);
    return [
      { heading: 'Actions', items: a.map((x) => ({ key: `action:${x.id}`, group: 'Actions', label: x.label, run: x.run }) as FlatItem) },
      { heading: 'Tasks', items: t.map((x) => ({ key: `task:${x.id}`, group: 'Tasks', label: x.title, run: () => onSelectTask(x.id) }) as FlatItem) },
      { heading: 'Projects', items: p.map((x) => ({ key: `project:${x.id}`, group: 'Projects', label: x.name, run: () => onSelectProject(x.id) }) as FlatItem) },
    ].filter((g) => g.items.length > 0);
  }, [actions, tasks, projects, settled, onSelectTask, onSelectProject]);

  const flat = useMemo(() => groups.flatMap((g) => g.items), [groups]);

  useEffect(() => {
    setAnnounced(flat.length === 1 ? '1 result' : `${flat.length} results`);
    setActiveKey((a) => (a && flat.some((x) => x.key === a) ? a : (flat[0]?.key ?? null)));
  }, [flat]);

  const moveActive = (delta: number) => {
    if (!flat.length) return;
    const i = flat.findIndex((x) => x.key === activeKey);
    const next = i < 0 ? (delta > 0 ? 0 : flat.length - 1) : Math.min(flat.length - 1, Math.max(0, i + delta));
    setActiveKey(flat[next].key);
  };

  const runActive = () => {
    const item = flat.find((x) => x.key === activeKey) ?? flat[0];
    if (item) item.run();
  };

  return (
    <div className="ui-palette">
      <input
        type="text"
        role="combobox"
        value={query}
        placeholder="Find a task or project, or run an action…"
        autoComplete="off"
        aria-label="Search workspace"
        aria-expanded="true"
        aria-controls={listboxId}
        aria-activedescendant={activeKey ? `${listboxId}-option-${activeKey}` : undefined}
        aria-autocomplete="list"
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            moveActive(1);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            moveActive(-1);
          } else if (e.key === 'Enter') {
            e.preventDefault();
            runActive();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
          }
        }}
      />
      <div className="ui-palette-results" role="listbox" id={listboxId} aria-label="Results">
        {groups.map((g) => (
          <div key={g.heading} role="group" aria-label={g.heading}>
            <p className="eyebrow">{g.heading}</p>
            {g.items.map((item) => (
              <div
                key={item.key}
                id={`${listboxId}-option-${item.key}`}
                role="option"
                tabIndex={-1}
                aria-selected={item.key === activeKey}
                className={`search-result${item.key === activeKey ? ' active' : ''}`}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => item.run()}
              >
                {item.label}
              </div>
            ))}
          </div>
        ))}
        {!flat.length ? <p className="muted">No matches.</p> : null}
      </div>
      <div aria-live="polite" className="ui-visually-hidden">
        {announced}
      </div>
    </div>
  );
}
