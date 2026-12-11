// Home. The front door.
//
// Copy is the copy lane's, delivered as web/src/content/home.md and kept
// word for word: the voice guide in web/src/content/voice-guide.md is the
// house voice for the whole site. The structure around it is the editorial
// layer: a display line, a fact strip, one plate of the real board, five
// numbered sections, and a close.
//
// Every claim here is true of the shipped app on main: five fixed columns,
// the Eisenhower matrix, Focus returning the top three with a reason each,
// projects with sections, recurrence, the Waiting lane, search on Ctrl or
// Cmd K, JSON and Markdown export, local mode with no account, cloud sync
// when signed in.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';
import { Reveal, Stagger } from '../motion/index.js';
import { markSrc } from './section-mark.js';
import { routeHead } from '../route-head.js';

const FACTS: Array<{ term: string; line: string }> = [
  { term: 'Free plan', line: '5 projects and 200 active tasks, with the whole loop included.' },
  { term: 'No account needed', line: 'Local mode keeps the workspace in this browser, and nothing leaves the machine.' },
  { term: 'Export, never gated', line: 'Everything out as JSON or Markdown, on any plan, whenever you ask.' },
];

const MOVES: Array<{ name: string; body: string; to: string; link: string }> = [
  {
    name: 'Capture',
    body: 'Type a title, press Enter. It lands in the Inbox with no project, no date, no decision. Capture is the one moment that must never cost you a form.',
    to: '/features/inbox',
    link: 'The Inbox',
  },
  {
    name: 'Sort',
    body: 'The board has five columns: Backlog, To do, In progress, Waiting, Done. The matrix sorts the same tasks by importance and urgency, in four quadrants you can read at a glance. A task keeps one identity wherever you look at it.',
    to: '/features/matrix-focus',
    link: 'The matrix',
  },
  {
    name: 'Focus',
    body: 'Focus puts the three tasks that most deserve today in front of you, each with a plain reason: overdue by two days, due today, pinned by you. Start at the top. When it is done, the next one is already there.',
    to: '/features/matrix-focus',
    link: 'How Focus picks',
  },
];

const REST: Array<{ name: string; line: string; to: string }> = [
  {
    name: 'Projects',
    line: 'Related work in one place, with sections inside each project.',
    to: '/features/projects',
  },
  {
    name: 'Recurrence',
    line: 'Repeating tasks spawn their own next instance, so the weekly thing stays weekly without being retyped.',
    to: '/features/recurrence',
  },
  {
    name: 'Waiting',
    line: 'What is blocked sits in its own column, out of the way of what is not.',
    to: '/features/board',
  },
  {
    name: 'Search',
    line: 'Every title, description, checklist item, link and project name, on Ctrl or Cmd K.',
    to: '/features/search',
  },
  {
    name: 'Export',
    line: 'JSON or Markdown, in full, at any plan. Your work is not a hostage.',
    to: '/features/export',
  },
];

const LIMITS: Array<{ what: string; line: string }> = [
  { what: 'Teams', line: 'No sharing, no assigning work to someone else, no team billing.' },
  { what: 'Scheduling', line: 'No calendar time-blocking, no automatic scheduling, no integrations.' },
  { what: 'Mobile', line: 'No native app. Axis runs in a browser tab, which is the whole install.' },
  { what: 'Reminders', line: 'They appear while the app is open, not when it is closed.' },
  { what: 'Columns', line: 'Five, fixed. A board that lets you design columns is a board you spend the morning designing.' },
];

const HEAD = routeHead('/');

export function HomePage() {
  return (
    <div className="ed">
      {/* The head tags come from the route table, which is generated from
          web/src/content/home.md and is what the build writes into the
          prerendered file. The page does not keep a second copy: the last one
          drifted and the tab said something the crawler did not. */}
      <Seo title={HEAD.title} description={HEAD.description} />

      <section className="ed-hero">
        <div className="ed-wrap">
          <div className="ed-hero-grid">
            <div>
              <p className="ed-eyebrow">A task board for one person</p>
              {/* No hard breaks: at 1440 they left the word "and" alone on its
                  own line. The display is set with text-wrap: balance, so it
                  breaks where the measure is even instead of where a tag says. */}
              <h1 className="ed-display">A list holds everything and decides nothing.</h1>
            </div>
            <div className="ed-hero-side">
              <p>
                Capture anything in a second. Sort it by what is important, not what is loudest. Then work on one thing, with the
                reason it was picked in front of you.
              </p>
              <div className="ed-actions">
                <a className="ed-button ed-button--solid" href={APP_URL}>
                  Start free
                </a>
                <Link className="ed-text-link" to="/demo">
                  Try the demo
                </Link>
              </div>
            </div>
          </div>

          <dl className="ed-facts">
            {FACTS.map((f) => (
              <div className="ed-fact" key={f.term}>
                <dt>{f.term}</dt>
                <dd>{f.line}</dd>
              </div>
            ))}
          </dl>
          <p className="ed-fact-line">
            One person, one board: no sharing, no assigning, no team billing.
          </p>

          <figure className="ed-plate">
            <div className="ed-plate-frame">
              <img
                src="/media/01-board.png"
                alt="The Axis board: a sidebar with Board, Inbox, Projects and Focus, a row of four priority counts, and five columns from Backlog to Done holding tasks with project and priority labels"
                width={1440}
                height={1165}
                loading="eager"
              />
            </div>
            <figcaption>
              <b>The board</b> Demo data from the app, not a mock-up
            </figcaption>
          </figure>
        </div>
      </section>

      <section className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc('A list holds everything and decides nothing.')} alt="" width={22} height={22} aria-hidden="true" />
              01
            </p>
            <div className="ed-section-body">
              <h2 className="ed-h2">A list holds everything and decides nothing.</h2>
              <div className="ed-body">
                <p>
                  That is the problem with every to-do app you have already tried. The work that shouts gets done; the work that
                  matters waits until it is on fire. By evening you have finished a lot of the wrong things, and the list is longer
                  than it was this morning.
                </p>
                <p>
                  Axis adds the part a list leaves out: the decision. Important and urgent are two separate switches, not one
                  priority field. So important, not urgent has somewhere to live before it becomes a crisis, and urgent, not
                  important is visible for what it is.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Reveal as="section" className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc('Three moves, repeated.')} alt="" width={22} height={22} aria-hidden="true" />
              02
            </p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Three moves, repeated.</h2>
              <Stagger className="ed-moves">
                {MOVES.map((m, i) => (
                  <div className="ed-move" key={m.name}>
                    <p className="ed-mono">{String(i + 1).padStart(2, '0')}</p>
                    <h3 className="ed-h3">{m.name}</h3>
                    <p className="ed-move-body">{m.body}</p>
                    <Link className="ed-text-link" to={m.to}>
                      {m.link}
                    </Link>
                  </div>
                ))}
              </Stagger>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal as="section" className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc('The rest of it.')} alt="" width={22} height={22} aria-hidden="true" />
              03
            </p>
            <div className="ed-section-body">
              <h2 className="ed-h2">The rest of it.</h2>
              <div className="ed-rows">
                {REST.map((r) => (
                  <Link className="ed-row" to={r.to} key={r.name}>
                    <span className="ed-row-name">{r.name}</span>
                    <span className="ed-row-line">{r.line}</span>
                  </Link>
                ))}
              </div>
              <p className="ed-linkrow">
                <Link className="ed-text-link" to="/features">
                  Every feature, one page each
                </Link>
              </p>
            </div>
          </div>
        </div>
      </Reveal>

      <Reveal as="section" className="ed-section">
        <div className="ed-wrap">
          <div className="ed-section-head">
            <p className="ed-num">
              <img className="ed-mark" src={markSrc('Where it runs.')} alt="" width={22} height={22} aria-hidden="true" />
              04
            </p>
            <div className="ed-section-body">
              <h2 className="ed-h2">Where it runs.</h2>
              <div className="ed-body">
                <p>
                  In a browser tab. That is the whole install. With no account, it keeps your workspace in that browser and nothing
                  leaves the machine. Sign in with Google or an email address and the same workspace syncs to your own private
                  space, so it is there on your next machine.
                </p>
                <p>Once it has loaded, it opens without a connection and keeps working, because the data is already on the device.</p>
              </div>
              <p className="ed-linkrow">
                <Link className="ed-text-link" to="/features/local-mode">
                  Local mode and cloud mode
                </Link>
              </p>
            </div>
          </div>
        </div>
      </Reveal>

      <div className="ed-wrap">
        <blockquote className="ed-quote">
          <p>If any of that is what you need, Axis is the wrong tool, and it is better to know now.</p>
          <cite>What it does not do</cite>
        </blockquote>
      </div>

      <section className="ed-limits ed-wrap">
        <p className="ed-num">
              <img className="ed-mark" src={markSrc('What it does not do.')} alt="" width={22} height={22} aria-hidden="true" />
              05
            </p>
        <div>
          <h2 className="ed-h2">What it does not do.</h2>
          <ul className="ed-limits-list">
            {LIMITS.map((l) => (
              <li key={l.what}>
                <b>{l.what}</b>
                <span>{l.line}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="ed-close">
        <div className="ed-wrap">
          <h2 className="ed-display">Try it before you decide.</h2>
          <p className="ed-lede">
            The demo runs in this page on fictional example data. Type into it, drag a card, complete something. No account, and
            nothing you type leaves your browser.
          </p>
          <div className="ed-actions">
            <Link className="ed-button ed-button--solid" to="/demo">
              Try the demo
            </Link>
            <a className="ed-text-link" href={APP_URL}>
              Start free
            </a>
          </div>
          <p className="ed-close-note">
            Free to use, no card. Pro is $6 a month or $48 a year, after a 14 day trial. <Link to="/pricing">Pricing</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
