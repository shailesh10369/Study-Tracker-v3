import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/useAuth';
import { useSync } from '@/features/sync/useSync';
import { useToast } from '@/components/ui/useToast';
import { useSettings, useTimerStateQuery } from '@/hooks/useStudyData';
import { clamp } from '@/lib/calculations';
import { queryKeys } from '@/lib/database';
import { callTimerEvent, elapsedAt, type TimerActionResult, type TimerEventArgs } from '@/lib/timer-client';
import { formatClock } from '@/lib/date-utils';
import { supabaseConfig } from '@/lib/supabase';
import { usePreferences } from '@/features/records/usePreferences';
import { AppError, isNetworkError, toAppError } from '@/lib/errors';
import { notifyBrowser } from '@/lib/notifications';
import {
  cacheSet,
  enqueueOutbox,
  isOnline,
  newOperationId,
  optimisticTimerState,
  setSyncMeta,
} from '@/lib/offline';
import type { TimerMode, TimerPhase, TimerState } from '@/types/database.types';
import { useStandaloneTimer } from './standalone';

export const DEFAULT_TIMER_SETTINGS = {
  pomodoro_focus_minutes: 25,
  pomodoro_short_break_minutes: 5,
  pomodoro_long_break_minutes: 15,
};

// A dashboard can mount multiple timer views. Only the app-level runner
// should refetch state from other tabs. Local SQL already broadcasts writes.
const thisTab = Math.random().toString(36).slice(2);

function taskStorageKey(userId: string): string {
  return `bankprep.timerTask.${userId}`;
}

export interface StartTimerOptions {
  countdownMinutes?: number;
}

/**
 * Timestamp-based focus timer. The database stores the current segment start
 * and accumulated seconds; this hook only derives the display locally. It
 * writes to Supabase on meaningful events only (start, pause, resume, finish,
 * reset), never every second.
 */
export function useTimer(autoRun = false, tickDisplay = true) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { prefs } = usePreferences(userId);
  const channelRef = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (!supabaseConfig.configured || typeof BroadcastChannel === 'undefined' || !userId) return;
    const channel = new BroadcastChannel('bankprep.timer.' + userId);
    channelRef.current = channel;
    channel.onmessage = (event) => {
      if (!autoRun || event.data === thisTab) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.timer(userId) });
      void queryClient.invalidateQueries({ queryKey: ['day', userId] });
      void queryClient.invalidateQueries({ queryKey: ['sessions', userId] });
    };
    return () => {
      channel.close();
      channelRef.current = null;
    };
  }, [userId, queryClient, autoRun]);
  const sync = useSync();
  const { toast } = useToast();
  const { data: studyTimer = null, isLoading } = useTimerStateQuery();
  const standalone = useStandaloneTimer(userId);
  const timerState = standalone.state ?? studyTimer;
  const { data: settings } = useSettings();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [autoKey, setAutoKey] = useState<string | null>(null);
  const autoFinishRef = useRef<string | null>(null);
  const taskRef = useRef<string | null>(null);
  const stateRef = useRef<TimerState | null>(timerState);
  const elapsedRef = useRef(0);

  const pomodoro = {
    focus: settings?.pomodoro_focus_minutes ?? DEFAULT_TIMER_SETTINGS.pomodoro_focus_minutes,
    short: settings?.pomodoro_short_break_minutes ?? DEFAULT_TIMER_SETTINGS.pomodoro_short_break_minutes,
    long: settings?.pomodoro_long_break_minutes ?? DEFAULT_TIMER_SETTINGS.pomodoro_long_break_minutes,
  };

  // Remember which task the current Pomodoro belongs to, even through a refresh.
  useEffect(() => {
    if (timerState?.phase === 'focus' && timerState.task_id) {
      taskRef.current = timerState.task_id;
      try {
        sessionStorage.setItem(taskStorageKey(userId), timerState.task_id);
      } catch {
        // sessionStorage may be blocked; the ref still works for this page.
      }
    }
  }, [timerState?.phase, timerState?.task_id, userId]);

  useEffect(() => {
    if (taskRef.current || !userId) return;
    try {
      taskRef.current = sessionStorage.getItem(taskStorageKey(userId));
    } catch {
      // ignore
    }
  }, [userId]);

  // Tick only while a timer is running. Paused timers need no interval.
  useEffect(() => {
    if ((!autoRun && !tickDisplay) || !timerState || timerState.status !== 'running') return;
    const tick = () => {
      if (autoRun || !document.hidden) setNowMs(Date.now());
    };
    tick();
    const id = window.setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => {
      document.removeEventListener('visibilitychange', tick);
      window.clearInterval(id);
    };
  }, [timerState, autoRun, tickDisplay]);

  const elapsedSeconds = useMemo(() => {
    return elapsedAt(timerState, nowMs);
  }, [timerState, nowMs]);

  const remainingSeconds =
    timerState && timerState.target_seconds > 0 ? Math.max(0, timerState.target_seconds - elapsedSeconds) : 0;
  const displaySeconds =
    timerState?.mode === 'stopwatch' ? Math.floor(elapsedSeconds) : Math.ceil(remainingSeconds);
  const progress =
    timerState && timerState.target_seconds > 0 ? clamp(elapsedSeconds / timerState.target_seconds, 0, 1) : 0;

  stateRef.current = timerState;
  elapsedRef.current = elapsedSeconds;

  const mutation = useMutation<
    TimerActionResult & { standalone?: boolean },
    unknown,
    TimerEventArgs & { auto?: boolean }
  >({
    networkMode: 'always',
    mutationFn: async ({ auto, ...args }) => {
      const current = stateRef.current;
      if (standalone.state || (args.action === 'start' && args.phase === 'focus' && !args.taskId)) {
        if (args.action === 'start' && current && current.status !== 'idle') {
          throw new AppError('A timer is already active.');
        }
        const result = await standalone.apply(args, auto ? pomodoro : undefined);
        return {
          standalone: true,
          queued: false,
          alreadyApplied: !result,
          state: result?.next ?? optimisticTimerState(null, {}, userId),
          seconds: result?.seconds ?? 0,
        };
      }
      const opId = args.operationId ?? newOperationId();
      const endedAt = args.at ?? new Date().toISOString();

      const queueOfflineFinish = async (): Promise<TimerActionResult> => {
        await enqueueOutbox(userId, {
          id: opId,
          kind: 'timer_finish',
          endedAt,
          startedAt: current?.started_at ?? undefined,
        });
        const queuedState = optimisticTimerState(
          current,
          {
            status: 'idle',
            phase: 'focus',
            task_id: null,
            started_at: null,
            segment_started_at: null,
            accumulated_seconds: 0,
            target_seconds: 0,
          },
          userId,
        );
        return {
          queued: true,
          state: queuedState,
          finishedPhase: current?.phase ?? null,
          seconds: Math.floor(elapsedRef.current),
        };
      };

      if (supabaseConfig.configured && !isOnline()) {
        if (args.action === 'finish' && current && current.status !== 'idle') return queueOfflineFinish();
        throw new AppError('You are offline. Timer controls need a connection.', { code: 'NETWORK' });
      }

      try {
        const response = await callTimerEvent(
          {
            ...args,
            operationId: opId,
            at: args.action === 'finish' ? endedAt : null,
          },
          current?.started_at,
        );
        return {
          queued: false,
          state: response.state,
          finishedPhase: response.finished_phase ?? null,
          seconds: response.seconds ?? 0,
          alreadyApplied: response.already_applied,
        };
      } catch (error) {
        if (
          supabaseConfig.configured &&
          isNetworkError(error) &&
          args.action === 'finish' &&
          current &&
          current.status !== 'idle'
        ) {
          return queueOfflineFinish();
        }
        throw error;
      }
    },
    onSuccess: async (result, args) => {
      if (result.standalone) return;
      queryClient.setQueryData(queryKeys.timer(userId), result.state);
      void cacheSet(userId, 'timer', result.state);
      if (result.queued) return;
      channelRef.current?.postMessage(thisTab);

      await setSyncMeta(userId, { lastSyncedAt: new Date().toISOString() });
      if (args.action === 'start' && result.state.phase === 'focus' && result.state.task_id) {
        taskRef.current = result.state.task_id;
        try {
          sessionStorage.setItem(taskStorageKey(userId), result.state.task_id);
        } catch {
          // ignore
        }
      }
      if (args.action === 'finish') {
        void queryClient.invalidateQueries({ queryKey: ['sessions', userId] });
        void queryClient.invalidateQueries({ queryKey: ['day', userId] });
        void queryClient.invalidateQueries({ queryKey: ['task-range', userId] });
        void queryClient.invalidateQueries({ queryKey: ['streak', userId] });
      }
      void sync.refreshState();
    },
  });

  const finishNow = useCallback(
    async (auto = false) => {
      const current = stateRef.current;
      if (!current || current.status === 'idle') return;
      const finishedPhase: TimerPhase = current.phase;
      const mode = current.mode;
      try {
        const result = await mutation.mutateAsync({
          action: 'finish',
          auto,
          operationId: newOperationId(),
          // Postgres keeps microseconds while Date.parse floors the starting
          // timestamp to milliseconds. Let automatic expiry reach the full
          // second even at the exact JS deadline. The RPC caps at the target.
          at: new Date(Date.now() + (auto ? 1 : 0)).toISOString(),
        });
        if (result.alreadyApplied) return;
        if (result.standalone) {
          const title = !auto
            ? 'Timer stopped'
            : mode === 'countdown'
              ? 'Countdown complete'
              : finishedPhase === 'focus'
                ? 'Focus block complete'
                : 'Break finished';
          const description =
            result.state.status === 'running'
              ? { focus: 'Focus', short_break: 'Short break', long_break: 'Long break' }[result.state.phase] +
                ' started for ' +
                result.state.target_seconds / 60 +
                ' min.'
              : formatClock(result.seconds) + ' elapsed. Study totals are unchanged.';
          toast({ variant: 'success', title, description });
          if (
            auto &&
            settings?.notifications_enabled &&
            (finishedPhase === 'focus' ? prefs.timerAlert : prefs.breakAlert)
          ) {
            notifyBrowser(title, description, 'standalone-finished');
          }
          return;
        }
        if (result.queued) {
          toast({
            variant: 'info',
            title: 'Session saved on this device',
            description: 'It will sync to your account when the connection returns.',
          });
          return;
        }

        if (finishedPhase === 'focus') {
          const elapsed = formatClock(result.seconds);
          toast({
            variant: 'success',
            title: result.seconds ? (auto ? 'Focus block complete' : 'Focus session saved') : 'Timer stopped',
            description: result.seconds
              ? `${elapsed} of focused work recorded.`
              : 'Less than a second elapsed.',
          });
          if (prefs.timerAlert && settings?.notifications_enabled)
            notifyBrowser('Focus session saved', `${elapsed} of focused work recorded.`, 'focus-finished');
        } else {
          toast({
            variant: 'success',
            title: 'Break finished',
            description: 'Ready for the next focus block?',
          });
          if (prefs.breakAlert && settings?.notifications_enabled)
            notifyBrowser('Break finished', 'Your next focus block is ready when you are.', 'break-finished');
        }

        // Pomodoro cycle: focus -> short/long break -> focus with the same task.
        if (auto && mode === 'pomodoro') {
          if (finishedPhase === 'focus') {
            const cycle = result.state.cycle_count;
            const nextPhase: TimerPhase = cycle > 0 && cycle % 4 === 0 ? 'long_break' : 'short_break';
            const minutes = nextPhase === 'long_break' ? pomodoro.long : pomodoro.short;
            try {
              const next = await mutation.mutateAsync({
                action: 'start',
                mode: 'pomodoro',
                phase: nextPhase,
                taskId: current.task_id,
                targetSeconds: minutes * 60,
              });
              if (!next.queued) {
                autoFinishRef.current = null;
                toast({
                  variant: 'info',
                  title: nextPhase === 'long_break' ? 'Long break started' : 'Short break started',
                  description: `${minutes} minutes. Stand up and rest your eyes.`,
                });
              }
            } catch (error) {
              toast({
                variant: 'warning',
                title: 'Break could not start automatically',
                description: toAppError(error).userMessage,
              });
            }
          } else if (finishedPhase === 'short_break' || finishedPhase === 'long_break') {
            const resumeTaskId = current.task_id ?? taskRef.current;
            if (resumeTaskId) {
              try {
                const next = await mutation.mutateAsync({
                  action: 'start',
                  mode: 'pomodoro',
                  phase: 'focus',
                  taskId: resumeTaskId,
                  targetSeconds: pomodoro.focus * 60,
                });
                if (!next.queued) autoFinishRef.current = null;
              } catch (error) {
                toast({
                  variant: 'warning',
                  title: 'Next focus block could not start',
                  description: toAppError(error).userMessage,
                });
              }
            }
          }
        }
      } catch (error) {
        toast({
          variant: 'error',
          title: 'Timer could not finish',
          description: toAppError(error).userMessage,
        });
      }
    },
    [
      mutation,
      pomodoro.focus,
      pomodoro.long,
      pomodoro.short,
      toast,
      prefs.timerAlert,
      prefs.breakAlert,
      settings?.notifications_enabled,
    ],
  );

  // Automatic finish for Countdown and Pomodoro when the target is reached.
  useEffect(() => {
    if (!timerState || timerState.status !== 'running' || timerState.target_seconds <= 0) return;
    if (timerState.mode === 'stopwatch') return;
    if (!autoRun || remainingSeconds > 0) return;
    const key = `${timerState.updated_at}:${timerState.target_seconds}:${timerState.cycle_count}:${timerState.phase}`;
    if (autoFinishRef.current === key) return;
    autoFinishRef.current = key;
    setAutoKey(key);
    void finishNow(true);
  }, [autoRun, remainingSeconds, timerState, finishNow]);

  // Keep the auto-finish guard in sync when a new timer starts or the timer resets.
  useEffect(() => {
    if (!timerState || timerState.status === 'idle') autoFinishRef.current = null;
  }, [timerState]);

  const start = useCallback(
    async (mode: TimerMode, taskId: string | null, options?: StartTimerOptions) => {
      let targetSeconds = 0;
      if (mode === 'countdown') {
        const minutes = options?.countdownMinutes ?? pomodoro.focus;
        targetSeconds = Math.max(60, Math.round(minutes * 60));
      } else if (mode === 'pomodoro') {
        targetSeconds = pomodoro.focus * 60;
      }
      try {
        const result = await mutation.mutateAsync({
          action: 'start',
          mode,
          phase: 'focus',
          taskId,
          targetSeconds,
        });
        if (!result.queued) {
          autoFinishRef.current = null;
          taskRef.current = taskId;
        }
      } catch (error) {
        toast({
          variant: 'error',
          title: 'Timer could not start',
          description: toAppError(error).userMessage,
        });
      }
    },
    [mutation, pomodoro.focus, toast],
  );

  const pause = useCallback(async () => {
    try {
      await mutation.mutateAsync({ action: 'pause' });
    } catch (error) {
      toast({ variant: 'error', title: 'Timer could not pause', description: toAppError(error).userMessage });
    }
  }, [mutation, toast]);

  const resume = useCallback(async () => {
    try {
      await mutation.mutateAsync({ action: 'resume' });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Timer could not resume',
        description: toAppError(error).userMessage,
      });
    }
  }, [mutation, toast]);

  const reset = useCallback(async () => {
    try {
      await mutation.mutateAsync({ action: 'reset' });
      autoFinishRef.current = null;
      toast({
        variant: 'info',
        title: 'Timer reset',
        description: 'The elapsed time from this timer was discarded.',
      });
    } catch (error) {
      toast({ variant: 'error', title: 'Timer could not reset', description: toAppError(error).userMessage });
    }
  }, [mutation, toast]);

  return {
    state: timerState,
    isLoading: !standalone.state && isLoading,
    isStandalone: !!standalone.state,
    elapsedSeconds,
    remainingSeconds,
    displaySeconds,
    progress,
    isRunning: timerState?.status === 'running',
    isPaused: timerState?.status === 'paused',
    isIdle: !timerState || timerState.status === 'idle',
    isBusy: mutation.isPending,
    pendingAction: mutation.isPending ? (mutation.variables?.action ?? null) : null,
    pendingPhase: mutation.isPending ? (mutation.variables?.phase ?? null) : null,
    autoKey,
    pomodoro,
    start,
    pause,
    resume,
    finish: () => finishNow(false),
    reset,
  };
}

export type TimerController = ReturnType<typeof useTimer>;
