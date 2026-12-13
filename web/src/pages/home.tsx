// OD-61 / Part 63: approved product-first home. No live workspace data.
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';
import { routeHead } from '../route-head.js';
import '../styles/home.css';

const HEAD = routeHead('/');

// The persisted site theme is independent of OS preference. CSS chooses the
// matching generated plate, including in static/JS-off markup. Both variants
// have the same intrinsic size, so changing theme cannot shift the layout.
function Plate({ name, alt = '', eager = false }: { name: 'board-study' | 'capture' | 'projects'; alt?: string; eager?: boolean }) {
  return <span className="home-plate">
    <img className="home-art-light" src={`/art/figures/${name}.svg`} alt={alt} width={520} height={340} loading={eager ? 'eager' : 'lazy'} />
    <img className="home-art-dark" src={`/art/figures/dark/${name}.svg`} alt={alt} width={520} height={340} loading={eager ? 'eager' : 'lazy'} />
  </span>;
}

function Actions() {
  return <div className="home-actions">
    <a className="ed-button ed-button--solid" href={APP_URL}>Start free</a>
    <Link className="ed-button" to="/demo">Try the demo</Link>
  </div>;
}

function MatrixFigure() {
  return <div className="home-diagram" aria-hidden="true">
    <span className="home-diagram-label">Priority / example</span>
    <div className="home-quadrants">
      <span><b>Do now</b><small>Important · urgent</small></span>
      <span><b>Plan</b><small>Important · not urgent</small></span>
      <span><b>Simplify</b><small>Not important · urgent</small></span>
      <span><b>Reconsider</b><small>Neither</small></span>
    </div>
    <span className="home-diagram-note">Unclassified work can stay unclassified.</span>
  </div>;
}

function FocusFigure() {
  return <div className="home-diagram" aria-hidden="true">
    <span className="home-diagram-label">Focus / example</span>
    <div className="home-focus-example"><span>01 / Suggested next</span><b>Review the irrigation layout</b><small>Important · deadline today</small></div>
    <div className="home-watch-example"><b>Date watch</b><small>Confirm planting plan · expected tomorrow</small></div>
  </div>;
}

export function HomePage() {
  return <div className="ed axis-home">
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
          <div className="home-plate-top"><span className="home-eyebrow">01 / The board</span><span className="home-small">Example workspace</span></div>
          <Plate name="board-study" alt="Three example tasks in To do, In progress and Waiting. The full workflow also includes Backlog and Done." eager />
          <figcaption>A detail of the five-column workflow. Illustration, not a live workspace.</figcaption>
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
          <article><div className="home-loop-title"><span className="home-eyebrow">01</span><h3>Capture</h3></div><div className="home-loop-art"><Plate name="capture" /></div><p>One title is enough. Leave the decisions for later.</p><Link className="home-link" to="/features/inbox">Explore capture</Link></article>
          <article><div className="home-loop-title"><span className="home-eyebrow">02</span><h3>Sort</h3></div><div className="home-loop-art"><MatrixFigure /></div><p>Importance and urgency are separate. Change your view, not your task. Unclassified work can stay unclassified.</p><Link className="home-link" to="/features/matrix-focus">Explore sort</Link></article>
          <article><div className="home-loop-title"><span className="home-eyebrow">03</span><h3>Focus</h3></div><div className="home-loop-art"><FocusFigure /></div><p>Up to three actionable recommendations, each with a reason. Expected dates and deadlines have separate meaning; Date watch stays separate.</p><Link className="home-link" to="/features/matrix-focus">Explore focus</Link></article>
        </div>
      </div>
    </section>
    <section className="home-section">
      <div className="ed-wrap">
        <p className="home-eyebrow">The whole workspace</p><h2>Keep context with the work.</h2>
        <div className="home-split">
          <div className="home-figure-panel"><Plate name="projects" /></div>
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
          <article><h3>In this browser</h3><p>Local mode needs no account. Workspace data stays in browser storage. Export a backup before clearing that storage.</p><Link className="home-link" to="/features/local-mode">Read about local mode</Link></article>
          <article><h3>With an account</h3><p>Sign in for a private cloud workspace. Sync and recovery depend on service availability. Export is available on any plan.</p><Link className="home-link" to="/security">Read about security</Link></article>
        </div>
        <aside className="home-limit"><strong>Know the boundary.</strong><p>No shared workspaces, team billing, automatic scheduling, calendar time-blocking, native mobile app or background reminders. Five workflow columns are fixed.</p></aside>
      </div>
    </section>
    <section className="home-section home-close">
      <div className="ed-wrap"><p className="home-eyebrow">Try it</p><h2>Start with a single task.</h2><p className="home-lede">Explore fictional work in the demo, or open your own workspace on Free.</p><Actions /></div>
    </section>
  </div>;
}
