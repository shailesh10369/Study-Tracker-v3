import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useDay, useSettings, useRevisions } from '@/hooks/useStudyData';
import { getKolkataMinutes, getTodayKey, timeToMinutes, isWeekendKey } from '@/lib/date-utils';
import { notifyBrowser, isQuiet } from '@/lib/notifications';
import { usePreferences } from '@/features/records/usePreferences';
import { useStudyRecords } from '@/features/records/useStudyRecords';

export function ReminderRunner() {
  const id = useAuth().user!.id;
  const { toast } = useToast();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(interval);
  }, []);
  const day = getTodayKey(now);
  const { data: plan } = useDay(day),
    { data: settings } = useSettings(),
    { data: revisions } = useRevisions();
  const { prefs } = usePreferences(id);
  const { rows: words } = useStudyRecords<{ id: string; due: string }>(id, 'vocabulary');
  const { rows: notes } = useStudyRecords<{ id: string; due: string }>(id, 'awareness');
  useEffect(() => {
    const minute = getKolkataMinutes(now);
    if (!settings?.notifications_enabled || isQuiet(prefs, minute)) return;
    const send = (key: string, title: string, body: string) => {
      const tag = ['bp.notice', id, day, key].join('.');
      if (localStorage.getItem(tag)) return;
      localStorage.setItem(tag, '1');
      toast({ title, description: body, variant: 'info' });
      notifyBrowser(title, body, tag);
    };
    const lead = settings.notify_before_minutes;
    const tasks = plan?.tasks ?? [];
    for (const t of tasks) {
      if (t.is_break || !['pending', 'partial', 'not_started', 'in_progress'].includes(t.status)) continue;
      const start = timeToMinutes(t.scheduled_start) - minute,
        end = timeToMinutes(t.scheduled_end) - minute;
      if (prefs.lead && start > 0 && start <= lead)
        send('lead' + t.id, t.activity_name, 'Starts in ' + start + ' min');
      if (prefs.atStart && start === 0) send('start' + t.id, t.activity_name, 'Your study block starts now.');
      if (prefs.atEnd && start < 0 && end > 0 && end <= lead)
        send('end' + t.id, t.activity_name, end + ' min remaining');
    }
    const since = minute - timeToMinutes(prefs.start);
    if (since >= 0 && since < 30) {
      if (prefs.mock && prefs.weekend && isWeekendKey(day))
        send('mock', 'Weekend mock', 'Open your test platform and reserve time for analysis.');
      if (
        prefs.revision &&
        (revisions?.some((r) => r.status === 'pending' && r.revision_date <= day) ||
          [...words, ...notes].some((r) => r.due && r.due <= day))
      )
        send('rev', 'Revision due', 'Review today’s notes and flashcards.');
    }
    const left = timeToMinutes(prefs.end) - minute;
    if (
      prefs.pending &&
      left <= 30 &&
      left >= 0 &&
      tasks.some((t) => !t.is_break && ['partial', 'pending'].includes(t.status))
    )
      send('pending', 'Pending work', 'Review partial or pending sessions before leaving.');
  }, [day, id, now, plan, prefs, revisions, settings, toast, words, notes]);
  return null;
}
