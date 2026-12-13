// Historical Phase 4 module/barrel, retained for provenance. Not imported by the OD-61 route tree.
// Current route source: App.tsx; current guide: pages/how-it-works.tsx. Do not wire legacy routes back in.
import { Link } from 'react-router-dom';
import { APP_URL, BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// Getting started (Phase 5, D-99): accounts now exist in the app, so the
// page leads with "Create an account" linking to the app URL instead of
// the old "no public sign-up yet" claim. The wording stays honest about
// the product state: accounts can be created in the app; pricing and
// billing remain a proposal (D-69), and the interactive demo is still the
// way to try the product without an account.

export function GettingStartedPage() {
  return (
    <PageShell
      title="Getting started"
      description="Start with axis. in minutes: create an account, capture your first task, sort it, and focus on one next step."
      heading="Getting started"
    >
      <Lede>
        The shortest path into {BRAND_NAME} takes a few minutes, create an account, capture your first task, sort it, and focus on
        one next step.
      </Lede>

      <h2>Create your account</h2>
      <p>
        <a href={APP_URL}>Create an account in the app</a>, sign in with email or Google, and your workspace is yours from the first
        capture. Creating an account is free. Free is $0 forever, Pro is $6 a month or $48 a year with a 14-day trial, and billing
        is not switched on yet, so no payment is taken, see <Link to="/pricing">Pricing</Link>.
      </p>
      <p>
        If you would rather try the product before creating an account, the <Link to="/demo">interactive demo</Link> is still there: the
        fictional example workspace (Garden Renovation, Book Club, Language Practice, Home Studio) running in your browser, with no
        account and nothing you type leaving your browser. The steps below are the same steps in the demo.
      </p>

      <h2>The loop, step by step</h2>
      <ol>
        <li>
          <strong>Capture one thing.</strong> Open the app and put the first thing on your mind into the{' '}
          <Link to="/features/inbox">Inbox</Link>. Do not file it, do not prioritise it yet, just catch it. Capture takes seconds;
          that is the point.
        </li>
        <li>
          <strong>Promote it to the board.</strong> When you decide where it belongs, move it from the Inbox onto the{' '}
          <Link to="/features/board">board</Link>. In the demo, try the Garden Renovation project: it already has tasks in it, so you
          can see how a project holds related work apart from everything else.
        </li>
        <li>
          <strong>Sort it by important versus urgent.</strong> Open the <Link to="/features/matrix-focus">Eisenhower matrix</Link> and
          place the task in one of four quadrants: Do now, Plan, Simplify, Reconsider. The question is not how loud the task is. It is
          whether it matters. Priority is always shown as a label with its colour, never as colour alone.
        </li>
        <li>
          <strong>Focus on one next action.</strong> Open <Link to="/features/matrix-focus">Focus</Link>. One task is put in front of
          you, with a plain reason why it is next. Do that one, then come back for the next.
        </li>
        <li>
          <strong>Make it repeat, if it repeats.</strong> If the task comes back every week, set it to{' '}
          <Link to="/features/recurrence">recur</Link>. It spawns its next instance when the current one is done, and you can give it
          an end date.
        </li>
        <li>
          <strong>Take your data with you.</strong> At any point, <Link to="/features/export">export your work as Markdown or JSON</Link>.
          Export is free forever and never gated, try it in the demo and see exactly what leaves with you.
        </li>
      </ol>

      <h2>After your first session</h2>
      <p>
        That is the whole loop, and there is nothing hidden behind it: no second app to install, no settings maze to get through first.
        A new account opens on the same steps, capture, sort, focus, with a short getting-started checklist on the board until each
        step is done. The <Link to="/tour">guided tour</Link> walks the loop one screen at a time if you would rather watch than click.
      </p>
      <p>
        If you have a question the demo does not answer, the <Link to="/faq">frequently asked questions</Link> cover price, data,
        sign-in, offline use, and what the app does not do.
      </p>
      <CtaRow />
    </PageShell>
  );
}
