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
// - Empty query shows Actions ("Create task" first) + Recent selections;
//   Tasks/Projects appear only once there is a query.
// - No results: "No results for '…' — press Enter to create a task
//   called '…'" — Enter runs `onCreateTask` when provided.
// - Recent selections are stored locally (localStorage, never the
//   server) and are clearable. Task rows show the project, priority
//   pill and due date (§3.12 Axis variant).
// - The palette takes typed props only — no app state, router, or domain
//   imports (D-22 shareability). Its search folding is a local copy of
//   `foldSearch` in the domain for that reason.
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
  /** Project name, shown under the title. */
  meta?: string;
  /** Priority pill: code is the quadrant (`q1`–`q4`/`none`), label is
   * the human text (e.g. "Q1 · Do now"). */
  priority?: { code: string; label: string };
  /** Due date, already formatted for display (e.g. "12 Dec"). */
  due?: string;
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
  /** Called with the trimmed query when Enter is pressed with no results. */
  onCreateTask?: (title: string) => void;
}

interface FlatItem {
  key: string;
  group: string;
  label: string;
  meta?: string;
  priority?: { code: string; label: string };
  due?: string;
  run: () => void;
}

interface RecentItem {
  kind: 'task' | 'project';
  id: string;
  label: string;
}

const RECENT_KEY = 'axis.palette.recent.v1';
const RECENT_MAX = 5;

function fold(s: string): string {
  return (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
}

function loadRecents(): RecentItem[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is RecentItem =>
          !!x && typeof x === 'object' && (x.kind === 'task' || x.kind === 'project') && typeof x.id === 'string' && typeof x.label === 'string',
      )
      .slice(0, RECENT_MAX);
  } catch {
    return [];
  }
}

export function CommandPalette({ actions, tasks, projects, onSelectTask, onSelectProject, onClose, onCreateTask }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [settled, setSettled] = useState('');
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [announced, setAnnounced] = useState('');
  const [recents, setRecents] = useState<RecentItem[]>(loadRecents);
  const listboxId = useRef(`palette-list-${Math.random().toString(36).slice(2, 8)}`).current;
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Slice 19: focus the input on mount. The palette loads lazily inside a
  // Suspense boundary, so the Radix Dialog's auto-focus can run before the
  // input exists and never re-run — the user's first keystrokes would then
  // go nowhere. Focusing here is deterministic; the input is inside the
  // dialog's focus trap, so this agrees with it.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Debounce ≤150 ms: filtering and the count announcement settle after
  // the query stops changing.
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(query), 150);
    return () => window.clearTimeout(t);
  }, [query]);

  const recordRecent = (item: RecentItem) => {
    setRecents((prev) => {
      const next = [item, ...prev.filter((x) => !(x.kind === item.kind && x.id === item.id))].slice(0, RECENT_MAX);
      try {
        window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        // Private mode / full storage: recents are a convenience, not data.
      }
      return next;
    });
  };

  const clearRecents = () => {
    setRecents([]);
    try {
      window.localStorage.removeItem(RECENT_KEY);
    } catch {
      // See above.
    }
  };

  const groups = useMemo(() => {
    const q = fold(settled).trim();
    const match = (s: string) => !q || fold(s).includes(q);
    const actionItems = actions.map(
      (x) => ({ key: `action:${x.id}`, group: 'Actions', label: x.label, run: x.run }) as FlatItem,
    );
    if (!q) {
      // Empty query (§3.12): actions first ("Create task" is the first
      // action the caller passes) + recent selections. Tasks/Projects
      // stay hidden until there is something to match.
      const recentItems = recents.map(
        (r) =>
          ({
            key: `recent:${r.kind}:${r.id}`,
            group: 'Recent',
            label: r.label,
            run: () => {
              if (r.kind === 'task') onSelectTask(r.id);
              else onSelectProject(r.id);
            },
          }) as FlatItem,
      );
      return [
        { heading: 'Actions', items: actionItems },
        { heading: 'Recent', items: recentItems },
      ].filter((g) => g.items.length > 0);
    }
    const t = tasks
      .filter((x) => match(`${x.title} ${x.haystack ?? ''}`))
      .slice(0, 12)
      .map(
        (x) =>
          ({
            key: `task:${x.id}`,
            group: 'Tasks',
            label: x.title,
            meta: x.meta,
            priority: x.priority,
            due: x.due,
            run: () => {
              recordRecent({ kind: 'task', id: x.id, label: x.title });
              onSelectTask(x.id);
            },
          }) as FlatItem,
      );
    const p = projects
      .filter((x) => match(x.name))
      .slice(0, 5)
      .map(
        (x) =>
          ({
            key: `project:${x.id}`,
            group: 'Projects',
            label: x.name,
            run: () => {
              recordRecent({ kind: 'project', id: x.id, label: x.name });
              onSelectProject(x.id);
            },
          }) as FlatItem,
      );
    return [
      { heading: 'Actions', items: actionItems.filter((x) => match(x.label)) },
      { heading: 'Tasks', items: t },
      { heading: 'Projects', items: p },
    ].filter((g) => g.items.length > 0);
    // `recordRecent` closes over the stable setState setter only, so it
    // is intentionally not a memo dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actions, tasks, projects, settled, recents, onSelectTask, onSelectProject]);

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
    if (item) {
      item.run();
      return;
    }
    // No results (§3.12): Enter creates a task with the query as title.
    const title = settled.trim();
    if (title && onCreateTask) onCreateTask(title);
  };

  const settledQuery = settled.trim();
  const noResults = settledQuery !== '' && flat.length === 0;

  return (
    <div className="ui-palette">
      <input
        ref={inputRef}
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
            <p className="eyebrow">
              {g.heading}
              {g.heading === 'Recent' ? (
                <button type="button" className="text-button palette-clear-recents" onClick={clearRecents}>
                  Clear
                </button>
              ) : null}
            </p>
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
                <span className="palette-row-title">{item.label}</span>
                {item.meta || item.due || item.priority ? (
                  <span className="palette-meta">
                    {item.meta ? <span>{item.meta}</span> : null}
                    {item.priority ? (
                      <span className={`priority-pill ${item.priority.code}`}>
                        <span className="tiny-dot" />
                        {item.priority.label}
                      </span>
                    ) : null}
                    {item.due ? <span>Due {item.due}</span> : null}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        ))}
        {noResults ? (
          <p className="muted palette-no-results">
            {onCreateTask
              ? `No results for '${settledQuery}' — press Enter to create a task called '${settledQuery}'.`
              : `No results for '${settledQuery}'.`}
          </p>
        ) : null}
        {!flat.length && !noResults ? <p className="muted">No matches.</p> : null}
      </div>
      <p className="ui-palette-footer" aria-hidden="true">
        ↑↓ to navigate · ↵ to select · esc to close
      </p>
      <div aria-live="polite" className="ui-visually-hidden">
        {announced}
      </div>
    </div>
  );
}
