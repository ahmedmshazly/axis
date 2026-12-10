import { Link } from 'react-router-dom';
import { Seo } from './Seo.js';
import { BRAND_NAME, VALUE_PROPOSITION } from './brand.js';

// Stub pages for the Phase 4 scaffold. Each route renders a real shell —
// correct <h1>, correct SEO, and a one-paragraph honest scope note drawn
// from the Phase 1 / Phase Zero reports describing what the page will cover.
// "Coming in this phase" is not used as page copy. The page agents replace
// these notes with full content; the notes are scaffolding, not shippable
// content (see ascend/phase-4/phase-4-build-log.md).
//
// Copy rules (coordinator brief, BRAND_GUIDELINES.md §7): no fabricated
// social proof, every capability named must exist in Phase 3, no
// team/integration/mobile-app claims, pricing figures only as the Phase 1
// proposal labelled as such, fictional fixture data only, no legal copy.

function PageShell({
  title,
  description,
  heading,
  children,
}: {
  title: string;
  description: string;
  heading: string;
  children: React.ReactNode;
}) {
  return (
    <article className="page">
      <Seo title={title} description={description} />
      <h1>{heading}</h1>
      {children}
    </article>
  );
}

function ScopeNote({ children }: { children: React.ReactNode }) {
  return <p className="page-scope">{children}</p>;
}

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
      <ol className="home-loop">
        <li>
          <strong>Capture.</strong> Anything that crosses your mind goes into the Inbox in seconds — no filing, no deciding yet.
        </li>
        <li>
          <strong>Sort.</strong> The board sorts work by what is important versus merely urgent, in four quadrants you can see at a glance.
        </li>
        <li>
          <strong>Focus.</strong> One next action, in front of you, until it is done.
        </li>
      </ol>
      <p className="page-scope">
        {BRAND_NAME} is a personal task board for one person, built to be calm and fast. There is no sign-up yet — the demo on this site
        runs on fictional example data, and nothing you type into it leaves your browser. Pricing shown anywhere on this site is a proposal,
        not a final price.
      </p>
    </article>
  );
}

export function FeaturesPage() {
  return (
    <PageShell title="Features" description="What axis. does: capture, board, Eisenhower matrix, focus, projects, recurrence, search and export." heading="Features">
      <ScopeNote>
        This page will walk through the loop the shipped build actually does — capture into the Inbox, sort on the board and in the
        Eisenhower matrix, focus on one next action, organise with projects, repeat with recurrence, find with search, and take your data
        out with Markdown and JSON export — with one short section per feature and a link to its own page. Nothing on this page will claim
        teams, AI scheduling, calendar time-blocking, notes, habits, or a mobile app, because the build has none of those.
      </ScopeNote>
    </PageShell>
  );
}

export function BoardPage() {
  return (
    <PageShell title="Board" description="The axis. board: one unified board where tasks live in columns you can drag between." heading="Board">
      <ScopeNote>
        This page will cover the unified board: tasks in columns, drag between columns, and the column footer for adding a task to a
        column. It will show the board as it works in the shipped build — a single personal board, not a team workspace — using the
        fictional fixture projects (Garden Renovation, Book Club, Language Practice, Home Studio) as its examples.
      </ScopeNote>
    </PageShell>
  );
}

export function MatrixFocusPage() {
  return (
    <PageShell title="Matrix and Focus" description="Sort by important versus urgent in the Eisenhower matrix, then focus on one next action." heading="Matrix and Focus">
      <ScopeNote>
        This page will cover the Eisenhower matrix — four quadrants (Do now, Plan, Simplify, Reconsider) sorting work by what is important
        versus merely urgent — and Focus view, which puts a single next action in front of you. Priority is always shown as a label with its
        colour, never as colour alone.
      </ScopeNote>
    </PageShell>
  );
}

export function InboxPage() {
  return (
    <PageShell title="Inbox" description="Capture anything in seconds into the axis. Inbox, then promote it to the board when you decide." heading="Inbox">
      <ScopeNote>
        This page will cover capture: anything goes into the Inbox in seconds with no filing up front, and from there a task is promoted
        onto the board when you decide where it belongs. It will say plainly that capture is the start of the loop, not a second brain —
        the Inbox holds tasks, not notes or documents.
      </ScopeNote>
    </PageShell>
  );
}

export function ProjectsPage() {
  return (
    <PageShell title="Projects" description="Projects group related tasks in axis., with sections inside each project." heading="Projects">
      <ScopeNote>
        This page will cover projects: how related tasks group under a project, how sections organise a project, and how the board shows
        one project at a time. The proposed free-tier cap of 5 projects is a Phase 1 proposal, not an implemented limit, and this page
        will not present it as a fact until the cap is implemented and enforced.
      </ScopeNote>
    </PageShell>
  );
}

export function RecurrencePage() {
  return (
    <PageShell title="Recurrence" description="Recurring tasks in axis. spawn their next instance on schedule." heading="Recurrence">
      <ScopeNote>
        This page will cover recurrence: a task set to repeat spawns its next instance on schedule — daily recurrence is verified in the
        shipped build — so repeating work does not need to be re-entered by hand. It will state the honest limit: recurrence has no end
        date in the shipped build.
      </ScopeNote>
    </PageShell>
  );
}

export function SearchPage() {
  return (
    <PageShell title="Search" description="Find any task or project in axis. with search." heading="Search">
      <ScopeNote>
        This page will cover search: finding tasks and projects by text across your workspace, verified end to end in the shipped build.
        Search covers your own tasks and projects — it does not search notes, documents, or anything outside the workspace, because the
        product holds none of those.
      </ScopeNote>
    </PageShell>
  );
}

export function ExportPage() {
  return (
    <PageShell title="Export" description="Take your data out of axis. with Markdown and JSON export." heading="Export">
      <ScopeNote>
        This page will cover export: your tasks leave the app as Markdown or JSON, in full, because access to your own data is never gated
        behind payment. It will show what an export contains and that over-cap work stays readable and exportable — view-only, never data
        loss — once the free-tier caps are implemented.
      </ScopeNote>
    </PageShell>
  );
}

export function SignInPage() {
  return (
    <PageShell title="Sign in" description="Two ways into axis.: local mode with no account, or cloud mode with Google or email sign-in." heading="Sign in">
      <ScopeNote>
        This page will cover the two ways into the app: local mode, which needs no account and keeps the workspace in your browser, and
        cloud mode, which signs in with Google or with email and password and syncs through Firestore. It will state the honest limit:
        email verification and password reset are launch preconditions that are not yet in place, so this page will not promise account
        recovery until it exists.
      </ScopeNote>
    </PageShell>
  );
}

export function TourPage() {
  return (
    <PageShell title="Tour" description="A guided tour of axis.: capture, sort, focus — the loop, step by step." heading="Tour">
      <ScopeNote>
        This page will be a guided walk through the loop — capture into the Inbox, sort on the board and in the matrix, focus on one next
        action — using the fictional fixture workspace as its example, so a visitor can see the whole flow before trying the interactive
        demo. Each stop will show one real screen of the shipped build, not a mockup.
      </ScopeNote>
    </PageShell>
  );
}

export function DemoPage() {
  return (
    <PageShell title="Interactive demo" description="Try axis. in your browser: a fictional workspace with example tasks, no account, no data leaves your browser." heading="Interactive demo">
      <ScopeNote>
        This page will hold the interactive demo: the fictional fixture workspace (Garden Renovation, Book Club, Language Practice, Home
        Studio) running in the visitor&apos;s browser, with no account and no data leaving the browser. The demo is the site&apos;s primary
        call to action — there is no sign-up yet — and this page will say so plainly instead of promising an account.
      </ScopeNote>
      <p>
        <Link className="button primary" to="/tour">
          Take the tour first
        </Link>
      </p>
    </PageShell>
  );
}

export function SolutionsPage() {
  return (
    <PageShell title="Solutions" description="axis. for one person: solo work, freelancing, and study — the same calm board, shaped by what you are working on." heading="Solutions">
      <ScopeNote>
        This page will introduce the three ways one person uses the same board — solo work, freelancing, and study — and link to each. It
        will not claim team features: every solution here is one person organising their own day, because that is what the product is.
      </ScopeNote>
    </PageShell>
  );
}

export function SoloPage() {
  return (
    <PageShell title="For solo work" description="axis. for one person getting their own work done: capture, sort, focus." heading="For solo work">
      <ScopeNote>
        This page will cover the core use: one person, one board, one day — capture everything, sort by important versus urgent, and focus
        on the single next action. It will use the fictional fixture workspace as its example and will not claim collaboration, assignment,
        or shared boards, because none of those exist.
      </ScopeNote>
    </PageShell>
  );
}

export function FreelancersPage() {
  return (
    <PageShell title="For freelancers" description="axis. for freelancers: one project per client, recurring work that spawns itself, and export for your records." heading="For freelancers">
      <ScopeNote>
        This page will cover freelancing with one board: a project per client, recurrence for repeating client work, and Markdown and JSON
        export for your own records. It will not claim invoicing, time tracking, or client sharing — the product has no billing, no
        timer, and no way to share a board.
      </ScopeNote>
    </PageShell>
  );
}

export function StudentsPage() {
  return (
    <PageShell title="For students" description="axis. for students: coursework as projects, study as recurring tasks, and one clear next step." heading="For students">
      <ScopeNote>
        This page will cover studying with one board: coursework as projects, study sessions as recurring tasks, and the Eisenhower matrix
        for deciding what matters before a deadline. It will not claim calendar time-blocking, class schedules, or grade tracking, because
        the product has none of those.
      </ScopeNote>
    </PageShell>
  );
}

export function PricingPage() {
  return (
    <PageShell title="Pricing — proposed, not final" description="Proposed pricing for axis.: free for a real week's work, and a paid tier proposed at $48 a year. Not final — no payment is taken." heading="Pricing — proposed, not final">
      <ScopeNote>
        The figures on this page are a Phase 1 proposal, not a final price, and no payment is taken: free at $0, with proposed caps of 5
        projects and 200 active tasks, and a paid tier proposed at $48 a year billed annually ($4 a month equivalent) or $5 a month, with a
        proposed 14-day free trial that needs no card. The paid tier has no final name — the old tier name is retired and will
        not appear here — and the price will only become final once the launch preconditions are met and the founder decides. The free
        tier&apos;s caps must be implemented and enforced before any free-forever wording appears.
      </ScopeNote>
    </PageShell>
  );
}

export function AboutPage() {
  return (
    <PageShell title="About" description="axis. is a personal task board built by one person, for their own day, and shaped by daily use." heading="About">
      <ScopeNote>
        This page will say who built the app and why: a personal productivity app built by one person for their own day, used daily, and
        shaped by that use — a calm board that turns capture into a single focused next action. It will make no claim about a company, a
        team, funding, or users, because there is no evidence for any of those.
      </ScopeNote>
    </PageShell>
  );
}

export function GettingStartedPage() {
  return (
    <PageShell title="Getting started" description="Start with axis. in minutes: capture your first task, sort it, and focus on one next step." heading="Getting started">
      <ScopeNote>
        This page will be the shortest path into the product: capture a first task into the Inbox, promote it to the board, sort it by
        important versus urgent, and open Focus on the one next action. It will point to the interactive demo as the place to try those
        steps, since there is no sign-up yet.
      </ScopeNote>
    </PageShell>
  );
}

export function FaqPage() {
  return (
    <PageShell title="FAQ" description="Questions about axis., answered plainly — including what it does not do." heading="Frequently asked questions">
      <ScopeNote>
        This page will answer the questions a visitor actually asks — what the app does, what it costs (proposed pricing, labelled as
        such), how sign-in works, how data is exported, and what the honest limits are — with the limitation stated in the same place as
        the claim it qualifies. No answer will invent a feature, a price, or a promise that is not in the shipped build.
      </ScopeNote>
    </PageShell>
  );
}

export function ChangelogPage() {
  return (
    <PageShell title="Changelog" description="What changed in axis., listed only as it actually shipped." heading="Changelog">
      <ScopeNote>
        This page will list changes to the shipped build, in the order they shipped, with nothing listed that has not actually shipped. It
        will start from the Phase 3 build (the board, matrix, focus, projects, recurrence, search, export, and cloud sign-in as verified)
        and add entries only when a new build is verified — no roadmap promises presented as history.
      </ScopeNote>
    </PageShell>
  );
}

export function SecurityPage() {
  return (
    <PageShell title="Security" description="How axis. protects your workspace: sign-in, per-account isolation, and export of your own data." heading="Security">
      <ScopeNote>
        This page will cover security as it stands in the shipped build: Google and email sign-in in cloud mode, per-account data isolation
        verified with emulator tests, strict validation of what is stored, and backup and restore of the workspace — and it will state
        plainly what is not yet in place (email verification, password reset, and account deletion are launch preconditions). Legal pages
        (privacy policy, terms) are a later phase and are not linked from this page.
      </ScopeNote>
    </PageShell>
  );
}

export function NotFoundPage() {
  return (
    <article className="page">
      <Seo title="Page not found" description="This page does not exist on the axis. website." />
      <h1>Page not found</h1>
      <p className="page-scope">
        There is no page at this address. The link may be out of date, or the page may not have been written yet.
      </p>
      <p>
        <Link className="button primary" to="/">
          Go home
        </Link>
      </p>
    </article>
  );
}
