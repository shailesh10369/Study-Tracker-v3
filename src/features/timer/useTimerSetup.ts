import { useEffect, useState } from 'react';
import type { Task, TimerMode } from '@/types/database.types';
import type { TimerController } from './useTimer';

/** The dashboard and full clock must use the same activity and duration rules. */
export function useTimerSetup(timer: TimerController, tasks: Task[], preferredTaskId: string | null) {
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [duration, setDuration] = useState('25');
  const active = timer.isIdle ? null : timer.state;
  // Keep the chosen countdown when resetting after a reload or route change.
  useEffect(() => {
    if (!active) return;
    setMode(active.mode);
    if (active.mode === 'countdown') setDuration(String(active.target_seconds / 60));
  }, [active]);

  const selectedId = tasks.some((t) => t.id === preferredTaskId) ? preferredTaskId : null;
  const id = active ? active.task_id : selectedId;
  const task = tasks.find((t) => t.id === id);
  const activeMode = active?.mode ?? mode;
  const valid = Number.isInteger(+duration) && +duration >= 1 && +duration <= 1440;
  const locked = timer.isBusy || timer.isLoading || (timer.isIdle && activeMode === 'countdown' && !valid);
  const toggle = () => {
    if (locked) return;
    if (timer.isIdle) void timer.start(activeMode, id, { countdownMinutes: +duration });
    else if (timer.isRunning) void timer.pause();
    else void timer.resume();
  };
  return { activeMode, setMode, duration, setDuration, valid, locked, toggle, id, task };
}
