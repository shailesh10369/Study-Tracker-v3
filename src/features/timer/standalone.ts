import { useMemo, useSyncExternalStore } from 'react';
import { AppError } from '@/lib/errors';
import { elapsedAt, type TimerEventArgs } from '@/lib/timer-client';
import type { TimerState } from '@/types/database.types';

type Pomodoro = { focus: number; short: number; long: number };

// Standalone clocks never enter the study-session cache, RPC or offline queue.
// Store timestamps only on transitions, just like activity-linked timers.
export function nextStandaloneState(
  userId: string,
  current: TimerState | null,
  args: TimerEventArgs,
  now: number,
  autoCycle?: Pomodoro,
): TimerState | null {
  const stamp = new Date(now).toISOString();
  if (args.action === 'start') {
    if (current) throw new AppError('A timer is already active.');
    if (!args.mode || args.taskId) throw new AppError('Invalid standalone timer.');
    return {
      user_id: userId,
      task_id: null,
      mode: args.mode,
      status: 'running',
      phase: 'focus',
      started_at: stamp,
      segment_started_at: stamp,
      accumulated_seconds: 0,
      target_seconds: args.targetSeconds ?? 0,
      cycle_count: 0,
      created_at: stamp,
      updated_at: stamp,
    };
  }
  if (!current) return null;
  switch (args.action) {
    case 'pause':
      return {
        ...current,
        status: 'paused',
        accumulated_seconds: elapsedAt(current, now),
        segment_started_at: null,
        updated_at: stamp,
      };
    case 'resume':
      return { ...current, status: 'running', segment_started_at: stamp, updated_at: stamp };
    case 'reset':
      return null;
    case 'finish': {
      if (current.mode !== 'pomodoro' || !autoCycle) return null;
      const focusDone = current.phase === 'focus';
      const count = current.cycle_count + Number(focusDone);
      const longBreak = count % 4 === 0;
      const minutes = !focusDone ? autoCycle.focus : longBreak ? autoCycle.long : autoCycle.short;
      return {
        ...current,
        phase: !focusDone ? 'focus' : longBreak ? 'long_break' : 'short_break',
        status: 'running',
        cycle_count: count,
        target_seconds: minutes * 60,
        started_at: stamp,
        segment_started_at: stamp,
        accumulated_seconds: 0,
        updated_at: stamp,
      };
    }
  }
}

const changed = 'study-tracker:standalone-clock';
function subscribe(notify: () => void) {
  window.addEventListener('storage', notify);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener(changed, notify);
  };
}

export function useStandaloneTimer(userId: string) {
  const key = 'bp.standaloneTimer.' + userId;
  const read = () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const snapshot = useSyncExternalStore(subscribe, read);
  const state = useMemo(() => {
    if (!snapshot) return null;
    try {
      const value: TimerState = JSON.parse(snapshot);
      return value.user_id === userId &&
        value.task_id === null &&
        ['running', 'paused'].includes(value.status) &&
        ['pomodoro', 'countdown', 'stopwatch'].includes(value.mode)
        ? value
        : null;
    } catch {
      return null;
    }
  }, [snapshot, userId]);

  async function apply(args: TimerEventArgs, autoCycle?: Pomodoro) {
    const write = () => {
      // Two open tabs can both hit zero. Advance the clock exactly once.
      if (read() !== snapshot) return null;
      const now = Date.now();
      const next = nextStandaloneState(userId, state, args, now, autoCycle);
      if (next) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
      window.dispatchEvent(new Event(changed));
      return { next, seconds: Math.floor(elapsedAt(state, now)) };
    };
    return navigator.locks ? navigator.locks.request(key, write) : write();
  }

  return { state, apply };
}
