import { useEffect, useState } from 'react';
import { useTimerStateQuery } from '@/hooks/useStudyData';
import { getKolkataMinutes, getTodayKey, timeToMinutes } from '@/lib/date-utils';
import type { Task } from '@/types/database.types';

// Subscribe once per list, never once per row. A running focus session
// takes priority over the scheduled slot, including a session started early.
export function useLiveTaskId(tasks: Task[]) {
  const { data: timer } = useTimerStateQuery();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const date = getTodayKey(now);
  const minutes = getKolkataMinutes(now);
  const live = timer?.status === 'running' && timer.phase === 'focus' ? timer.task_id : null;
  return tasks.find(
    (t) =>
      t.scheduled_date === date &&
      !t.is_break &&
      !['completed', 'rescheduled', 'skipped'].includes(t.status) &&
      (live
        ? t.id === live
        : timeToMinutes(t.scheduled_start) <= minutes && minutes < timeToMinutes(t.scheduled_end)),
  )?.id;
}
