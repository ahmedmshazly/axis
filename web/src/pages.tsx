import { Link } from 'react-router-dom';
import { Seo } from './Seo.js';

// Route registry for the Phase 4 public website. All pages live in
// web/src/pages/ and are re-exported here; App.tsx imports every page from
// here, so routes do not change when a page is replaced. Agent A owns home,
// features, tour, demo; agent B owns solutions, pricing, about,
// getting-started, FAQ, changelog, security.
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
export { SolutionsPage, SoloPage, FreelancersPage, StudentsPage } from './pages/solutions.js';
export { PricingPage } from './pages/pricing.js';
export { AboutPage } from './pages/about.js';
export { GettingStartedPage } from './pages/getting-started.js';
export { FaqPage } from './pages/faq.js';
export { ChangelogPage } from './pages/changelog.js';
export { SecurityPage } from './pages/security.js';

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
