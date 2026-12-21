import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { CheckCircle2, RefreshCw, WifiOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Registers the generated service worker and shows a small prompt when a new
 * version is ready. Auto-update is off so a reload never interrupts a running
 * timer or an unsaved form.
 */
export function PWAUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check quietly for a new build every hour while the tab stays open.
      window.setInterval(
        () => {
          void registration.update().catch(() => undefined);
        },
        60 * 60 * 1000,
      );
    },
  });

  useEffect(() => {
    if (!offlineReady || needRefresh) return;
    const id = window.setTimeout(() => setOfflineReady(false), 5000);
    return () => window.clearTimeout(id);
  }, [offlineReady, needRefresh, setOfflineReady]);

  const visible = needRefresh || offlineReady;

  return (
    <AnimatePresence>
      {visible ? (
        <motion.div
          key={needRefresh ? 'update' : 'offline-ready'}
          initial={{ opacity: 0, y: 14, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.15 } }}
          transition={{ type: 'spring', stiffness: 380, damping: 30, mass: 0.7 }}
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(6.1rem+env(safe-area-inset-bottom))] left-4 right-4 z-[80] rounded-2xl border border-line bg-surface-2/95 p-3.5 shadow-floating backdrop-blur-xl md:bottom-5 md:left-auto md:right-5 md:w-[370px]"
        >
          <div className="flex items-start gap-3">
            <span
              className={
                needRefresh
                  ? 'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-accent/25 bg-accent/10 text-accent'
                  : 'mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-success/25 bg-success/10 text-success'
              }
            >
              {needRefresh ? <RefreshCw className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold leading-5 text-ink">
                {needRefresh ? 'A new version of Study Tracker is ready' : 'Study Tracker is ready to open offline'}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                {needRefresh ? (
                  'Update now to load the latest fixes. Your saved tasks and timer stay in your account.'
                ) : (
                  <>
                    <WifiOff className="mr-1 inline h-3 w-3 align-[-2px]" />
                    App files are saved on this device. Cloud data still needs a connection; offline task changes
                    queue and sync later.
                  </>
                )}
              </p>
              {needRefresh ? (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => void updateServiceWorker(true)}>
                    <RefreshCw className="h-3.5 w-3.5" /> Update now
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setNeedRefresh(false)}>
                    Later
                  </Button>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => {
                if (needRefresh) setNeedRefresh(false);
                if (offlineReady) setOfflineReady(false);
              }}
              className="focus-ring grid h-7 w-7 shrink-0 place-items-center rounded-md text-faint transition-colors hover:bg-surface-3 hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
