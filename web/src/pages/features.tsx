// Feature pages for agent A (Phase 4). Each page: what the capability
// does, how the loop works, who it helps, what it does NOT do (honest
// limits on the same page), and a small live mini-render from the fictional
// fixture workspace. No static screenshots, no stock imagery.
//
// Copy rules (BRAND_GUIDELINES §§5.2/7, coordinator brief): every
// capability named exists in Phase 3; no fabricated social proof; no
// team/integration/mobile-app claims; no banned words; pricing only as a
// pointer labelled "proposed pricing" (figures belong to agent B).
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FixtureNote,
  FocusStrip,
  LimitsBox,
  MiniBoard,
  MiniMatrix,
  PageShell,
  SeeAlso,
  Shot,
  TaskList,
  projectNameOf,
  useFixture,
} from './shared.js';
import { BRAND_NAME } from '../brand.js';
import { matchTask, nextOccurrence, today } from '../../../src/domain.mjs';

const FEATURE_CARDS: Array<{ to: string; title: string; line: string }> = [
  { to: '/features/inbox', title: 'Inbox', line: 'Capture anything in seconds, with no filing up front.' },
  { to: '/features/board', title: 'Board', line: 'One board, five columns, ordered by you.' },
  { to: '/features/matrix-focus', title: 'Matrix and Focus', line: 'Sort by important versus urgent, then do one thing.' },
  { to: '/features/projects', title: 'Projects', line: 'Group related work, with sections inside each project.' },
  { to: '/features/recurrence', title: 'Recurrence', line: 'Repeating work spawns its next instance on its own.' },
  { to: '/features/search', title: 'Search', line: 'Find any task or project with the command palette.' },
  { to: '/features/export', title: 'Export', line: 'Take your data out as Markdown or JSON, in full.' },
  { to: '/features/sign-in', title: 'Sign in', line: 'Local mode with no account, or cloud mode that syncs.' },
];

export function FeaturesPage() {
  return (
    <PageShell
      title="Features"
      description="What axis. does: capture, board, Eisenhower matrix, focus, projects, recurrence, search and export."
      heading="Features"
    >
      <p>
        {BRAND_NAME} does one loop, and does it plainly: capture into the Inbox, sort on the board and in the Eisenhower
        matrix, focus on one next action. The pages below describe each part of that loop as it works in the shipped build.
      </p>
      <div className="feature-grid">
        {FEATURE_CARDS.map((c) => (
          <section className="feature-card" key={c.to} aria-labelledby={`feat-${c.title.replace(/\s+/g, '-').toLowerCase()}`}>
            <h2 id={`feat-${c.title.replace(/\s+/g, '-').toLowerCase()}`}>
              <Link to={c.to}>{c.title}</Link>
            </h2>
            <p>{c.line}</p>
          </section>
        ))}
      </div>
      <LimitsBox>
        <p>
          Each feature page below states its own limits next to its claims. In short: there are no teams, no shared boards, no
          calendar time-blocking, no integrations, and no mobile app. Reminders work inside the app only — there are no push
          reminders. Pricing on this site is a proposal, not a final price: see{' '}
          <Link to="/pricing">proposed pricing</Link>.
        </p>
      </LimitsBox>
      <p>
        <Link className="button primary" to="/demo">
          Try the interactive demo
        </Link>{' '}
        <Link className="button" to="/tour">
          Take the tour
        </Link>
      </p>
    </PageShell>
  );
}

export function BoardPage() {
  const ws = useFixture();
  return (
    <PageShell
      title="Board"
      description="The axis. board: one personal board with five columns — Backlog, To do, In progress, Waiting, Done."
      heading="Board"
    >
      <p>
        The board is where work lives once you have decided where it belongs. Five columns, in order: Backlog, To do, In
        progress, Waiting, Done. A task sits in exactly one column at a time.
      </p>
      <h2>How it works</h2>
      <p>
        Tasks inside a column keep the order you give them. You can drag a task to another column, or reorder it inside its own
        column the same way. Every drag has a keyboard equivalent: each task has a &ldquo;Move to&hellip;&rdquo; control, so the
        board is fully usable without a mouse.
      </p>
      <p>
        The board shows one project at a time, or everything at once. Done tasks stay visible for a while, then age out of view
        after 30 days — the work is archived, not deleted, and you can still find it with search.
      </p>
      <h2>The board in the app</h2>
      <Shot
        src="/media/01-board-dark.png"
        alt="The Axis board in the app: five columns from Backlog to Done, with tasks carrying a project label and a priority label, and the four priority counts above them"
        caption="The shipped board, with demo data. Five fixed columns, ordered by you."
        width={1440}
        height={1119}
      />
      <h2>The same board as text</h2>
      <FixtureNote />
      <MiniBoard ws={ws} />
      <LimitsBox>
        <p>
          The board is personal: one person, one board. There are no shared boards, no assigning tasks to other people, and no
          custom columns — the five columns are fixed. The board does not time-block your calendar, and it does not estimate how
          long a task will take.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/matrix-focus', label: 'Matrix and Focus — sort by important versus urgent' },
          { to: '/features/inbox', label: 'Inbox — where tasks start' },
          { to: '/demo', label: 'Interactive demo — try a board' },
        ]}
      />
    </PageShell>
  );
}

export function MatrixFocusPage() {
  const ws = useFixture();
  return (
    <PageShell
      title="Matrix and Focus"
      description="Sort by important versus urgent in the Eisenhower matrix, then focus on one next action."
      heading="Matrix and Focus"
    >
      <p>
        Two questions sort every task: is it important, and is it urgent? The answers place it in one of four quadrants — Do
        now, Plan, Simplify, Reconsider. The matrix makes the shape of a day visible at a glance: too much in Do now means the
        day is on fire; a full Plan quadrant means the important work is waiting for a slot.
      </p>
      <h2>How it works</h2>
      <p>
        Each task carries two yes-or-no answers: important, and urgent. Change either answer and the task moves quadrant. A task
        with no answers yet is unclassified and sits outside the four quadrants until you answer for it. Priority is always shown
        as a label with its colour, never as colour alone.
      </p>
      <p>
        Focus takes the sorted work and puts a single next action in front of you. It picks from the tasks you can actually work
        on — not done, not waiting, not still in the Inbox — and it tells you why it picked that one: the reason comes from the
        task itself, such as overdue, due today, scheduled today, pinned by you, or already in progress.
      </p>
      <h2>An example</h2>
      <FixtureNote />
      <MiniMatrix ws={ws} />
      <h3>The next action, right now</h3>
      <FocusStrip ws={ws} />
      <LimitsBox>
        <p>
          Focus shows one next action at a time. It does not keep a history of past focus sessions, and it does not schedule work
          for you — it picks from what is already there. The matrix does not set due dates or send reminders; reminders in the app
          work inside the app only, with no push notifications.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/board', label: 'Board — the five columns' },
          { to: '/features/inbox', label: 'Inbox — where tasks start' },
          { to: '/tour', label: 'Tour — the whole loop, step by step' },
        ]}
      />
    </PageShell>
  );
}

export function InboxPage() {
  const ws = useFixture();
  const inboxTasks = ws.tasks.filter((t) => t.inbox);
  const promoted = ws.tasks.filter((t) => !t.inbox);
  return (
    <PageShell
      title="Inbox"
      description="Capture anything in seconds into the axis. Inbox, then promote it to the board when you decide."
      heading="Inbox"
    >
      <p>
        Anything that crosses your mind goes into the Inbox in seconds — no filing, no deciding yet. Capture is the start of the
        loop, not a second brain: the Inbox holds tasks, not notes or documents.
      </p>
      <h2>How it works</h2>
      <p>
        A captured task needs only a title. When you decide where it belongs, you promote it onto the board: give it a project, a
        column, and its two matrix answers (important? urgent?). Until then it waits in the Inbox, out of the way of the work you
        have already sorted.
      </p>
      <p>
        The Inbox is for one person&apos;s loose ends. It helps when the day throws things at you faster than you can sort them —
        a thought in a meeting, a chore you notice on the way out, a book someone recommends.
      </p>
      <h2>An example</h2>
      <FixtureNote />
      <p>
        {inboxTasks.length} task is waiting in the example Inbox; the other {promoted.length} example tasks have already been
        promoted to the board.
      </p>
      <TaskList ws={ws} tasks={inboxTasks} />
      <LimitsBox>
        <p>
          The Inbox does not file things for you, and it does not guess a project or a due date from what you type — you decide
          those when you promote a task. It holds tasks only: there is nowhere to keep notes, files, or links that are not attached
          to a task.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/board', label: 'Board — where promoted tasks land' },
          { to: '/features/matrix-focus', label: 'Matrix and Focus — sorting what you captured' },
          { to: '/demo', label: 'Interactive demo — capture a task' },
        ]}
      />
    </PageShell>
  );
}

export function ProjectsPage() {
  const ws = useFixture();
  return (
    <PageShell
      title="Projects"
      description="Projects group related tasks in axis., with sections inside each project."
      heading="Projects"
    >
      <p>
        A project groups the tasks that belong together: one project per area of work, so the board can show one project at a time
        instead of everything at once. Each project has a name, a colour dot, and — inside it — sections that split the work into
        smaller groups.
      </p>
      <h2>How it works</h2>
      <p>
        Every task belongs to at most one project, or to none. A project can also carry a short description, an objective, and
        links of its own — the reference material for that area of work, kept next to the tasks. When a project is finished, you
        archive it: it leaves the board, and you can restore it later. Deleting a project is permanent and asks you to confirm
        first, because it also deletes the project&apos;s tasks.
      </p>
      <h2>An example</h2>
      <FixtureNote />
      <div className="feature-grid">
        {ws.projects.map((p) => {
          const tasks = ws.tasks.filter((t) => t.projectId === p.id);
          const done = tasks.filter((t) => t.status === 'done').length;
          return (
            <section className="feature-card" key={p.id} aria-labelledby={`project-${p.id}`}>
              <h3 id={`project-${p.id}`}>
                <span className={`quad-dot project-dot-${p.color}`} aria-hidden="true" /> {p.name}
              </h3>
              <p>{p.description}</p>
              <p className="mini-task-meta">
                Sections: {p.sections.map((s) => s.name).join(', ') || 'none'} · {tasks.length} task(s), {done} done
              </p>
              {p.links.length > 0 ? (
                <p className="mini-task-meta">
                  Links: {p.links.map((l) => l.title).join(', ')}
                </p>
              ) : null}
            </section>
          );
        })}
      </div>
      <LimitsBox>
        <p>
          Projects are personal organisers, not shared spaces: there is no inviting anyone, no shared project, and no per-project
          member. A project has no deadline of its own and no progress bar — its state is the state of its tasks. Pricing for
          extra projects, if any, is a proposal: see <Link to="/pricing">proposed pricing</Link>.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/board', label: 'Board — one project at a time' },
          { to: '/features/recurrence', label: 'Recurrence — repeating work inside a project' },
          { to: '/features/export', label: 'Export — take a project out with you' },
        ]}
      />
    </PageShell>
  );
}

export function RecurrencePage() {
  const ws = useFixture();
  const day = today();
  const exampleTask = ws.tasks.find((t) => t.title === 'Review the watering schedule');
  const exampleNext = nextOccurrence(day, { freq: 'weekly', interval: 1 });
  const exampleEnd = nextOccurrence(day, { freq: 'monthly', interval: 1 });
  return (
    <PageShell
      title="Recurrence"
      description="Recurring tasks in axis. spawn their next instance on schedule — daily, weekly or monthly, with an end date."
      heading="Recurrence"
    >
      <p>
        Some work repeats. A recurring task spawns its next instance on schedule, so repeating work does not need to be re-entered
        by hand. Set the rhythm once — daily, weekly, or monthly, every one or every few — and add an end date if the repetition
        should stop.
      </p>
      <h2>How it works</h2>
      <p>
        When you complete a recurring task, the next instance appears with its due date moved forward by the rhythm you set. The
        new instance carries the same title, project, and details as the one you finished. If you set an end date, no new instance
        is created after it: the repetition stops on its own.
      </p>
      <p>
        Recurrence fits the steady work: a weekly review, a monthly bill, a daily practice session. It is the part of the loop
        that keeps the board honest about work that never really goes away.
      </p>
      <h2>An example</h2>
      <FixtureNote />
      <p>
        The example task &ldquo;{exampleTask?.title ?? 'Review the watering schedule'}&rdquo; repeats weekly. As an illustration
        — this is an example, not a setting on the task — a weekly instance due today ({day}) would spawn its next instance due{' '}
        {exampleNext}, and a monthly rhythm from today would next fall on {exampleEnd}.
      </p>
      <LimitsBox>
        <p>
          Recurrence repeats the task as it is: the same title, the same project, the same details. It does not create calendar
          events, and the next instance only appears when the current one is completed — there is no advance queue of future
          instances. The only rhythms are daily, weekly, and monthly (with an interval); there is no &ldquo;weekdays only&rdquo;
          or &ldquo;last Friday of the month&rdquo; pattern.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/projects', label: 'Projects — where recurring tasks live' },
          { to: '/features/board', label: 'Board — completing a task spawns the next one' },
          { to: '/demo', label: 'Interactive demo — try the board' },
        ]}
      />
    </PageShell>
  );
}

export function SearchPage() {
  const ws = useFixture();
  const [query, setQuery] = useState('');
  const results = useMemo(
    () => ws.tasks.filter((t) => matchTask(t, query, ws.projects)),
    [ws, query],
  );
  return (
    <PageShell
      title="Search"
      description="Find any task or project in axis. with search and the command palette (Ctrl or Cmd K)."
      heading="Search"
    >
      <p>
        Search finds any task or project in your workspace. Press Ctrl or Cmd K anywhere in the app and the command palette
        opens: type to search, and run actions from the same place. Matching ignores accents, so &ldquo;resume&rdquo; finds
        &ldquo;r&eacute;sum&eacute;&rdquo;.
      </p>
      <h2>How it works</h2>
      <p>
        A search looks across task titles and descriptions, project names and descriptions, section names, checklist items, and
        the titles and addresses of links attached to tasks. The palette also lists recent items, so the work you touched lately
        is one keypress away.
      </p>
      <h2>Try it on the example workspace</h2>
      <FixtureNote />
      <form
        className="demo-form"
        onSubmit={(e) => e.preventDefault()}
      >
        <label htmlFor="search-example">Search the example workspace</label>
        <input
          id="search-example"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try “garden” or “chapter”"
        />
      </form>
      <p aria-live="polite">
        {query.trim() === ''
          ? `Showing all ${results.length} example tasks. Type to filter.`
          : `${results.length} example task(s) match “${query}”.`}
      </p>
      <TaskList ws={ws} tasks={results} />
      <LimitsBox>
        <p>
          Search covers your own workspace — your tasks and projects — and nothing outside it. It does not search notes,
          documents, or the web, because the product holds none of those. There are no saved searches or saved views: each search
          starts fresh.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/export', label: 'Export — take what you found out with you' },
          { to: '/features/projects', label: 'Projects — what search looks through' },
          { to: '/demo', label: 'Interactive demo — try the board' },
        ]}
      />
    </PageShell>
  );
}

function markdownSample(ws: ReturnType<typeof useFixture>): string {
  const lines: string[] = ['# Example workspace export', ''];
  for (const p of ws.projects) {
    lines.push(`## ${p.name}`, '');
    const tasks = ws.tasks.filter((t) => t.projectId === p.id);
    for (const t of tasks) {
      lines.push(`- [${t.status === 'done' ? 'x' : ' '}] ${t.title}${t.due ? ` (due ${t.due})` : ''}`);
    }
    lines.push('');
  }
  const loose = ws.tasks.filter((t) => t.projectId === null);
  if (loose.length > 0) {
    lines.push('## No project', '');
    for (const t of loose) lines.push(`- [${t.status === 'done' ? 'x' : ' '}] ${t.title}`);
    lines.push('');
  }
  return lines.join('\n');
}

export function ExportPage() {
  const ws = useFixture();
  const sample = useMemo(() => markdownSample(ws), [ws]);
  return (
    <PageShell
      title="Export"
      description="Take your data out of axis. with Markdown and JSON export — in full, never gated behind payment."
      heading="Export"
    >
      <p>
        Your tasks leave the app as Markdown or JSON, in full. Export is how you keep a copy of your own work, move it
        somewhere else, or read it outside the app. Access to your own data is never gated behind payment.
      </p>
      <h2>How it works</h2>
      <p>
        Markdown export writes your workspace as plain text: projects as headings, tasks as checklist lines, with due dates
        shown. JSON export writes the same workspace as structured data, so another tool can read it. Either way, what you get
        is the whole workspace as it stands when you export it.
      </p>
      <h2>An example</h2>
      <FixtureNote />
      <p>
        This sample was generated on this page from the fictional workspace, in the same shape as the app&apos;s Markdown export:
      </p>
      <pre className="sample-pre">{sample}</pre>
      <LimitsBox>
        <p>
          An export is a file you download: it reflects the workspace as it is when you export it, and it does not update itself
          afterwards. Export does not sync anything and does not back anything up on a schedule. Work stays readable and
          exportable even if a limit ever applies to new work — an export is never the thing a limit takes away.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/search', label: 'Search — find what to export' },
          { to: '/features/sign-in', label: 'Sign in — local mode and cloud mode' },
          { to: '/features/projects', label: 'Projects — what an export contains' },
        ]}
      />
    </PageShell>
  );
}

export function SignInPage() {
  const ws = useFixture();
  return (
    <PageShell
      title="Sign in"
      description="Two ways into axis.: local mode with no account, or cloud mode with Google or email sign-in."
      heading="Sign in"
    >
      <p>
        There are two ways into the app. Local mode needs no account: the workspace lives in your browser, on your device, and
        nothing is sent anywhere. Cloud mode signs in with Google or with email and password, and syncs the workspace so it is the
        same on every device you sign in on.
      </p>
      <h2>How it works</h2>
      <p>
        In cloud mode, email sign-in asks you to verify your address: a verification email is sent, and you can ask for a new one
        after a 60-second wait if the first does not arrive. If you forget your password, the forgot-password flow sends a reset
        link to the same address. Each account&apos;s workspace is separate: signing in as someone else shows their workspace, not
        yours.
      </p>
      <h2>What syncs</h2>
      <FixtureNote />
      <p>
        In cloud mode, a workspace like this example — {ws.projects.length} projects ({ws.projects.map((p) => p.name).join(', ')})
        and {ws.tasks.length} tasks — is what moves between your devices. In local mode, the same workspace stays in the one
        browser where you made it.
      </p>
      <LimitsBox>
        <p>
          Local mode keeps data in one browser only: there is no sync, and clearing that browser&apos;s stored data removes the
          workspace, so export is the way to keep a copy. Cloud mode needs an account, and account recovery is by email only — if
          you lose access to the email address on the account, there is no other way back in. One account holds one workspace:
          there are no teams, no shared accounts, and no way to hand a workspace to someone else.
        </p>
      </LimitsBox>
      <SeeAlso
        links={[
          { to: '/features/export', label: 'Export — keep a copy of a local workspace' },
          { to: '/demo', label: 'Interactive demo — no account needed' },
          { to: '/getting-started', label: 'Getting started — the shortest path in' },
        ]}
      />
    </PageShell>
  );
}
