import { Link } from 'react-router-dom';
import { BRAND_NAME } from '../brand.js';
import { CtaRow, Lede, PageShell } from './shared.js';

// Getting started — honest about the state of things: public sign-up is
// not open yet (the customer platform is Phase 5). What a visitor CAN do
// now is the interactive demo; the loop is explained as numbered steps
// with links to the feature pages and the demo. No "create your account"
// step that implies live sign-up.

export function GettingStartedPage() {
  return (
    <PageShell
      title="Getting started"
      description="Start with axis. in minutes: capture your first task, sort it, and focus on one next step."
      heading="Getting started"
    >
      <Lede>
        The shortest path into {BRAND_NAME} takes a few minutes — and it starts in the demo, because there is no public sign-up yet.
      </Lede>

      <h2>First, the honest part</h2>
      <p>
        Public sign-up is not open. {BRAND_NAME} is a personal app that is being turned into a commercial product, and the customer
        platform that would let you create an account is the next phase of work, not something that exists today. So there is no
        &ldquo;create your account&rdquo; step on this page, and nothing here will ask you for an email address.
      </p>
      <p>
        What you <em>can</em> do right now is the <Link to="/demo">interactive demo</Link>: the fictional example workspace (Garden
        Renovation, Book Club, Language Practice, Home Studio) running in your browser, with no account and nothing you type leaving
        your browser. The steps below are the same steps in the demo.
      </p>

      <h2>The loop, step by step</h2>
      <ol>
        <li>
          <strong>Capture one thing.</strong> Open the demo and put the first thing on your mind into the{' '}
          <Link to="/features/inbox">Inbox</Link>. Do not file it, do not prioritise it yet — just catch it. Capture takes seconds;
          that is the point.
        </li>
        <li>
          <strong>Promote it to the board.</strong> When you decide where it belongs, move it from the Inbox onto the{' '}
          <Link to="/features/board">board</Link>. In the demo, try the Garden Renovation project: it already has tasks in it, so you
          can see how a project holds related work apart from everything else.
        </li>
        <li>
          <strong>Sort it by important versus urgent.</strong> Open the <Link to="/features/matrix-focus">Eisenhower matrix</Link> and
          place the task in one of four quadrants: Do now, Plan, Simplify, Reconsider. The question is not how loud the task is — it is
          whether it matters. Priority is always shown as a label with its colour, never as colour alone.
        </li>
        <li>
          <strong>Focus on one next action.</strong> Open <Link to="/features/matrix-focus">Focus</Link>. One task is put in front of
          you, with a plain reason why it is next. Do that one, then come back for the next.
        </li>
        <li>
          <strong>Make it repeat, if it repeats.</strong> If the task comes back every week, set it to{' '}
          <Link to="/features/recurrence">recur</Link> — it spawns its next instance when the current one is done, and you can give it
          an end date.
        </li>
        <li>
          <strong>Take your data with you.</strong> At any point, <Link to="/features/export">export your work as Markdown or JSON</Link>.
          Export is free forever and never gated — try it in the demo and see exactly what leaves with you.
        </li>
      </ol>

      <h2>After the demo</h2>
      <p>
        That is the whole loop, and there is nothing hidden behind it: no second app to install, no settings maze to get through first.
        When public sign-up opens, the same steps will be the first-run experience — capture, sort, focus — with the same board. Until
        then, the demo is the product as it stands, and the <Link to="/tour">guided tour</Link> walks the loop one screen at a time if
        you would rather watch than click.
      </p>
      <p>
        If you have a question the demo does not answer, the <Link to="/faq">frequently asked questions</Link> cover price, data,
        sign-in, offline use, and what the app does not do.
      </p>
      <CtaRow />
    </PageShell>
  );
}
