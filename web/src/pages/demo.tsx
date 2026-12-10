// The demo. A working board on the fictional fixture workspace, in local
// React state only: nothing is persisted, no account, nothing sent anywhere.
// The copy lane owns every other page's words; this one is mine, because the
// page is a component.
import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { EdPage } from './ed.js';
import { APP_URL } from '../brand.js';
import { fixtureWorkspace, quadrant } from '../../../src/domain.mjs';

type Quad = 'q1' | 'q2' | 'q3' | 'q4' | 'none';

const QUADRANTS: Array<{ id: Quad; label: string; line: string }> = [
  { id: 'q1', label: 'Do now', line: 'Important and urgent' },
  { id: 'q2', label: 'Plan', line: 'Important, not urgent' },
  { id: 'q3', label: 'Simplify', line: 'Urgent, not important' },
  { id: 'q4', label: 'Reconsider', line: 'Neither' },
];

type DemoTask = { id: string; title: string; project: string; q: Quad; done: boolean };

function qOf(t: { important: boolean | null; urgent: boolean | null }): Quad {
  const q = quadrant(t);
  return q === 'q1' || q === 'q2' || q === 'q3' || q === 'q4' ? q : 'none';
}

export function DemoPage() {
  const ws = useMemo(() => fixtureWorkspace(), []);
  const initial = (): DemoTask[] =>
    ws.tasks.slice(0, 8).map((t) => ({
      id: t.id,
      title: t.title,
      project: ws.projects.find((p) => p.id === t.projectId)?.name ?? 'No project',
      q: qOf(t),
      done: t.status === 'done',
    }));

  const [tasks, setTasks] = useState<DemoTask[]>(initial);
  const [title, setTitle] = useState('');
  const [notice, setNotice] = useState('');
  const nextId = useRef(0);

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) {
      setNotice('Give it a title first.');
      return;
    }
    nextId.current += 1;
    setTasks((prev) => [...prev, { id: `demo-${nextId.current}`, title: t, project: 'Inbox', q: 'none', done: false }]);
    setTitle('');
    setNotice('Captured. It is in the Inbox, unclassified, until you sort it.');
  };

  const toggle = (id: string) =>
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));

  const move = (id: string, q: Quad) =>
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, q } : t)));

  const reset = () => {
    setTasks(initial());
    setTitle('');
    setNotice('Back to the example workspace.');
  };

  const done = tasks.filter((t) => t.done).length;

  return (
    <EdPage
      title="Demo"
      description="Try Axis in this page. A fictional workspace, example tasks, no account, and nothing you type leaves your browser."
      eyebrow="Demo"
      heading="The board, with nothing at stake."
      lede="This is a working board, not a video. Add a task, sort it, complete it. It runs on a fictional workspace and it keeps everything in this page: no account, nothing saved, nothing sent anywhere."
    >
      <div className="ed-wrap">
        <form className="demo-capture" onSubmit={add}>
          <label className="ed-mono" htmlFor="demo-title">
            Capture
          </label>
          <div className="demo-capture-row">
            <input
              id="demo-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Anything on your mind"
              autoComplete="off"
            />
            <button className="ed-button ed-button--solid" type="submit">
              Add to Inbox
            </button>
          </div>
          <p className="demo-notice" role="status">
            {notice || `${tasks.length} tasks, ${done} done. Nothing here is saved.`}
          </p>
        </form>

        <div className="demo-matrix">
          {QUADRANTS.map((q) => {
            const list = tasks.filter((t) => t.q === q.id);
            return (
              <div className="demo-quad" key={q.id}>
                <p className="ed-mono">
                  {q.label} <span className="demo-count">{list.length}</span>
                </p>
                <p className="demo-quad-line">{q.line}</p>
                <ul className="demo-list">
                  {list.map((t) => (
                    <li className={t.done ? 'demo-task demo-task-done' : 'demo-task'} key={t.id}>
                      <label>
                        <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} />
                        <span>{t.title}</span>
                      </label>
                      <span className="demo-project">{t.project}</span>
                      <select
                        aria-label={`Move ${t.title}`}
                        value={t.q}
                        onChange={(e) => move(t.id, e.target.value as Quad)}
                      >
                        {QUADRANTS.map((o) => (
                          <option value={o.id} key={o.id}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="demo-unclassified">
          <p className="ed-mono">Inbox, unclassified</p>
          <ul className="demo-list">
            {tasks
              .filter((t) => t.q === 'none')
              .map((t) => (
                <li className={t.done ? 'demo-task demo-task-done' : 'demo-task'} key={t.id}>
                  <label>
                    <input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} />
                    <span>{t.title}</span>
                  </label>
                  <select aria-label={`Sort ${t.title}`} value={t.q} onChange={(e) => move(t.id, e.target.value as Quad)}>
                    <option value="none">Unclassified</option>
                    {QUADRANTS.map((o) => (
                      <option value={o.id} key={o.id}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
          </ul>
          <button className="ed-text-link demo-reset" onClick={reset} type="button">
            Reset the example
          </button>
        </div>
      </div>

      <section className="ed-close">
        <div className="ed-wrap">
          <h2 className="ed-display">Your own board, then.</h2>
          <p className="ed-lede">
            The demo is the shape of the thing, not the thing: your tasks stay, your projects exist, and nothing is lost when you
            close the tab.
          </p>
          <div className="ed-actions">
            <a className="ed-button ed-button--solid" href={APP_URL}>
              Start free
            </a>
            <Link className="ed-text-link" to="/how-it-works">
              How it works
            </Link>
          </div>
        </div>
      </section>
    </EdPage>
  );
}
