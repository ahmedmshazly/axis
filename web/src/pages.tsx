// Historical Phase 4 module/barrel, retained for provenance. Not imported by the OD-61 route tree.
// Current route source: App.tsx; current guide: pages/how-it-works.tsx. Do not wire legacy routes back in.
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
  GoalsPage,
  InboxPage,
  LocalModePage,
  MatrixFocusPage,
  ProjectsPage,
  RecurrencePage,
  SearchPage,
} from './pages/features.js';
export { DemoPage } from './pages/demo.js';
export { SolutionsPage, SoloPage, FreelancersPage, StudentsPage } from './pages/solutions.js';
export { PricingPage } from './pages/pricing.js';
export { HowItWorksPage } from './pages/how-it-works.js';
export { WritingPage } from './pages/writing.js';
export { AboutPage } from './pages/about.js';
export { FaqPage } from './pages/faq.js';
export { ChangelogPage } from './pages/changelog.js';
export { SecurityPage } from './pages/security.js';
export { NotFoundPage } from './pages/not-found.js';

export { ContactPage } from './pages/contact.js';
export { PrivacyPage } from './pages/privacy.js';
export { TermsPage } from './pages/terms.js';
export { MotionPage } from './motion/MotionBench.js';
