// Historical Phase 4 module/barrel, retained for provenance. Not imported by the OD-61 route tree.
// Current route source: App.tsx; current guide: pages/how-it-works.tsx. Do not wire legacy routes back in.
// Guided tour (Phase 4, agent A). The capture → inbox → board → focus
// loop as numbered steps, each with a small live fixture render and a link
// to its feature page. No video, no autoplay.
import { Link } from 'react-router-dom';
import {
  FixtureNote,
  FocusStrip,
  MiniBoard,
  MiniMatrix,
  PageShell,
  TaskList,
  useFixture,
} from './shared.js';

export function TourPage() {
  const ws = useFixture();
  const inboxTasks = ws.tasks.filter((t) => t.inbox);
  return (
    <PageShell
      title="Tour"
      description="A guided tour of axis.: capture, sort, focus. The loop, step by step, on a fictional example workspace."
      heading="Tour"
    >
      <p>
        Four steps, one loop. Everything below runs on a fictional example workspace, Garden Renovation, Book Club, Language
        Practice, Home Studio. So you can see the whole flow before trying it yourself.
      </p>

      <section className="tour-step" aria-labelledby="tour-step-1">
        <h2 id="tour-step-1">Step 1, Capture it</h2>
        <p>
          A thought arrives; it goes into the Inbox in seconds, with no filing and no deciding yet. Capture is the start of the
          loop, not a second brain: the Inbox holds tasks, not notes or documents.
        </p>
        <FixtureNote />
        <p>The example Inbox holds {inboxTasks.length} task right now:</p>
        <TaskList ws={ws} tasks={inboxTasks} />
        <p>
          <Link to="/features/inbox">How the Inbox works</Link>
        </p>
      </section>

      <section className="tour-step" aria-labelledby="tour-step-2">
        <h2 id="tour-step-2">Step 2, Put it on the board</h2>
        <p>
          When you decide where a task belongs, you promote it onto the board: five columns, Backlog, To do, In progress,
          Waiting, Done. Drag it, or use the &ldquo;Move to&hellip;&rdquo; control. The board works without a mouse.
        </p>
        <FixtureNote />
        <MiniBoard ws={ws} />
        <p>
          <Link to="/features/board">How the board works</Link>
        </p>
      </section>

      <section className="tour-step" aria-labelledby="tour-step-3">
        <h2 id="tour-step-3">Step 3, Sort it by what matters</h2>
        <p>
          Two questions place each task: is it important, and is it urgent? The matrix shows the shape of the day, Do now,
          Plan, Simplify, Reconsider. And a task with no answers yet waits outside the four quadrants until you answer for it.
        </p>
        <FixtureNote />
        <MiniMatrix ws={ws} />
        <p>
          <Link to="/features/matrix-focus">How the matrix and Focus work</Link>
        </p>
      </section>

      <section className="tour-step" aria-labelledby="tour-step-4">
        <h2 id="tour-step-4">Step 4, Do one thing</h2>
        <p>
          Focus puts a single next action in front of you, and tells you why it picked that one, overdue, due today, scheduled
          today, pinned by you, or already in progress. One thing, until it is done.
        </p>
        <FixtureNote />
        <FocusStrip ws={ws} />
        <p>
          <Link to="/features/matrix-focus">How Focus picks the next action</Link>
        </p>
      </section>

      <p>
        Projects group related work, recurrence keeps repeating work going, search finds anything, and export takes your data out
        whenever you want it. The full list is on the <Link to="/features">Features</Link> page.
      </p>
      <p>
        <Link className="button primary" to="/demo">
          Try the interactive demo
        </Link>{' '}
        <Link className="button" to="/getting-started">
          Getting started
        </Link>
      </p>
    </PageShell>
  );
}
