import { lazy, Suspense, Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AlertTriangle, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { AppShell } from '@/components/layout/AppShell';
import { PWAUpdatePrompt } from '@/components/pwa/PwaUpdatePrompt';
import { Button } from '@/components/ui/button';
import { ToastProvider } from '@/components/ui/toast';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { useAuth } from '@/features/auth/useAuth';
import { SyncProvider } from '@/features/sync/SyncProvider';
import { isNetworkError } from '@/lib/errors';
import Dashboard from '@/pages/Dashboard';
const Login = lazy(() => import('@/pages/Login'));

const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const SetupRequired = lazy(() => import('@/pages/SetupRequired'));

const GamesPage = lazy(() => import('@/pages/Games'));
const TimerPage = lazy(() => import('@/pages/Timer'));

const Progress = lazy(() => import('@/pages/Progress'));
const SubjectPage = lazy(() => import('@/pages/SubjectPage'));
const StudyPlan = lazy(() => import('@/pages/StudyPlan'));
const MockTests = lazy(() => import('@/pages/MockTests'));
const Practice = lazy(() => import('./Practice'));
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      networkMode: 'always',
      staleTime: 15_000,
      retry: (failureCount, error) => !isNetworkError(error) && failureCount < 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      networkMode: 'always',
      retry: false,
    },
  },
});

function FullPageLoader({ label }: { label: string }) {
  return (
    <div className="grid min-h-dvh w-full place-items-center px-4" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4 text-center">
        <Brand />
        <div className="flex items-center gap-2 text-xs text-muted">
          <span
            className="h-4 w-4 animate-spin rounded-full border-2 border-surface-3 border-t-accent"
            aria-hidden="true"
          />
          <span>{label}</span>
        </div>
      </div>
    </div>
  );
}

function InitErrorScreen({ message }: { message: string }) {
  const { retryInitialize, signOut, configured } = useAuth();
  return (
    <div className="grid min-h-dvh w-full place-items-center px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 shadow-card sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl border border-danger/25 bg-danger/10 text-danger">
            <ShieldAlert className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-[16px] font-semibold tracking-[-0.02em] text-ink">
              Your study space could not be prepared
            </h1>
            <p className="text-[11.5px] text-faint">Initial setup did not finish</p>
          </div>
        </div>
        <p className="mt-3 rounded-xl border border-line bg-surface-2/50 px-3 py-2.5 text-[12px] leading-relaxed text-muted">
          {message}
        </p>
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-muted">
          This usually means the database schema is missing or the connection dropped.{' '}
          {configured
            ? 'Check your migrations in '
            : 'Check that IndexedDB and WebAssembly are enabled for this site. Local schema files live in '}
          <code className="rounded bg-surface-2 px-1 py-0.5 font-mono text-[10.5px] text-ink">
            supabase/migrations
          </code>{' '}
          and can be checked against the included release guide.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={retryInitialize}>
            <RefreshCw className="h-4 w-4" /> Try again
          </Button>
          {configured && (
            <Button
              variant="secondary"
              onClick={() => {
                void signOut().catch(() => undefined);
              }}
            >
              <LogOut className="h-4 w-4" /> Sign out
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function ProtectedRoute() {
  const { user, loading, ready, initializing, initError } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (initError) return <InitErrorScreen message={initError} />;
  if (!ready || initializing) return <FullPageLoader label="Preparing your study space…" />;
  return <Outlet />;
}

function PublicOnlyRoute() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullPageLoader label="Checking your session…" />;
  if (user) {
    const requested = (location.state as { from?: string } | null)?.from;
    const target = requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/';
    return <Navigate to={target} replace />;
  }
  return <Outlet />;
}

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);
  return null;
}

function AppRoutes() {
  const { configured } = useAuth();
  const route = useLocation();
  if (!configured && route.pathname === '/practice') return <Practice setup />;
  return (
    <Routes>
      <Route path="/setup" element={configured ? <Navigate to="/" replace /> : <SetupRequired />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<Login />} />
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<Dashboard />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/timer" element={<TimerPage />} />
          <Route path="/subjects/:slug" element={<SubjectPage />} />
          <Route path="/study-plan" element={<StudyPlan />} />
          <Route path="/mocks" element={<MockTests />} />
          <Route path="/progress" element={<Progress />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    // Keep the error in the console for debugging without sending data anywhere.
    console.error('Study Tracker UI error:', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="grid min-h-dvh w-full place-items-center px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-center shadow-card">
          <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-warning/25 bg-warning/10 text-warning">
            <AlertTriangle className="h-5 w-5" />
          </span>
          <h1 className="mt-3 text-[17px] font-semibold tracking-[-0.02em] text-ink">
            Something went wrong on this screen
          </h1>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
            Your saved data is safe. Reload the page to reopen Study Tracker. If the problem repeats, check
            the browser console for details.
          </p>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            <RefreshCw className="h-4 w-4" /> Reload Study Tracker
          </Button>
        </div>
      </div>
    );
  }
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <SyncProvider>
            <AppErrorBoundary>
              <HashRouter>
                <ScrollToTop />
                <Suspense fallback={<FullPageLoader label="Opening Study Tracker…" />}>
                  <AppRoutes />
                </Suspense>
                <PWAUpdatePrompt />
              </HashRouter>
            </AppErrorBoundary>
          </SyncProvider>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
