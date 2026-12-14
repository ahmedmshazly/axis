// Interactive sandbox demo: fictional state only, mounted inside the public shell.
// Features docked desktop inspector, effort tags, real Focus reasons, and optional Active Runway view.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { routeHead } from '../route-head.js';
import { APP_URL } from '../brand.js';
import {
  deriveDemo,
  focusReason,
  initialDemo,
  reduceDemo,
  STATUSES,
  RUNWAY_STATUSES,
  PRIORITIES,
  EFFORTS,
  PROJECTS,
  VIEWS,
  LABELS,
  MAX_TASKS,
  MAX_TITLE,
} from './demo-model.mjs';
import type { Task, Action, State, View } from './demo-model.mjs';
import '../styles/demo.css';

const HEAD = routeHead('/demo');

const NOTES: Record<View, string> = {
  workflow: 'Select any task to change status, priority, or effort — or switch to Active Runway to hide Backlog and Done.',
  inbox: 'Captured ideas stay separate from your board until you promote them to To do.',
  matrix: 'Priority is independent of workflow stage. Completed tasks stay out of the matrix; unclassified tasks stay in Workflow.',
  focus: 'Up to three recommendations ranked from To do and In progress, each with a plain reason why it surfaced.',
};

const QUAD_DETAIL = {
  q1: 'Important and urgent',
  q2: 'Important, not urgent',
  q3: 'Urgent, not important',
  q4: 'Neither',
  none: '',
};

export function DemoPage() {
  const [state, setState] = useState<State>(initialDemo);
  const [title, setTitle] = useState('');
  const [ready, setReady] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const focusTarget = useRef<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setReady(true);
    const mq = window.matchMedia('(max-width:700px)');
    const sync = () => setFiltersOpen(!mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!focusTarget.current) return;
    const target = focusTarget.current;
    focusTarget.current = null;
    const node = root.current?.querySelector<HTMLElement>(target);
    node?.focus();
  }, [state]);

  const d = deriveDemo(state);
  const selected = state.tasks.find((t) => t.id === state.selected);

  const send = (action: Action, focus?: string) => {
    const next = reduceDemo(state, action);
    if (focus) focusTarget.current = focus;
    else if (state.selected && !next.selected && ['edit', 'complete'].includes(action.type))
      focusTarget.current = `[data-view="${next.view}"]`;
    setState(next);
    return next;
  };

  const capture = (e: FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    const next = send({ type: 'capture', title }, '#demo-title');
    if (next.tasks.length > state.tasks.length) setTitle('');
  };

  const card = (t: Task, lead = false) => (
    <button
      type="button"
      key={t.id}
      className={`demo-card${lead ? ' demo-lead' : ''}`}
      data-task={t.id}
      data-q={t.q}
      aria-pressed={state.selected === t.id}
      onClick={() => send({ type: 'select', id: t.id }, '#demo-edit-title')}
    >
      {lead && <span className="demo-kicker">01 · Top recommendation</span>}
      <strong dir="auto">{t.title}</strong>
      {state.view === 'focus' && <span className="demo-reason">{focusReason(t)}</span>}
      <small>
        <span>{t.project}</span>
        <span>·</span>
        <span>{LABELS[t.q]}</span>
        <span className="demo-effort-tag">{t.effort}</span>
        {state.view === 'focus' || state.view === 'matrix' ? <span>· {LABELS[t.status]}</span> : null}
      </small>
    </button>
  );

  const lane = (id: string, label: string, tasks: Task[], detail?: string) => (
    <section key={id} className="demo-lane" data-lane={id}>
      <h3>
        {label}
        <span>{tasks.length}</span>
      </h3>
      {detail && <p className="demo-lane-detail">{detail}</p>}
      {tasks.length ? tasks.map((t) => card(t)) : <p className="demo-empty">No matching tasks.</p>}
    </section>
  );

  const activeStatuses = state.runwayOnly ? RUNWAY_STATUSES : STATUSES;

  return (
    <div className="axis-demo" ref={root}>
      <Seo title={HEAD.title} description={HEAD.description} />

      <section className="ed-wrap demo-intro">
        <h1>Try the working loop.</h1>
        <p>
          Capture an idea, move it onto the board, weight its effort and priority, and see how Focus ranks what comes
          next. Everything here runs in memory and resets when you leave.
        </p>
      </section>

      <div className="ed-wrap demo-main">
        <section className="demo-workspace" aria-label="Fictional studio workspace">
          <header className="demo-work-head">
            <div className="demo-work-title">
              <h2>Small studio</h2>
              <span className="demo-sandbox-pill">Interactive sandbox · In-memory only</span>
            </div>
            <button
              className="demo-button"
              disabled={!ready}
              type="button"
              onClick={() => {
                setTitle('');
                send({ type: 'reset' });
              }}
            >
              Reset example
            </button>
          </header>

          <fieldset className="demo-controls" disabled={!ready}>
            <form className="demo-capture-form" onSubmit={capture}>
              <label htmlFor="demo-title">Capture</label>
              <div className="demo-field-row">
                <input
                  id="demo-title"
                  value={title}
                  maxLength={MAX_TITLE}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Type a task idea and press Enter…"
                  autoComplete="off"
                />
                <button className="demo-button demo-primary" type="submit">
                  Add to Inbox
                </button>
              </div>
            </form>

            <div className="demo-filters">
              <button
                type="button"
                className="demo-filter-toggle demo-button"
                aria-expanded={filtersOpen}
                aria-controls="demo-filter-fields"
                onClick={() => setFiltersOpen((v) => !v)}
              >
                Search &amp; project filters{state.query || state.project !== 'all' ? ' · active' : ''}
              </button>
              <div className="demo-filter-fields" id="demo-filter-fields" data-open={filtersOpen}>
                <div className="demo-field">
                  <label htmlFor="demo-filter-query">Search tasks</label>
                  <input
                    id="demo-filter-query"
                    type="search"
                    value={state.query}
                    onChange={(e) => send({ type: 'query', query: e.target.value })}
                    placeholder="Search titles"
                  />
                </div>
                <div className="demo-field">
                  <label htmlFor="demo-filter-project">Project</label>
                  <select
                    id="demo-filter-project"
                    value={state.project}
                    onChange={(e) => send({ type: 'project', project: e.target.value as State['project'] })}
                  >
                    <option value="all">All projects</option>
                    {PROJECTS.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </fieldset>

          <div className="demo-view-bar">
            <fieldset className="demo-views" disabled={!ready} aria-label="Workspace view">
              {VIEWS.map((v) => (
                <button
                  type="button"
                  className="demo-view"
                  key={v}
                  data-view={v}
                  aria-pressed={state.view === v}
                  onClick={() => send({ type: 'view', view: v })}
                >
                  {LABELS[v]}
                  <span>{v === 'workflow' ? d.board.length : d[v].length}</span>
                </button>
              ))}
            </fieldset>

            {state.view === 'workflow' && (
              <button
                type="button"
                className={`demo-button demo-runway-toggle${state.runwayOnly ? ' is-active' : ''}`}
                aria-pressed={state.runwayOnly}
                disabled={!ready}
                onClick={() => send({ type: 'runway' })}
              >
                {state.runwayOnly ? `Active Runway (${d.hiddenLater} tucked away)` : 'Active Runway only'}
              </button>
            )}
          </div>

          <div className="demo-context">
            <p>{NOTES[state.view]}</p>
            <div className="demo-summary">
              <span>
                {d.matching.length} matching / {state.tasks.length} total · {d.done} matching done
              </span>
              <button
                type="button"
                className="demo-button demo-clear"
                disabled={!ready}
                onClick={() => send({ type: 'clear' })}
              >
                Clear filters
              </button>
            </div>
          </div>

          <p className="demo-feedback" role="status" aria-atomic="true">
            {state.notice || `${d.visible.length} ${LABELS[state.view]} tasks shown.`}
          </p>

          <div className={`demo-stage${selected ? ' has-inspector' : ''}`}>
            <fieldset
              disabled={!ready}
              className="demo-task-view"
              data-layout={state.view}
              data-runway={state.runwayOnly ? 'true' : 'false'}
              aria-label={`${LABELS[state.view]} tasks`}
            >
              {state.view === 'workflow' &&
                activeStatuses.map((v) => lane(v, LABELS[v], d.board.filter((t) => t.status === v)))}
              {state.view === 'inbox' && lane('inbox', 'Inbox', d.inbox)}
              {state.view === 'matrix' && (
                <>
                  {PRIORITIES.filter((q) => q !== 'none').map((q) =>
                    lane(q, LABELS[q], d.matrix.filter((t) => t.q === q), QUAD_DETAIL[q]),
                  )}
                  <div className="demo-matrix-recovery">
                    <p>{d.unclassified} unclassified matching tasks remain in Workflow.</p>
                    <button
                      type="button"
                      className="demo-button"
                      onClick={() => send({ type: 'view', view: 'workflow' }, '[data-view="workflow"]')}
                    >
                      Open Workflow
                    </button>
                  </div>
                </>
              )}
              {state.view === 'focus' &&
                (d.focus.length ? (
                  d.focus.map((t, i) => card(t, i === 0))
                ) : (
                  <p className="demo-empty">No matching actionable tasks. Clear filters or move work to To do.</p>
                ))}
            </fieldset>

            {selected && (
              <section className="demo-editor" aria-labelledby="demo-edit-title">
                <div className="demo-editor-head">
                  <div>
                    <p className="demo-kicker">Inspector</p>
                    <h3 id="demo-edit-title" tabIndex={-1} dir="auto">
                      {selected.title}
                    </h3>
                    <p className="demo-editor-meta">
                      {selected.project} · {LABELS[selected.status]} · {selected.effort}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="demo-button"
                    onClick={() => send({ type: 'close' }, `[data-task="${selected.id}"]`)}
                  >
                    Close task
                  </button>
                </div>

                <fieldset className="demo-edit-fields" disabled={!ready}>
                  {selected.status !== 'inbox' && (
                    <div className="demo-edit-field">
                      <label htmlFor="demo-edit-status">Status</label>
                      <select
                        id="demo-edit-status"
                        value={selected.status}
                        onChange={(e) => send({ type: 'edit', field: 'status', value: e.target.value })}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {LABELS[s]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div className="demo-edit-field">
                    <label htmlFor="demo-edit-priority">Priority</label>
                    <select
                      id="demo-edit-priority"
                      value={selected.q}
                      onChange={(e) => send({ type: 'edit', field: 'q', value: e.target.value })}
                    >
                      {PRIORITIES.map((q) => (
                        <option key={q} value={q}>
                          {LABELS[q]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="demo-edit-field">
                    <label htmlFor="demo-edit-effort">Effort</label>
                    <select
                      id="demo-edit-effort"
                      value={selected.effort}
                      onChange={(e) => send({ type: 'edit', field: 'effort', value: e.target.value })}
                    >
                      {EFFORTS.map((ef) => (
                        <option key={ef} value={ef}>
                          {ef}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="demo-edit-field">
                    <label htmlFor="demo-edit-project">Assign project</label>
                    <select
                      id="demo-edit-project"
                      value={selected.project}
                      onChange={(e) => send({ type: 'edit', field: 'project', value: e.target.value })}
                    >
                      {PROJECTS.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </div>

                  <div className="demo-edit-actions">
                    {selected.status === 'inbox' ? (
                      <button
                        className="demo-button demo-primary"
                        type="button"
                        onClick={() => send({ type: 'promote' }, '#demo-edit-title')}
                      >
                        Move to To do
                      </button>
                    ) : (
                      <button
                        className="demo-button demo-primary"
                        type="button"
                        onClick={() => send({ type: 'complete' })}
                      >
                        {selected.status === 'done' ? 'Reopen task' : 'Complete task'}
                      </button>
                    )}
                  </div>
                </fieldset>
              </section>
            )}
          </div>

          <footer className="demo-foot">
            <p>
              Temporary sandbox ({state.tasks.length}/{MAX_TASKS} tasks, fictional text only). The full Axis workspace
              adds due dates, lead-time horizon scheduling, daily capacity budgets, goals, recurrence, and full export.
            </p>
          </footer>
          <noscript>
            <p className="demo-foot">
              Enable JavaScript to interact. Read the <Link to="/how-it-works">six-step guide</Link> for the complete
              working loop.
            </p>
          </noscript>
        </section>
      </div>

      <section className="ed-wrap demo-close">
        <h2>Ready for your real work?</h2>
        <p>
          Launch a free local workspace right in your browser — with effort weighting, daily capacity guardrails,
          projects, goals, and clean JSON/Markdown export.
        </p>
        <div>
          <a className="ed-button ed-button--solid" href={APP_URL}>
            Start free
          </a>
          <Link className="ed-button" to="/how-it-works">
            How it works
          </Link>
        </div>
      </section>
    </div>
  );
}
