// Interactive demo (Phase 4, agent A). A working mini-board from the
// fictional fixture workspace, in LOCAL React state only: nothing is
// persisted (no localStorage, no account, no cloud), and nothing the visitor
// types leaves the browser.
//
// Interactions: capture a task (title + quadrant), complete / uncomplete a
// task, move a task between quadrants with a "Move to…" control (keyboard
// accessible — no drag-only operation), filter by quadrant, and clear the
// demo back to the fixture.
import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageShell, QuadrantChip, useFixture } from './shared.js';
import { APP_URL, BRAND_NAME } from '../brand.js';
import { quadrant } from '../../../src/domain.mjs';

type QuadrantId = 'q1' | 'q2' | 'q3' | 'q4' | 'none';

const QUADRANT_OPTIONS: Array<{ id: QuadrantId; label: string }> = [
  { id: 'q1', label: 'Do now' },
  { id: 'q2', label: 'Plan' },
  { id: 'q3', label: 'Simplify' },
  { id: 'q4', label: 'Reconsider' },
  { id: 'none', label: 'Unclassified' },
];

type DemoTask = {
  id: string;
  title: string;
  project: string;
  q: QuadrantId;
  done: boolean;
};

function quadrantIdOf(t: { important: boolean | null; urgent: boolean | null }): QuadrantId {
  const q = quadrant(t);
  return q === 'q1' || q === 'q2' || q === 'q3' || q === 'q4' ? q : 'none';
}

export function DemoPage() {
  const ws = useFixture();
  const initialTasks = (): DemoTask[] =>
    ws.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      project: ws.projects.find((p) => p.id === t.projectId)?.name ?? 'No project',
      q: quadrantIdOf(t),
      done: t.status === 'done',
    }));
  const [tasks, setTasks] = useState<DemoTask[]>(initialTasks);
  const [filter, setFilter] = useState<'all' | QuadrantId>('all');
  const [newTitle, setNewTitle] = useState('');
  const [newQuadrant, setNewQuadrant] = useState<QuadrantId>('q2');
  const [notice, setNotice] = useState('');
  const idCounter = useRef(0);

  const visible = tasks.filter((t) => filter === 'all' || t.q === filter);
  const doneCount = tasks.filter((t) => t.done).length;

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (title === '') {
      setNotice('Give the task a title first.');
      return;
    }
    idCounter.current += 1;
    setTasks((prev) => [
      ...prev,
      { id: `demo-new-${idCounter.current}`, title, project: 'No project', q: newQuadrant, done: false },
    ]);
    setNewTitle('');
    setNotice(`Added “${title}”. Nothing here is saved — it only lives in this page.`);
  };

  return (
    <PageShell
      title="Interactive demo"
      description="Try axis. in your browser: a fictional workspace with example tasks, no account, no data leaves your browser."
      heading="Interactive demo"
    >
      <p className="demo-notice">
        <strong>Demo data — a fictional sample workspace. Nothing you do here is saved.</strong> There is no account, no
        sign-in, and nothing leaves your browser: no local storage, no cloud. Clearing the demo puts the example tasks back as
        they were.
      </p>
      <p>
        This is a small board, not the full app: it shows the capture → sort → focus loop on example tasks. The full app adds
        projects with sections, recurrence, search, export, and cloud sync — see the{' '}
        <Link to="/features">Features</Link> page.
      </p>

      <section className="demo-section" aria-labelledby="demo-capture">
        <h2 id="demo-capture">Capture a task</h2>
        <form className="demo-form" onSubmit={addTask}>
          <label htmlFor="demo-new-title">Task title</label>
          <input
            id="demo-new-title"
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="e.g. Water the seedlings"
            autoComplete="off"
          />
          <label htmlFor="demo-new-quadrant">Quadrant</label>
          <select id="demo-new-quadrant" value={newQuadrant} onChange={(e) => setNewQuadrant(e.target.value as QuadrantId)}>
            {QUADRANT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <button className="button primary" type="submit">
            Add to the demo board
          </button>
        </form>
        {notice !== '' ? (
          <p className="demo-notice-line" aria-live="polite">
            {notice}
          </p>
        ) : null}
      </section>

      <section className="demo-section" aria-labelledby="demo-board">
        <h2 id="demo-board">The demo board</h2>
        <form
          className="demo-form demo-filter"
          onSubmit={(e) => e.preventDefault()}
        >
          <label htmlFor="demo-filter">Show tasks in quadrant</label>
          <select id="demo-filter" value={filter} onChange={(e) => setFilter(e.target.value as 'all' | QuadrantId)}>
            <option value="all">All quadrants</option>
            {QUADRANT_OPTIONS.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            className="button"
            type="button"
            onClick={() => {
              setTasks(initialTasks());
              setFilter('all');
              setNewTitle('');
              setNotice('Demo cleared — the example tasks are back as they were.');
            }}
          >
            Clear the demo
          </button>
        </form>
        <p aria-live="polite">
          Showing {visible.length} of {tasks.length} example task(s), {doneCount} done.
        </p>
        {visible.length === 0 ? (
          <p className="mini-empty">No tasks in this quadrant. Add one above, or move one here.</p>
        ) : (
          <ul className="demo-list">
            {visible.map((t) => (
              <li className="demo-task" key={t.id}>
                <label className="demo-task-check">
                  <input
                    type="checkbox"
                    checked={t.done}
                    onChange={() => setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))}
                  />
                  <span className={t.done ? 'demo-task-done' : undefined}>{t.title}</span>
                </label>
                <span className="mini-task-meta">{t.project}</span>{' '}
                <QuadrantChip q={t.q} />
                <label className="demo-move">
                  <span className="demo-move-label">Move to…</span>{' '}
                  <select
                    aria-label={`Move ${t.title} to quadrant`}
                    value={t.q}
                    onChange={(e) =>
                      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, q: e.target.value as QuadrantId } : x)))
                    }
                  >
                    {QUADRANT_OPTIONS.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p>
        This demo is the way to try {BRAND_NAME} without an account. When you are ready for the shortest path into the
        real app, <a href={APP_URL}>create an account or sign in</a>, or see <Link to="/getting-started">Getting started</Link>.
        Pricing is proposed, not final — see{' '}
        <Link to="/pricing">proposed pricing</Link>.
      </p>
      <p>
        <Link className="button" to="/tour">
          Take the tour first
        </Link>
      </p>
    </PageShell>
  );
}
