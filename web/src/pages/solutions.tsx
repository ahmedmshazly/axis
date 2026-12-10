import { Link } from 'react-router-dom';
import { BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, LoopLine, NotForYou, PageShell } from './shared.js';

// Solutions — Phase 1 PRODUCT_DEFINITION §§3–4. Only segments that
// genuinely benefit: solo knowledge workers (primary), multi-client
// freelancers (secondary), students (secondary — serve, do not lead with).
// No team page and no team features anywhere: every solution here is one
// person organising their own day.

export function SolutionsPage() {
  return (
    <PageShell
      title="Solutions"
      description="axis. for one person: solo work, freelancing, and study — the same calm board, shaped by what you are working on."
      heading="Solutions"
    >
      <Lede>
        {BRAND_NAME} is one board for one person. The work changes — a job, several clients, a degree — but the loop does not: capture
        what comes in, sort it by what is important versus merely urgent, and focus on one next action.
      </Lede>
      <p>Three kinds of day fit that loop well:</p>
      <ul>
        <li>
          <Link to="/solutions/solo">Solo work</Link> — one person getting their own work done, without a manager setting priorities
          for them.
        </li>
        <li>
          <Link to="/solutions/freelancers">Freelancing</Link> — several clients at once, repeating admin per client, and nothing
          dropped between them.
        </li>
        <li>
          <Link to="/solutions/students">Study</Link> — coursework and long deadlines, where the important work is the work with no
          daily urgency.
        </li>
      </ul>
      <p>
        There is deliberately no page here for teams. {BRAND_NAME} has no sharing, no assignment, and no team billing, so it would be
        dishonest to market to a team lead. If your day is a shared board, this is not the tool for it.
      </p>
      <LoopLine />
      <CtaRow />
    </PageShell>
  );
}

export function SoloPage() {
  return (
    <PageShell
      title="For solo work"
      description="axis. for one person getting their own work done: capture, sort, focus."
      heading="For solo work"
    >
      <Lede>
        You work mostly alone, and nobody sets your priorities for you. The day gets decided by the loudest input — the newest message,
        the nearest deadline — while the important work that is not urgent yet keeps slipping to tomorrow.
      </Lede>
      <h2>How the loop helps</h2>
      <p>
        <strong>Capture first, decide later.</strong> Anything that crosses your mind goes into the{' '}
        <Link to="/features/inbox">Inbox</Link> in seconds, with no filing up front. The point is that the thought is caught, not that
        it is organised yet.
      </p>
      <p>
        <strong>Sort by what matters.</strong> On the <Link to="/features/board">board</Link> and in the{' '}
        <Link to="/features/matrix-focus">Eisenhower matrix</Link>, work is sorted by important versus urgent — four quadrants you can
        see at a glance. Important-but-not-urgent work (planning, writing, preparation) gets a place before it becomes a crisis.
      </p>
      <p>
        <strong>Focus on one thing.</strong> <Link to="/features/matrix-focus">Focus</Link> puts a single next action in front of you,
        with a plain reason why it is next, until it is done. Then the next one.
      </p>
      <p>
        <strong>Keep it together.</strong> Related work groups under <Link to="/features/projects">projects</Link> — for example, the
        fictional demo workspace keeps Garden Renovation, Book Club, Language Practice, and Home Studio apart without mixing them — and
        repeating work <Link to="/features/recurrence">recurs on schedule</Link> with an end date you set, so it does not need to be
        re-entered by hand.
      </p>
      <p>
        When the day is over, your work is still yours: <Link to="/features/export">export it as Markdown or JSON</Link>, in full, and
        delete what you no longer need. Export and delete are never gated behind payment.
      </p>
      <NotForYou
        items={[
          'No shared boards, assignment, or collaboration — there is nobody else on your board.',
          'No calendar time-blocking and no automatic scheduling: the board shows what matters, it does not lay out your day for you.',
          'No native mobile app — it is a web app with an offline shell you can install, not a phone app.',
          'No reminders that reach you when the app is closed — reminders work while the app is open.',
        ]}
      />
      <LoopLine />
      <CtaRow />
    </PageShell>
  );
}

export function FreelancersPage() {
  return (
    <PageShell
      title="For freelancers"
      description="axis. for freelancers: one project per client, recurring work that spawns itself, and export for your records."
      heading="For freelancers"
    >
      <Lede>
        You carry three to eight clients at once, and your income depends directly on not dropping a thread. Client work and business
        admin — invoices, follow-ups, proposals — live in different places, and repeating admin has to be remembered rather than
        scheduled.
      </Lede>
      <h2>How the loop helps</h2>
      <p>
        <strong>One project per client.</strong> <Link to="/features/projects">Projects</Link> keep each engagement separate, with
        sections inside each project, and the <Link to="/features/board">board</Link> shows one project at a time — so a thread for one
        client never hides inside another client&apos;s list.
      </p>
      <p>
        <strong>Repeating work schedules itself.</strong> Weekly invoicing, monthly check-ins, and other repeating admin{' '}
        <Link to="/features/recurrence">recur on schedule</Link> and spawn their next instance when the current one is done, with an end
        date for work that stops — for example, when an engagement ends.
      </p>
      <p>
        <strong>Decide what matters across clients.</strong> The <Link to="/features/matrix-focus">Eisenhower matrix</Link> sorts by
        important versus urgent, so a quiet piece of preparation for a big client is visible before the loud, small request from another
        one takes the day. <Link to="/features/matrix-focus">Focus</Link> then puts one next action in front of you, with a plain reason
        why it is next.
      </p>
      <p>
        <strong>Records you can hand over.</strong> <Link to="/features/export">Export your work as Markdown or JSON</Link>, in full,
        for your own records — and when an engagement ends, delete the project. Export and delete are never gated behind payment.
      </p>
      <p>
        The price, when it becomes final, is flat for one person — one price, however many clients. There is no per-client or per-seat
        multiplication, because there are no seats: the board is yours alone. See the{' '}
        <Link to="/pricing">proposed pricing</Link>, which is a proposal, not final terms.
      </p>
      <NotForYou
        items={[
          'No invoicing and no time tracking — the board holds the work, not the bill.',
          'No client sharing: there is no way to show a client your board, so progress is something you export and send yourself.',
          'No calendar time-blocking and no automatic scheduling.',
          'No native mobile app — it is a web app with an offline shell you can install, not a phone app.',
        ]}
      />
      <LoopLine />
      <CtaRow />
    </PageShell>
  );
}

export function StudentsPage() {
  return (
    <PageShell
      title="For students"
      description="axis. for students: coursework as projects, study as recurring tasks, and one clear next step."
      heading="For students"
    >
      <Lede>
        A thesis, papers, applications, and teaching or admin run in parallel over months. The deadlines are long, so the important work
        has no daily urgency — which means it is always deferrable, until it is suddenly late.
      </Lede>
      <p>
        Honest context first: students are price-sensitive, and excellent free options exist — free list apps and generous free tiers of
        other tools cover a real term&apos;s workload. {BRAND_NAME} is not pitched as the cheapest option, and it is not the reason to
        leave a free tool that already works for you. What it offers instead is a prioritisation spine that free lists do not have: the
        important-but-not-urgent work stays visible every day, not just when a deadline appears.
      </p>
      <h2>How the loop helps</h2>
      <p>
        <strong>Coursework as projects.</strong> Each course, paper, or application is a{' '}
        <Link to="/features/projects">project</Link>, with sections inside it, so a term&apos;s work stays separate instead of collapsing
        into one long list.
      </p>
      <p>
        <strong>Study as a habit, not a reminder to remember.</strong> Regular study sessions{' '}
        <Link to="/features/recurrence">recur on schedule</Link>, with an end date at the end of term, so the rhythm is set once
        instead of re-entered every week.
      </p>
      <p>
        <strong>Decide before the deadline decides.</strong> The <Link to="/features/matrix-focus">Eisenhower matrix</Link> makes
        important-but-not-urgent work visible daily — the reading, the draft, the application — and{' '}
        <Link to="/features/matrix-focus">Focus</Link> puts one next step in front of you, with a plain reason why it is next.
      </p>
      <p>
        <strong>Capture everything, file nothing yet.</strong> Anything that comes up — a reference to chase, a form to send — goes into
        the <Link to="/features/inbox">Inbox</Link> in seconds and is promoted to the board when you decide where it belongs.
      </p>
      <p>
        The free tier is meant to cover a real term&apos;s workload: the proposed caps are 5 projects and 200 active tasks, and they are a
        proposal, not yet enforced — see the <Link to="/pricing">proposed pricing</Link>. Export and delete are free forever, so your
        notes and lists leave with you whenever you want them.
      </p>
      <NotForYou
        items={[
          'No calendar time-blocking, class schedules, or grade tracking — the board holds tasks, not a timetable.',
          'No shared boards or group-project features: coursework shared with classmates stays wherever you already share it.',
          'No native mobile app — it is a web app with an offline shell you can install, not a phone app.',
          'No reminders that reach you when the app is closed — reminders work while the app is open.',
        ]}
      />
      <LoopLine />
      <CtaRow />
    </PageShell>
  );
}
