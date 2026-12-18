import { useEffect, type ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { usePreferences } from './usePreferences';
import { useEntries } from './useStudyRecords';
import { syncEntries } from './store';
import { bridgePractice, hydratePractice } from './practiceSync';
import { configureAlerts } from '@/lib/notifications';
import { useToast } from '@/components/ui/useToast';
export function Workspace({ id, children }: { id: string; children: ReactNode }) {
  const { prefs } = usePreferences(id);
  const { data } = useEntries(id);
  const { toast } = useToast();
  useEffect(() => {
    const html = document.documentElement;
    html.dataset.motion = prefs.motion;
    html.dataset.compact = String(prefs.compact);
    html.style.fontSize = prefs.font + 'px';
    configureAlerts(prefs);
    localStorage.setItem(
      'bp.defaults.' + id,
      JSON.stringify({ target: prefs.target, mode: prefs.mode, seconds: prefs.seconds }),
    );
    const visibility = () => {
      html.dataset.hidden = String(document.hidden);
    };
    visibility();
    document.addEventListener('visibilitychange', visibility);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
    };
  }, [prefs, id]);
  useEffect(() => {
    const cleanup = bridgePractice(id);
    let recent = 0;
    const refresh = () => {
      if (Date.now() - recent > 15000 && navigator.onLine) {
        recent = Date.now();
        void syncEntries(id);
      }
    };
    const reconnect = () => {
      recent = 0;
      refresh();
    };
    refresh();
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', refresh);
    return () => {
      cleanup();
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', refresh);
    };
  }, [id]);
  useEffect(() => {
    try {
      if (data) hydratePractice(id, data);
    } catch {
      toast({
        variant: 'warning',
        title: 'Practice storage full',
        description: 'Export your backup before freeing up space.',
      });
    }
  }, [data, id, toast]);
  return (
    <MotionConfig
      reducedMotion={prefs.motion === 'Full' ? 'user' : 'always'}
      transition={prefs.motion === 'Off' ? { duration: 0 } : undefined}
    >
      {children}
    </MotionConfig>
  );
}
