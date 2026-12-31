import { lazy, Suspense } from 'react';
import { Navigate, Routes, Route, type Location } from 'react-router-dom';
import Dashboard from '@/pages/Dashboard';
import { pageTitle } from './navItems';

const Games = lazy(() => import('@/pages/Games'));
const Timer = lazy(() => import('@/pages/Timer'));
const Progress = lazy(() => import('@/pages/Progress'));
const SubjectPage = lazy(() => import('@/pages/SubjectPage'));
const StudyPlan = lazy(() => import('@/pages/StudyPlan'));
const MockTests = lazy(() => import('@/pages/MockTests'));

// Each pane has its own location, including its search parameters. The preview
// retains its React identity when the user commits to the adjacent section.
export function SectionPage({ location }: { location: Location | string }) {
  const title = pageTitle(typeof location === 'string' ? location : location.pathname);
  return (
    <Suspense
      fallback={
        <div role="status" aria-label="Loading page">
          <h2 className="text-xl font-semibold">{title}</h2>
          <div className="mt-4 h-48 animate-pulse rounded-xl bg-surface" />
        </div>
      }
    >
      <Routes location={location}>
        <Route index element={<Dashboard />} />
        <Route path="/games" element={<Games />} />
        <Route path="/timer" element={<Timer />} />
        <Route path="/subjects/:slug" element={<SubjectPage />} />
        <Route path="/study-plan" element={<StudyPlan />} />
        <Route path="/mocks" element={<MockTests />} />
        <Route path="/progress" element={<Progress />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
