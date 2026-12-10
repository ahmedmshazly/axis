import { Link } from 'react-router-dom';
import { Seo } from './Seo.js';

// Route registry for the Phase 4 public website. Agent A's pages
// (home, features, tour, demo) live in web/src/pages/ and are re-exported
// here; agent B's pages stay as scope-note stubs in this file until B
// replaces them. App.tsx imports every page from here, so routes do not
// change when a stub is replaced by a full page.
//
// Copy rules (coordinator brief, BRAND_GUIDELINES.md §7): no fabricated
// social proof, every capability named must exist in Phase 3, no
// team/integration/mobile-app claims, pricing figures only as the Phase 1
// proposal labelled as such, fictional fixture data only, no legal copy.

export { HomePage } from './pages/home.js';
export {
  BoardPage,
  ExportPage,
  FeaturesPage,
  InboxPage,
  MatrixFocusPage,
  ProjectsPage,
  RecurrencePage,
  SearchPage,
  SignInPage,
} from './pages/features.js';
export { TourPage } from './pages/tour.js';
export { DemoPage } from './pages/demo.js';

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
