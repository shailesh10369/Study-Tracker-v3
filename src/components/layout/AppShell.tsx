import { useSectionGestures } from './useSectionGestures';
import { Workspace } from '@/features/records/Workspace';
import { TimerRunner } from '@/components/timer/TimerRunner';
import { QuickJump } from './QuickJump';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { SectionPage } from './SectionPage';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Settings as SettingsIcon, Menu } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { MobileNav } from './MobileNav';
import { Brand } from './Brand';
import ShinyText from '@/components/ui/ShinyText';
import { SyncIndicator } from './SyncIndicator';
import { ThemeToggle } from './ThemeToggle';
import { ThemeMenu } from '@/components/theme/PalettePicker';
import { pageTitle } from './navItems';
import { useAuth } from '@/features/auth/useAuth';
import { ThemeHydrator } from '@/features/theme/useThemePreference';
import { lazy, Suspense } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { NavLink } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';
const SettingsDialog = lazy(() =>
  import('@/components/settings/SettingsDialog').then((m) => ({
    default: m.SettingsDialog,
  })),
);
import { ReminderRunner } from '@/features/notifications/ReminderRunner';
import { requireSupabase, supabaseConfig } from '@/lib/supabase';

const sectionLoaders: Record<string, () => Promise<unknown>> = {
  progress: () => import('@/pages/Progress'),
  games: () => import('@/pages/Games'),
  subjects: () => import('@/pages/SubjectPage'),
  timer: () => import('@/pages/Timer'),
  'study-plan': () => import('@/pages/StudyPlan'),
  mocks: () => import('@/pages/MockTests'),
};

const SIDEBAR_KEY = 'bankprep.sidebar.collapsed';

function initialCollapsed(): boolean {
  try {
    const stored = localStorage.getItem(SIDEBAR_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    // ignore
  }
  return typeof window !== 'undefined' ? window.innerWidth < 1024 : false;
}

/**
 * Selectively listens to the three realtime tables that matter on the active
 * screens. RLS on the server ensures events only arrive for the signed-in user.
 */
function useRealtimeStudySync() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId) return;
    if (!supabaseConfig.configured) {
      const refresh = () => void queryClient.invalidateQueries();
      window.addEventListener('local-study-update', refresh);
      return () => window.removeEventListener('local-study-update', refresh);
    }
    const client = requireSupabase();
    const channel = client
      .channel(`bankprep-sync-${userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'tasks',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['day', userId] });
          void queryClient.invalidateQueries({
            queryKey: ['task-range', userId],
          });
          void queryClient.invalidateQueries({ queryKey: ['streak', userId] });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'timer_state',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['timer', userId] });
        },
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'mock_tests',
          filter: `user_id=eq.${userId}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: ['mocks', userId] });
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [queryClient, userId]);
}

export function AppShell() {
  const { user } = useAuth();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(initialCollapsed);
  useEffect(() => {
    const change = () => setCollapsed(initialCollapsed());
    window.addEventListener('sidebar-change', change);
    return () => window.removeEventListener('sidebar-change', change);
  }, []);
  const [menu, setMenu] = useState(false);
  const { root, preview, arrived } = useSectionGestures(menu, setMenu);
  const destination = preview && preview !== 'drawer' && preview !== location.pathname ? preview : null;
  const [settingsOpen, setSettingsOpen] = useState(false);

  useRealtimeStudySync();
  useEffect(() => {
    // Load a section on intent, without blocking the first dashboard paint.
    const loaded = new Set<string>();
    const preload = matchMedia('(pointer: coarse), (max-width: 767px)').matches
      ? undefined
      : window.setTimeout(() => {
          void import('@/pages/Progress').catch(() => undefined);
        }, 1600);
    const warm = (e: Event) => {
      const href = (e.target instanceof Element && e.target.closest('a')?.hash) || '';
      const section = href.split('/')[1]?.split('?')[0];
      if (loaded.has(section) || !Object.hasOwn(sectionLoaders, section)) return;
      loaded.add(section);
      void sectionLoaders[section]().catch(() => loaded.delete(section));
    };
    document.addEventListener('pointerover', warm, { passive: true });
    document.addEventListener('focusin', warm);
    return () => {
      clearTimeout(preload);
      document.removeEventListener('pointerover', warm);
      document.removeEventListener('focusin', warm);
    };
  }, []);

  useEffect(() => {
    // Warm adjacent code only. No hidden pages, data requests or active timers.
    const at = NAV_ITEMS.findIndex((item) => item.to === location.pathname);
    if (at < 0 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData)
      return;
    const idle = window.setTimeout(() => {
      if (document.hidden || !matchMedia('(pointer:coarse), (max-width:767px)').matches) return;
      const adjacent = new Set([NAV_ITEMS[at - 1]?.to.split('/')[1], NAV_ITEMS[at + 1]?.to.split('/')[1]]);
      for (const section of adjacent) {
        if (section && Object.hasOwn(sectionLoaders, section))
          void sectionLoaders[section]().catch(() => undefined);
      }
    }, 650);
    return () => clearTimeout(idle);
  }, [location.pathname]);

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  return (
    <Workspace key={user!.id} id={user!.id}>
      <div className="flex min-h-dvh w-full">
        <TimerRunner />
        <ThemeHydrator />
        <ReminderRunner />
        <motion.div
          initial={false}
          animate={{ width: collapsed ? 76 : 248 }}
          transition={{
            type: 'spring',
            stiffness: 380,
            damping: 36,
            mass: 0.8,
          }}
          className="hidden shrink-0 md:block"
        >
          <div className="fixed inset-y-0 left-0 z-40 h-dvh" style={{ width: 'inherit' }}>
            <Sidebar
              collapsed={collapsed}
              onToggle={toggleCollapsed}
              onOpenSettings={() => setSettingsOpen(true)}
            />
          </div>
        </motion.div>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="study-topbar sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line/70 bg-bg/80 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex items-center gap-1.5 md:hidden">
                <button
                  aria-label="Open navigation"
                  onClick={() => setMenu(true)}
                  aria-expanded={menu}
                  className="p-1"
                >
                  <Menu size={19} />
                </button>
                <Brand />
              </div>
              <h1 key={location.pathname} className="section-name hidden min-w-0 md:block">
                <ShinyText text={pageTitle(location.pathname)} />
              </h1>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <QuickJump />
              <SyncIndicator />
              <ThemeMenu />
              <ThemeToggle />
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                aria-label="Open settings"
                title="Settings"
                className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface/60 text-muted transition-colors hover:bg-surface-2 hover:text-ink md:hidden"
              >
                <SettingsIcon className="h-4 w-4" />
              </button>
            </div>
          </header>

          <main
            ref={root}
            className="mx-auto w-full max-w-[1500px] flex-1 px-4 pb-28 pt-4 sm:px-6 sm:pt-5 lg:px-8 lg:pt-6 md:pb-10"
          >
            {[location.pathname, ...(destination ? [destination] : [])].map((path, i) => (
              <div
                key={path}
                ref={(node) => {
                  if (node) node.inert = i > 0;
                }}
                className={i ? 'swipe-preview' : arrived === path ? 'swipe-arrived' : 'page-enter'}
                data-pane={i ? 'preview' : 'current'}
                aria-hidden={i ? true : undefined}
              >
                <SectionPage location={i ? path : location} />
              </div>
            ))}
            {preview === 'drawer' && (
              <div
                className="drawer-preview"
                aria-hidden="true"
                ref={(node) => {
                  if (node) node.inert = true;
                }}
              >
                <div className="drawer-shadow" />
                <div className="drawer-face bg-surface">
                  <h2 className="text-base font-semibold">Study Tracker</h2>
                  <p className="text-sm text-muted">Study tools and subjects</p>
                  <DrawerLinks close={() => setMenu(false)} />
                </div>
              </div>
            )}
          </main>
        </div>

        <MobileNav />
        <Dialog open={menu} onOpenChange={setMenu}>
          <DialogContent className="section-drawer">
            <DialogTitle>Study Tracker</DialogTitle>
            <DialogDescription>Study tools and subjects</DialogDescription>
            <DrawerLinks close={() => setMenu(false)} />
          </DialogContent>
        </Dialog>
        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
          </Suspense>
        )}
      </div>
    </Workspace>
  );
}

function DrawerLinks({ close }: { close: () => void }) {
  return (
    <nav>
      {NAV_ITEMS.map((n) => (
        <NavLink
          onClick={close}
          className="flex items-center gap-3 rounded-lg p-3 text-sm aria-[current=page]:bg-accent/15"
          key={n.to}
          to={n.to}
        >
          <n.icon size={16} />
          {n.label}
        </NavLink>
      ))}
    </nav>
  );
}
