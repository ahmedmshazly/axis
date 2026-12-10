import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { SiteLayout } from './SiteLayout.js';
import {
  AboutPage,
  BoardPage,
  ChangelogPage,
  DemoPage,
  ExportPage,
  FaqPage,
  FeaturesPage,
  FreelancersPage,
  GettingStartedPage,
  HomePage,
  InboxPage,
  MatrixFocusPage,
  NotFoundPage,
  PricingPage,
  ProjectsPage,
  RecurrencePage,
  SearchPage,
  SecurityPage,
  SignInPage,
  SoloPage,
  SolutionsPage,
  StudentsPage,
  TourPage,
} from './pages.js';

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
          {/* Unknown routes render a real "Page not found" view, not a redirect. */}
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
