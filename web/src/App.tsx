import { lazy, useEffect, useRef } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { RouteSeo } from './Seo.js';
import { SiteLayout } from './SiteLayout.js';
import { NotFoundPage } from './pages/not-found.js';

// Route-level code splitting (coordinator, D-79): the entry chunk held all
// 22 pages (~97 KB gzip). Each route module loads on demand so the home
// first paint carries only the shell + home. The fallback is plain text
// with role="status" — no spinner animation, no layout shift.
const HomePage = lazy(() => import('./pages/home.js').then((m) => ({ default: m.HomePage })));
const FeaturesPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.FeaturesPage })));
const BoardPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.BoardPage })));
const MatrixFocusPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.MatrixFocusPage })));
const InboxPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.InboxPage })));
const ProjectsPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.ProjectsPage })));
const RecurrencePage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.RecurrencePage })));
const SearchPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.SearchPage })));
const ExportPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.ExportPage })));
const GoalsPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.GoalsPage })));
const LocalModePage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.LocalModePage })));
const DemoPage = lazy(() => import('./pages/demo.js').then((m) => ({ default: m.DemoPage })));
const SolutionsPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.SolutionsPage })));
const SoloPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.SoloPage })));
const FreelancersPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.FreelancersPage })));
const StudentsPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.StudentsPage })));
const PricingPage = lazy(() => import('./pages/pricing.js').then((m) => ({ default: m.PricingPage })));
const HowItWorksPage = lazy(() => import('./pages/how-it-works.js').then((m) => ({ default: m.HowItWorksPage })));
const WritingPage = lazy(() => import('./pages/writing.js').then((m) => ({ default: m.WritingPage })));
const AboutPage = lazy(() => import('./pages/about.js').then((m) => ({ default: m.AboutPage })));
const FaqPage = lazy(() => import('./pages/faq.js').then((m) => ({ default: m.FaqPage })));
const ChangelogPage = lazy(() => import('./pages/changelog.js').then((m) => ({ default: m.ChangelogPage })));
const SecurityPage = lazy(() => import('./pages/security.js').then((m) => ({ default: m.SecurityPage })));
const MotionPage = lazy(() => import('./motion/MotionBench.js').then((m) => ({ default: m.MotionPage })));
const ContactPage = lazy(() => import('./pages/contact.js').then((m) => ({ default: m.ContactPage })));
const PrivacyPage = lazy(() => import('./pages/privacy.js').then((m) => ({ default: m.PrivacyPage })));
const TermsPage = lazy(() => import('./pages/terms.js').then((m) => ({ default: m.TermsPage })));


function ScrollToTop() {
  const { pathname, hash } = useLocation();
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    if (!hash) { window.scrollTo(0, 0); document.getElementById('main')?.focus({preventScroll:true}); }
  }, [pathname, hash]);
  return null;
}

// The route tree without a router around it, so the same tree renders in the
// browser (App adds BrowserRouter) and at build time (src/ssr-entry.tsx adds
// StaticRouter, scripts/prerender.mjs writes the result into each page). One
// tree, so the two cannot drift.
export function AppRoutes() {
  return (
    <>
      <RouteSeo />
      <ScrollToTop />
      <Routes>
          <Route element={<SiteLayout />}>
            <Route path="/" element={<HomePage />} />
            <Route path="/features" element={<FeaturesPage />} />
            <Route path="/features/board" element={<BoardPage />} />
            <Route path="/features/matrix-focus" element={<MatrixFocusPage />} />
            <Route path="/features/inbox" element={<InboxPage />} />
            <Route path="/features/projects" element={<ProjectsPage />} />
            <Route path="/features/recurrence" element={<RecurrencePage />} />
            <Route path="/features/search" element={<SearchPage />} />
            <Route path="/features/export" element={<ExportPage />} />
            <Route path="/features/goals" element={<GoalsPage />} />
            <Route path="/features/local-mode" element={<LocalModePage />} />
            <Route path="/how-it-works" element={<HowItWorksPage />} />
            <Route path="/writing" element={<WritingPage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/solutions" element={<SolutionsPage />} />
            <Route path="/solutions/solo" element={<SoloPage />} />
            <Route path="/solutions/freelancers" element={<FreelancersPage />} />
            <Route path="/solutions/students" element={<StudentsPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/changelog" element={<ChangelogPage />} />
            <Route path="/security" element={<SecurityPage />} />
            <Route path="/motion" element={<MotionPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/terms" element={<TermsPage />} />
            {/* Unknown routes render a real "Page not found" view, not a redirect. */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
