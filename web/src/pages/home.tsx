// Home page (Phase 4, agent A). Extends the foundation hero — the hero,
// kicker, lede and CTAs are unchanged (D-66: primary CTA is "Try the
// interactive demo", no sign-up CTA until Phase 5). Adds the how-it-works
// loop, feature highlights, the honest-limits section, and the
// proposed-pricing pointer.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL, BRAND_NAME, HONEST_LIMITS_LINE, VALUE_PROPOSITION } from '../brand.js';
import { Shot } from './shared.js';

const HIGHLIGHTS: Array<{ to: string; title: string; line: string }> = [
  { to: '/features/inbox', title: 'Inbox', line: 'Capture anything in seconds, with no filing up front.' },
  { to: '/features/board', title: 'Board', line: 'One board, five columns, ordered by you.' },
  { to: '/features/matrix-focus', title: 'Matrix and Focus', line: 'Sort by important versus urgent, then do one thing.' },
  { to: '/features/projects', title: 'Projects', line: 'Group related work, with sections inside each project.' },
  { to: '/features/recurrence', title: 'Recurrence', line: 'Repeating work spawns its next instance on its own.' },
  { to: '/features/search', title: 'Search', line: 'Find any task or project with the command palette.' },
  { to: '/features/export', title: 'Export', line: 'Take your data out as Markdown or JSON, in full.' },
  { to: '/features/sign-in', title: 'Sign in', line: 'Local mode with no account, or cloud mode that syncs.' },
];

export function HomePage() {
  return (
    <article className="page page-home">
      <Seo title="Home" description={VALUE_PROPOSITION} />
      <p className="home-kicker">{BRAND_NAME}</p>
      <h1>Work with direction</h1>
      <p className="home-lede">{VALUE_PROPOSITION}</p>
      <p className="home-actions">
        <Link className="button primary home-cta" to="/demo">
          Try the interactive demo
        </Link>
        <Link className="button" to="/tour">
          Take the tour
        </Link>
      </p>

      <Shot
        src="/media/01-board.png"
        alt="The Axis board in the app: a sidebar with Board, Inbox, Projects and Focus, a row of four priority counts, and five columns from Backlog to Done holding tasks with project and priority labels"
        caption="The board, as it actually looks. Demo data, not a mock-up."
        width={1440}
        height={1165}
      />

      <section className="home-section" aria-labelledby="how-it-works">
        <h2 id="how-it-works">How it works</h2>
        <ol className="home-loop">
          <li>
            <strong>Capture.</strong> Anything that crosses your mind goes into the Inbox in seconds — no filing, no deciding
            yet. <Link to="/features/inbox">How the Inbox works</Link>
          </li>
          <li>
            <strong>Sort.</strong> The board sorts work by what is important versus merely urgent, in four quadrants you can see
            at a glance. <Link to="/features/matrix-focus">How the matrix works</Link>
          </li>
          <li>
            <strong>Focus.</strong> One next action, in front of you, until it is done — with the reason it was picked shown next
            to it. <Link to="/features/matrix-focus">How Focus works</Link>
          </li>
        </ol>
        <p>
          That is the whole loop. Projects group related work, recurrence keeps repeating work going, search finds anything, and
          export takes your data out whenever you want it.
        </p>
      </section>

      <section className="home-section" aria-labelledby="features-at-a-glance">
        <h2 id="features-at-a-glance">Features at a glance</h2>
        <div className="feature-grid">
          {HIGHLIGHTS.map((c) => (
            <section className="feature-card" key={c.to} aria-labelledby={`home-${c.title.replace(/\s+/g, '-').toLowerCase()}`}>
              <h3 id={`home-${c.title.replace(/\s+/g, '-').toLowerCase()}`}>
                <Link to={c.to}>{c.title}</Link>
              </h3>
              <p>{c.line}</p>
            </section>
          ))}
        </div>
        <p>
          <Link to="/features">All features</Link>
        </p>
      </section>

      <section className="home-section" aria-labelledby="home-look">
        <h2 id="home-look">What it looks like</h2>
        <div className="shot-row">
          <Shot
            src="/media/02-projects.png"
            alt="The projects list in the app, each project showing its progress and next task"
            caption="Projects group related work."
            width={1440}
            height={1000}
          />
          <Shot
            src="/media/03-project-workspace.png"
            alt="A project's own page in the app: a header with its description, task completion and in-progress counts, the work broken into sections, and a side panel for status, objective, target date and links"
            caption="A project opens into its own workspace."
            width={1440}
            height={1000}
          />
          <Shot
            src="/media/04-task-drawer.png"
            alt="A task opened in the detail drawer, with project, status, importance and urgency, dates, checklist and links"
            caption="Every task opens into its own details."
            width={1440}
            height={1000}
          />
        </div>
        <div className="shot-phone">
          <div>
            <h3>On a phone</h3>
            <p>One column at a time, with a switcher to move between them.</p>
          </div>
          <Shot
            src="/media/06-mobile-board.png"
            alt="The board on a phone, one column at a time with a column switcher"
            caption="The board on a phone."
            width={390}
            height={844}
          />
        </div>
      </section>

      <section className="home-section limits-box" aria-labelledby="home-limits">
        <h2 id="home-limits">What it does not do</h2>
        <p>{HONEST_LIMITS_LINE}</p>
        <p>
          Reminders work inside the app only — there are no push reminders. There is no way to share a board or assign work to
          someone else, and no calendar time-blocking. What the app does, it does for one person and their day.
        </p>
      </section>

      <section className="home-section" aria-labelledby="home-pricing">
        <h2 id="home-pricing">Pricing</h2>
        <p>
          Pricing is proposed, not final, and no payment is taken. See <Link to="/pricing">proposed pricing</Link> for the
          proposal as it stands.
        </p>
      </section>

      <p className="page-scope">
        {BRAND_NAME} is a personal task board for one person, built to be calm and fast. You can{' '}
        <a href={APP_URL}>create an account or sign in</a> in the app, or try the demo on this site — it
        runs on fictional example data, and nothing you type into it leaves your browser. Pricing shown anywhere on this site is a proposal,
        not a final price.
      </p>
    </article>
  );
}
