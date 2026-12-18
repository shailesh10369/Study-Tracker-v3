import { callTimerEvent as startTimer, type TimerEventArgs, type TimerEventResponse } from './database';
import { requireSupabase } from './supabase';
import { AppError } from './errors';
import type { TimerPhase, TimerState } from '@/types/database.types';

export type { TimerEventArgs };

export interface TimerActionResult {
  queued: boolean;
  state: TimerState;
  finishedPhase?: TimerPhase | null;
  seconds: number;
  alreadyApplied?: boolean;
}

export async function callTimerEvent(
  args: TimerEventArgs,
  startedAt?: string | null,
): Promise<TimerEventResponse> {
  if (args.action === 'start') return startTimer(args);
  if (!startedAt) throw new AppError('No session selected. Refresh the timer.');
  const { data, error } = await requireSupabase().rpc('timer_event_checked', {
    p_action: args.action,
    p_started_at: startedAt,
    p_operation_id: args.operationId ?? null,
    p_at: args.at ?? null,
  });
  if (error) throw error;
  if (!data?.state) throw new AppError('The timer did not return a valid state.');
  return data;
}

export function elapsedAt(state: TimerState | null, nowMs: number) {
  if (!state || state.status === 'idle') return 0;
  const segment =
    state.status === 'running' && state.segment_started_at
      ? Math.max(0, (nowMs - Date.parse(state.segment_started_at)) / 1000)
      : 0;
  return Math.min(state.target_seconds || 86400, state.accumulated_seconds + segment);
}
