import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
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
const SignInPage = lazy(() => import('./pages/features.js').then((m) => ({ default: m.SignInPage })));
const TourPage = lazy(() => import('./pages/tour.js').then((m) => ({ default: m.TourPage })));
const DemoPage = lazy(() => import('./pages/demo.js').then((m) => ({ default: m.DemoPage })));
const SolutionsPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.SolutionsPage })));
const SoloPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.SoloPage })));
const FreelancersPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.FreelancersPage })));
const StudentsPage = lazy(() => import('./pages/solutions.js').then((m) => ({ default: m.StudentsPage })));
const PricingPage = lazy(() => import('./pages/pricing.js').then((m) => ({ default: m.PricingPage })));
const AboutPage = lazy(() => import('./pages/about.js').then((m) => ({ default: m.AboutPage })));
const GettingStartedPage = lazy(() => import('./pages/getting-started.js').then((m) => ({ default: m.GettingStartedPage })));
const FaqPage = lazy(() => import('./pages/faq.js').then((m) => ({ default: m.FaqPage })));
const ChangelogPage = lazy(() => import('./pages/changelog.js').then((m) => ({ default: m.ChangelogPage })));
const SecurityPage = lazy(() => import('./pages/security.js').then((m) => ({ default: m.SecurityPage })));
// The motion bench (motion lane): every primitive and state in the language,
// side by side, with the rules it follows. It stays: it is the proof.
const MotionPage = lazy(() => import('./motion/MotionBench.js').then((m) => ({ default: m.MotionPage })));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Suspense fallback={<p role="status">Loading…</p>}>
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
            <Route path="/features/sign-in" element={<SignInPage />} />
            <Route path="/tour" element={<TourPage />} />
            <Route path="/demo" element={<DemoPage />} />
            <Route path="/solutions" element={<SolutionsPage />} />
            <Route path="/solutions/solo" element={<SoloPage />} />
            <Route path="/solutions/freelancers" element={<FreelancersPage />} />
            <Route path="/solutions/students" element={<StudentsPage />} />
            <Route path="/pricing" element={<PricingPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/getting-started" element={<GettingStartedPage />} />
            <Route path="/faq" element={<FaqPage />} />
            <Route path="/changelog" element={<ChangelogPage />} />
            <Route path="/security" element={<SecurityPage />} />
            <Route path="/motion" element={<MotionPage />} />
            {/* Unknown routes render a real "Page not found" view, not a redirect. */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
