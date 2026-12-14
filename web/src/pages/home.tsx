// Verdant product-first homepage. Verified captures + Pack 03/06 visual craft; zero invented claims.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';
import { routeHead } from '../route-head.js';
import '../styles/home.css';

const HEAD = routeHead('/');

function FeatureArt({ name, alt = '' }: { name: 'inbox' | 'projects' | 'local-mode' | 'account'; alt?: string }) {
  return (
    <span className="home-verdant-art" aria-hidden={alt ? undefined : 'true'}>
      <img className="home-art-light" src={`/verdant/feature/light/${name}.svg`} alt={alt} width={220} height={152} loading="lazy" decoding="async" />
      <img className="home-art-dark" src={`/verdant/feature/dark/${name}.svg`} alt={alt} width={220} height={152} loading="lazy" decoding="async" />
    </span>
  );
}

function Actions() {
  return (
    <div className="home-actions">
      <a className="ed-button ed-button--solid" href={APP_URL}>Start free</a>
      <Link className="ed-button" to="/demo">Try the demo</Link>
    </div>
  );
}

function MatrixFigure() {
  return (
    <div className="home-diagram" aria-hidden="true">
      <span className="home-diagram-label">Priority / example</span>
      <div className="home-quadrants">
        <span className="hq-q1"><b>Do now</b><small>Important · urgent</small></span>
        <span className="hq-q2"><b>Plan</b><small>Important · not urgent</small></span>
        <span className="hq-q3"><b>Simplify</b><small>Not important · urgent</small></span>
        <span className="hq-q4"><b>Reconsider</b><small>Neither</small></span>
      </div>
      <span className="home-diagram-note">Unclassified work can stay unclassified.</span>
    </div>
  );
}

function FocusFigure() {
  return (
    <div className="home-diagram" aria-hidden="true">
      <span className="home-diagram-label">Focus / example</span>
      <div className="home-focus-example"><span>01 / Suggested next</span><b>Review the irrigation layout</b><small>Important · deadline today</small></div>
      <div className="home-watch-example"><b>Date watch</b><small>Confirm planting plan · expected tomorrow</small></div>
    </div>
  );
}

export function HomePage() {
  return (
    <div className="ed axis-home">
      <Seo title={HEAD.title} description={HEAD.description} />
      <section className="home-hero">
        <div className="ed-wrap home-hero-grid">
          <div className="home-copy">
            <p className="home-eyebrow">A personal task board</p>
            <h1>Know what to do next.</h1>
            <p className="home-lede">Capture what is on your mind. Sort by importance and urgency. Choose the next thing to do, with a reason.</p>
            <Actions />
            <p className="home-small home-trust">Free plan · No account needed for local mode</p>
          </div>
          <figure className="home-hero-figure">
            <div className="home-plate-top"><span className="home-eyebrow">01 / The board</span><span className="home-small">Local sample workspace</span></div>
            <div className="home-product-shot">
              <img
                src="/media/01-board.png"
                alt="Axis workspace board showing Backlog, To do, In progress, Waiting and Done lanes with priority filters."
                width={1440}
                height={900}
                loading="eager"
                decoding="async"
              />
            </div>
            <figcaption>Five-column workflow with priority filtering. Captured from the local sample workspace.</figcaption>
          </figure>
        </div>
      </section>
      <dl className="ed-wrap home-facts">
        <div><dt>5 projects / 200 tasks</dt><dd>Free plan, active tasks</dd></div>
        <div><dt>One workspace</dt><dd>One identity for each task</dd></div>
        <div><dt>Export on any plan</dt><dd>JSON or Markdown</dd></div>
      </dl>
      <section className="home-section">
        <div className="ed-wrap">
          <p className="home-eyebrow">The working loop</p><h2>From a thought to a next move.</h2>
          <div className="home-loop">
            <article>
              <div className="home-loop-title"><span className="home-eyebrow">01</span><h3>Capture</h3></div>
              <div className="home-loop-art"><FeatureArt name="inbox" /></div>
              <p>One title is enough. Leave the decisions for later.</p>
              <Link className="home-link" to="/features/inbox">Explore capture</Link>
            </article>
            <article>
              <div className="home-loop-title"><span className="home-eyebrow">02</span><h3>Sort</h3></div>
              <div className="home-loop-art"><MatrixFigure /></div>
              <p>Importance and urgency are separate. Change your view, not your task. Unclassified work can stay unclassified.</p>
              <Link className="home-link" to="/features/matrix-focus">Explore sort</Link>
            </article>
            <article>
              <div className="home-loop-title"><span className="home-eyebrow">03</span><h3>Focus</h3></div>
              <div className="home-loop-art"><FocusFigure /></div>
              <p>Up to three actionable recommendations, each with a reason. Expected dates and deadlines have separate meaning; Date watch stays separate.</p>
              <Link className="home-link" to="/features/matrix-focus">Explore focus</Link>
            </article>
          </div>
        </div>
      </section>
      <section className="home-section">
        <div className="ed-wrap">
          <p className="home-eyebrow">The whole workspace</p><h2>Keep context with the work.</h2>
          <div className="home-split">
            <div className="home-figure-panel">
              <img
                src="/media/02-projects.png"
                alt="Axis projects portfolio showing active projects, completion progress, and expected dates."
                width={1440}
                height={900}
                loading="eager"
                className="home-panel-shot"
              />
            </div>
            <div className="home-ledger">
              <div><h3>Projects and goals</h3><p>Group work by project and link it to outcomes and milestones. Progress is counted from the work.</p></div>
              <div><h3>Recurring work</h3><p>Complete a repeating task and its next instance is created, until its recurrence ends.</p></div>
              <div><h3>Responsibility</h3><p>Record owners and the next move. This is tracking, not shared accounts or automatic agent execution.</p></div>
              <Link className="home-link" to="/features">See all nine features</Link>
            </div>
          </div>
        </div>
      </section>
      <section className="home-section">
        <div className="ed-wrap">
          <p className="home-eyebrow">Two ways to use Axis</p><h2>Your work stays yours.</h2>
          <div className="home-two">
            <article>
              <FeatureArt name="local-mode" />
              <h3>In this browser</h3>
              <p>Local mode needs no account. Workspace data stays in browser storage. Export a backup before clearing that storage.</p>
              <Link className="home-link" to="/features/local-mode">Read about local mode</Link>
            </article>
            <article>
              <FeatureArt name="account" />
              <h3>With an account</h3>
              <p>Sign in for a private cloud workspace. Sync and recovery depend on service availability. Export is available on any plan.</p>
              <Link className="home-link" to="/security">Read about security</Link>
            </article>
          </div>
          <aside className="home-limit"><strong>Know the boundary.</strong><p>No shared workspaces, team billing, automatic scheduling, calendar time-blocking, native mobile app or background reminders. Five workflow columns are fixed.</p></aside>
        </div>
      </section>
      <section className="home-section home-close">
        <div className="ed-wrap home-close-inner">
          <div className="home-close-copy">
            <p className="home-eyebrow">Try it</p>
            <h2>Start with a single task.</h2>
            <p className="home-lede">Explore fictional work in the demo, or open your own workspace on Free.</p>
            <Actions />
          </div>
          <div className="home-close-seed" aria-hidden="true">
            <img src="/verdant/seed/dark/seed-welcome.svg" alt="" width={112} height={112} loading="lazy" decoding="async" />
          </div>
        </div>
      </section>
    </div>
  );
}
