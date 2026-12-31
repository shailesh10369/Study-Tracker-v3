import { useEffect, useRef, useState } from 'react';
import type { Task, TimerMode } from '@/types/database.types';
import { useToast } from '@/components/ui/useToast';
import type { TimerController } from './useTimer';

/** The dashboard and full clock must use the same activity and duration rules. */
export function useTimerSetup(
  timer: TimerController,
  tasks: Task[],
  preferredTaskId: string | null,
  clockRequest?: string,
) {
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
  const { toast } = useToast();
  const prepared = useRef<string | undefined>(undefined);
  const planned = tasks.find((t) => t.id === selectedId)?.planned_minutes;
  // Only the clock action presets a countdown. A manual activity selection
  // must leave the user's mode and custom minutes alone.
  useEffect(() => {
    if (
      !clockRequest ||
      !selectedId ||
      !planned ||
      timer.isLoading ||
      timer.isBusy ||
      prepared.current === clockRequest
    )
      return;
    prepared.current = clockRequest;
    if (!timer.isIdle) {
      if (active?.task_id !== selectedId)
        toast({
          variant: 'warning',
          title: 'Finish or reset the current timer before switching tasks.',
        });
      return;
    }
    setMode('countdown');
    setDuration(String(planned));
  }, [clockRequest, selectedId, planned, timer.isBusy, timer.isLoading, timer.isIdle, active?.task_id, toast]);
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
  return {
    activeMode,
    setMode,
    duration,
    setDuration,
    valid,
    locked,
    toggle,
    id,
    task,
  };
}
