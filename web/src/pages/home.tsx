// Axis 2.0 Marketing Homepage:
// Calm mineral architecture, real high-DPI product surfaces (light/dark + mobile),
// interactive Overwhelm vs. Runway comparator, persona journey router, and honest local-first architecture.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Seo } from '../Seo.js';
import { APP_URL } from '../brand.js';
import { routeHead } from '../route-head.js';
import '../styles/home.css';

const HEAD = routeHead('/');

const COMPARE_OVERWHELM = [
  { title: 'Review irrigation layout', meta: 'Due today · 2.5h', urgent: true },
  { title: 'Clean out garage shelves', meta: 'Backlog · no date', urgent: false },
  { title: 'Draft workshop outline', meta: 'Heavy 1–2d · due in 3d', urgent: true },
  { title: 'Compare paint swatches', meta: 'Backlog · next month', urgent: false },
  { title: 'Update reading list spreadsheet', meta: 'Backlog · 15m', urgent: false },
  { title: 'Prepare discussion notes', meta: 'Due tomorrow · 45m', urgent: true },
  { title: 'Research summer travel insurance', meta: 'Due in 24 days · 15m', urgent: false },
  { title: 'Archive 2025 receipts folder', meta: 'Backlog · 45m', urgent: false },
  { title: 'Read the next chapter', meta: 'Heavy 1–2d · due in 4d', urgent: true },
  { title: 'Fix porch door hinge', meta: 'Backlog · 30m', urgent: false },
  { title: 'Organize cable drawer', meta: 'Backlog · 15m', urgent: false },
  { title: 'Renew library membership', meta: 'Due in 19 days · 15m', urgent: false },
];

const COMPARE_RUNWAY = [
  {
    title: 'Refine the garden timeline layout',
    project: 'Garden Renovation',
    effort: '2.5h',
    badge: 'In progress · Today',
    tone: 'now',
  },
  {
    title: 'Draft the workshop outline',
    project: 'Home Studio',
    effort: '1–2d',
    badge: 'Heavy · Start now (3d left)',
    tone: 'heavy',
  },
  {
    title: 'Prepare discussion notes',
    project: 'Book Club',
    effort: '45m',
    badge: 'Due tomorrow',
    tone: 'soon',
  },
  {
    title: 'Read the next chapter',
    project: 'Language Practice',
    effort: '1–2d',
    badge: 'Lead-time window · 4d left',
    tone: 'heavy',
  },
];

const JOURNEYS = [
  {
    to: '/solutions/solo',
    title: 'Solo builders & makers',
    body: 'Ship multi-week projects without turning your daily board into a fifty-card graveyard. Weight big milestones so they surface early.',
    cta: 'See solo workflow',
  },
  {
    to: '/solutions/freelancers',
    title: 'Freelancers & consultants',
    body: 'Keep client deliverables, revision passes, and replies you are waiting on completely separate from active focus hours.',
    cta: 'See freelancer workflow',
  },
  {
    to: '/solutions/students',
    title: 'Students & researchers',
    body: 'Separate the day you plan to study from the exam deadline, and let heavy essays surface days before crunch time.',
    cta: 'See study workflow',
  },
];

const LOOP_STEPS = [
  {
    num: '01',
    title: 'Capture without friction',
    body: 'Drop a task into Inbox in seconds with quick effort tags, priority, and plan dates — or leave it rough and sort it when you are ready.',
    to: '/features/inbox',
    link: 'Explore Inbox',
  },
  {
    num: '02',
    title: 'Work your Active Runway',
    body: 'Instead of staring at every backlog item at once, Axis weights effort and deadlines to surface only what needs attention in the next few days.',
    to: '/features/board',
    link: 'Explore the Board',
  },
  {
    num: '03',
    title: 'Focus on one move',
    body: 'Open Focus to see your #1 next action, start an inline 25 or 50 minute session, check your daily capacity bar, and snooze overflow cleanly.',
    to: '/features/matrix-focus',
    link: 'Explore Focus & Matrix',
  },
];

const QUICK_ANSWERS = [
  {
    q: 'Why does Axis hide most of my backlog by default?',
    a: 'Seeing forty tasks at once forces your brain to re-evaluate the same distant chores every morning. Active Runway keeps your board to the next few days — surfacing multi-day heavy tasks early by lead time while keeping everything else one click away in Coming Later or All Work.',
  },
  {
    q: 'Do I need an account or credit card to start?',
    a: 'No. Axis opens immediately in Local mode inside your browser with no sign-up, no card, and no tracking. If you want sync across devices later, you can connect a private cloud account and migrate your workspace.',
  },
  {
    q: 'Is Axis built for teams or individual work?',
    a: 'Axis is deliberately built for one person managing their own projects, deliverables, and waiting dependencies. There are no seat fees, workspace admins, or noisy chat threads.',
  },
  {
    q: 'Can I export my work if I ever leave?',
    a: 'Yes. Every plan — including Free and Local mode — exports your complete workspace as readable Markdown or structured JSON at any time.',
  },
];

export function HomePage() {
  const [compareMode, setCompareMode] = useState<'runway' | 'dump'>('runway');

  return (
    <article className="ed axis-home">
      <Seo title={HEAD.title} description={HEAD.description} />

      {/* 1. Above-the-fold Hero */}
      <section className="home-hero">
        <div className="ed-wrap">
          <div className="home-hero-copy">
            <h1>Know what to do next.</h1>
            <p className="home-hero-lede">
              Most task boards dump forty tasks on screen and call it organized. Axis weights your work by effort and
              deadlines so your board only surfaces what needs you in the next few days.
            </p>
            <div className="home-hero-actions">
              <a className="ed-button ed-button--solid" href={APP_URL}>
                Start free
              </a>
              <Link className="ed-button" to="/demo">
                Try the interactive demo
              </Link>
            </div>
            <p className="home-hero-trust">
              Runs locally in your browser with no account required · Optional private cloud sync · Export anytime
            </p>
          </div>

          <figure className="home-hero-stage">
            <div className="home-browser-frame">
              {/* Desktop light & dark */}
              <img
                className="shot-desktop shot-light"
                src="/media/01-board.png"
                alt="Axis Active Runway board in light theme showing workload capacity, effort pills, heavy lead-time indicators, and a collapsible coming later shelf."
                width={1440}
                height={900}
                decoding="async"
                fetchPriority="high"
              />
              <img
                className="shot-desktop shot-dark"
                src="/media/01-board-dark.png"
                alt="Axis Active Runway board in dark theme on Obsidian Slate surfaces."
                width={1440}
                height={900}
                decoding="async"
              />
              {/* Mobile light & dark */}
              <img
                className="shot-mobile shot-light"
                src="/media/06-mobile-board.png"
                alt="Axis mobile Active Runway board with lane switcher tabs and sticky bottom navigation."
                width={390}
                height={844}
                decoding="async"
              />
              <img
                className="shot-mobile shot-dark"
                src="/media/06-mobile-board-dark.png"
                alt="Axis mobile Active Runway board in dark theme."
                width={390}
                height={844}
                decoding="async"
              />
            </div>
            <figcaption>
              Real Axis workspace — Active Runway surfaces 8 near-term tasks by effort and deadline while keeping 4 distant tasks quietly tucked away.
            </figcaption>
          </figure>
        </div>
      </section>

      {/* 2. Interactive Overwhelm vs. Runway Comparator */}
      <section className="home-band home-compare" aria-labelledby="compare-heading">
        <div className="ed-wrap">
          <div className="home-compare-head">
            <div>
              <h2 id="compare-heading">Your backlog shouldn&apos;t crowd today.</h2>
              <p className="home-band-lede">
                A 15-minute errand due in two weeks does not belong next to a two-day milestone due Thursday. Toggle
                between a typical board dump and Axis&apos;s effort-weighted runway.
              </p>
            </div>
            <div className="compare-toggle" role="group" aria-label="Compare board styles">
              <button
                type="button"
                className={`compare-btn${compareMode === 'dump' ? ' is-active' : ''}`}
                aria-pressed={compareMode === 'dump'}
                onClick={() => setCompareMode('dump')}
              >
                Typical backlog dump (42)
              </button>
              <button
                type="button"
                className={`compare-btn${compareMode === 'runway' ? ' is-active' : ''}`}
                aria-pressed={compareMode === 'runway'}
                onClick={() => setCompareMode('runway')}
              >
                Axis Active Runway (4)
              </button>
            </div>
          </div>

          <div className="compare-stage" aria-live="polite">
            {compareMode === 'dump' ? (
              <div className="compare-panel compare-panel--dump">
                <div className="compare-panel-bar">
                  <strong>All 42 tasks shown at once</strong>
                  <span className="compare-status compare-status--noisy">High visual noise · Hard to start</span>
                </div>
                <div className="compare-dump-grid">
                  {COMPARE_OVERWHELM.map((item) => (
                    <div key={item.title} className={`dump-chip${item.urgent ? ' is-buried' : ''}`}>
                      <strong>{item.title}</strong>
                      <span>{item.meta}</span>
                    </div>
                  ))}
                </div>
                <p className="compare-footnote">
                  + 30 more backlog cards competing for the same screen space. Important multi-day work gets buried under
                  low-stakes chores.
                </p>
              </div>
            ) : (
              <div className="compare-panel compare-panel--runway">
                <div className="compare-panel-bar">
                  <strong>Next 3 days weighted by effort &amp; deadlines</strong>
                  <span className="compare-status compare-status--calm">3.8h / 4h daily budget · Clear runway</span>
                </div>
                <div className="compare-runway-list">
                  {COMPARE_RUNWAY.map((item) => (
                    <div key={item.title} className="runway-preview-row">
                      <div className="runway-preview-main">
                        <strong>{item.title}</strong>
                        <span>{item.project}</span>
                      </div>
                      <div className="runway-preview-tags">
                        <span className="preview-effort">{item.effort}</span>
                        <span className={`preview-badge preview-badge--${item.tone}`}>{item.badge}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="compare-shelf-bar">
                  <span>38 future &amp; backlog tasks tucked safely into Coming Later</span>
                  <Link to="/demo">Try it live →</Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 3. Three-Step Working Loop */}
      <section className="home-band home-loop" aria-labelledby="loop-heading">
        <div className="ed-wrap">
          <div className="home-section-intro">
            <h2 id="loop-heading">One calm loop from stray thought to finished work.</h2>
            <p className="home-band-lede">
              Every task lives in one record. View it as an active runway, a priority matrix, a project outline, or a
              single focused session — without copying tasks between tools.
            </p>
          </div>
          <ol className="home-loop-grid">
            {LOOP_STEPS.map((step) => (
              <li key={step.num} className="home-loop-card">
                <span className="home-step-num">{step.num}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                <Link className="home-card-link" to={step.to}>
                  {step.link} →
                </Link>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Real Multi-View Product Gallery (Focus + Projects) */}
      <section className="home-band home-gallery" aria-labelledby="gallery-heading">
        <div className="ed-wrap">
          <div className="home-section-intro">
            <h2 id="gallery-heading">Built to protect your attention, not just store lists.</h2>
            <p className="home-band-lede">
              When your day is over capacity, Axis tells you honestly and offers one-click snooze for flexible work.
              When you zoom out to projects, you see remaining effort hours before opening a single folder.
            </p>
          </div>

          <div className="home-gallery-grid">
            <figure className="home-gallery-card">
              <div className="home-gallery-shot">
                <img
                  className="shot-light"
                  src="/media/04-today-light.png"
                  alt="Axis Focus Command Center showing daily workload bar, spotlight next move, and ranked runway queue."
                  width={1440}
                  height={900}
                />
                <img
                  className="shot-dark"
                  src="/media/04-today-dark.png"
                  alt="Axis Focus Command Center in dark theme."
                  width={1440}
                  height={900}
                />
              </div>
              <figcaption>
                <strong>Today Command Center</strong>
                <span>
                  One #1 spotlight action with an inline focus timer, live daily capacity guard, and a Heavy Work Radar
                  for upcoming multi-day commitments.
                </span>
              </figcaption>
            </figure>

            <figure className="home-gallery-card">
              <div className="home-gallery-shot">
                <img
                  className="shot-light"
                  src="/media/02-projects.png"
                  alt="Axis Projects portfolio showing task completion progress, estimated effort left, and next task preview on every card."
                  width={1440}
                  height={900}
                />
                <img
                  className="shot-dark"
                  src="/media/02-projects-dark.png"
                  alt="Axis Projects portfolio in dark theme."
                  width={1440}
                  height={900}
                />
              </div>
              <figcaption>
                <strong>Effort-Aware Projects</strong>
                <span>
                  Track completion, estimated effort remaining, and the next concrete task across every project — with
                  zero nested workspace sprawl.
                </span>
              </figcaption>
            </figure>
          </div>

          <div className="home-gallery-links">
            <Link className="home-card-link" to="/features">
              Explore all nine capabilities →
            </Link>
            <Link className="home-card-link" to="/how-it-works">
              Walk through the six-step guide →
            </Link>
          </div>
        </div>
      </section>

      {/* 5. Persona Journey Router */}
      <section className="home-band home-journeys" aria-labelledby="journeys-heading">
        <div className="ed-wrap">
          <div className="home-section-intro">
            <h2 id="journeys-heading">Pick the path that fits your week.</h2>
            <p className="home-band-lede">
              Different kinds of independent work break in different ways. Explore concrete examples tailored to how
              you plan and deliver.
            </p>
          </div>
          <div className="home-journey-grid">
            {JOURNEYS.map((item) => (
              <Link key={item.to} to={item.to} className="home-journey-card">
                <h3>{item.title}</h3>
                <p>{item.body}</p>
                <span className="home-card-link">{item.cta} →</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Local-First Trust & Transparency Architecture */}
      <section className="home-band home-trust" aria-labelledby="trust-heading">
        <div className="ed-wrap">
          <div className="home-trust-grid">
            <div className="home-trust-intro">
              <h2 id="trust-heading">Private by architecture. Honest about scope.</h2>
              <p className="home-band-lede">
                You should not have to hand over your email just to see if a workspace feels right — and you should
                never wonder where your tasks live or how to leave with them.
              </p>
              <div className="home-trust-links">
                <Link className="home-card-link" to="/security">
                  Security &amp; data architecture →
                </Link>
                <Link className="home-card-link" to="/about">
                  Why Axis is built this way →
                </Link>
              </div>
            </div>

            <div className="home-trust-cards">
              <div className="home-trust-card">
                <h3>Local mode first</h3>
                <p>
                  Start instantly in your browser&apos;s storage. Zero sign-up wall, zero telemetry noise, works offline,
                  and exports cleanly to JSON or Markdown.
                </p>
              </div>
              <div className="home-trust-card">
                <h3>Optional private cloud</h3>
                <p>
                  Sign in only when you want cross-device sync. Data stays strictly account-scoped, and Free includes
                  the entire core working loop forever.
                </p>
              </div>
              <div className="home-trust-card">
                <h3>Zero dark patterns</h3>
                <p>
                  Built for one person, not team seat expansion. Transparent limits on <Link to="/pricing">Pricing</Link>,
                  readable history in <Link to="/changelog">Changelog</Link>, and real human answers via{' '}
                  <Link to="/contact">Contact</Link>.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Compact Quick-Answers Strip */}
      <section className="home-band home-faq" aria-labelledby="home-faq-heading">
        <div className="ed-wrap">
          <div className="home-faq-grid">
            <div>
              <h2 id="home-faq-heading">Common questions, straight answers.</h2>
              <p className="home-band-lede">
                Want the full details on offline storage, Pro room limits, or data export?
              </p>
              <Link className="home-card-link" to="/faq">
                Read the full FAQ →
              </Link>
            </div>
            <div className="home-faq-list">
              {QUICK_ANSWERS.map((item) => (
                <details key={item.q} className="home-faq-item">
                  <summary>{item.q}</summary>
                  <p>{item.a}</p>
                </details>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 8. Architectural Closing CTA */}
      <section className="home-close" aria-labelledby="home-close-heading">
        <div className="ed-wrap home-close-inner">
          <div className="home-close-copy">
            <h2 id="home-close-heading">Clear the noise. Keep the runway.</h2>
            <p>
              Open a free local workspace in one click, or test the interactive demo right here with sample tasks — no
              account needed.
            </p>
            <div className="home-close-actions">
              <a className="ed-button ed-button--solid" href={APP_URL}>
                Start free
              </a>
              <Link className="ed-button home-close-secondary" to="/demo">
                Try the demo
              </Link>
            </div>
          </div>
        </div>
      </section>
    </article>
  );
}
