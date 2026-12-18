import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cacheGet,
  cacheSet,
  clearUserCache,
  enqueueOutbox,
  getOutbox,
  getOutboxCounts,
  optimisticTask,
  optimisticTimerState,
  removeOutbox,
} from '@/lib/offline';
import type { Task, TimerState } from '@/types/database.types';

const baseTask: Task = {
  id: 'task-1',
  user_id: 'user-a',
  daily_plan_id: 'plan-1',
  subject_id: null,
  topic_id: null,
  activity_name: 'Maths practice',
  scheduled_date: '2026-12-15',
  scheduled_start: '14:15',
  scheduled_end: '15:15',
  planned_minutes: 60,
  actual_minutes: 0,
  status: 'partial',
  completion_percentage: 50,
  missed_reason: null,
  notes: null,
  attempted_questions: 0,
  correct_answers: 0,
  incorrect_answers: 0,
  original_task_id: null,
  topic_key: null,
  is_break: false,
  version: 3,
  created_at: '2026-12-15T00:00:00Z',
  updated_at: '2026-12-15T00:00:00Z',
};

let counter = 0;
function opId(): string {
  counter += 1;
  return `test-op-${Date.now()}-${counter}`;
}

describe('offline read cache', () => {
  beforeEach(() => {
    counter += 1;
  });

  it('scopes cached values by user and clears only that user', async () => {
    const sharedKey = `day:2026-12-15:${counter}`;
    await cacheSet('user-a', sharedKey, { value: 'A' });
    await cacheSet('user-b', sharedKey, { value: 'B' });
    expect((await cacheGet<{ value: string }>('user-a', sharedKey))?.value.value).toBe('A');
    await clearUserCache('user-a');
    expect(await cacheGet('user-a', sharedKey)).toBeNull();
    expect((await cacheGet<{ value: string }>('user-b', sharedKey))?.value.value).toBe('B');
    await clearUserCache('user-b');
  });
});

describe('offline outbox', () => {
  it('keeps operations per user in creation order and removes them', async () => {
    const user = `outbox-user-${Date.now()}-${counter}`;
    const first = await enqueueOutbox(user, {
      id: opId(),
      kind: 'task_update',
      taskId: 't1',
      patch: { status: 'completed' },
      expectedVersion: 1,
    });
    const second = await enqueueOutbox(user, {
      id: opId(),
      kind: 'reschedule_task',
      taskId: 't2',
      targetDate: '2026-12-20',
    });
    const ops = await getOutbox(user);
    expect(ops.map((o) => o.id)).toEqual([first.id, second.id]);
    expect(await getOutboxCounts(user)).toEqual({ pending: 2, failed: 0 });
    await removeOutbox(first.id);
    expect((await getOutbox(user)).map((o) => o.id)).toEqual([second.id]);
    expect(await getOutbox('someone-else')).toEqual([]);
    await removeOutbox(second.id);
  });
});

describe('optimistic task mirror of server rules', () => {
  it('sets 100 for completed, 0 for not_started and clears missed reason', () => {
    const completed = optimisticTask(baseTask, { status: 'completed' });
    expect(completed.completion_percentage).toBe(100);
    expect(completed.missed_reason).toBeNull();
    expect(completed.version).toBe(4);
    const notStarted = optimisticTask({ ...baseTask, missed_reason: 'tired' }, { status: 'not_started' });
    expect(notStarted.completion_percentage).toBe(0);
    expect(notStarted.missed_reason).toBeNull();
  });

  it('requires an explicit percentage for partial and keeps prior credit for pending/slept', () => {
    const partial = optimisticTask(baseTask, { status: 'partial', completion_percentage: 75 });
    expect(partial.completion_percentage).toBe(75);
    const unchanged = optimisticTask(baseTask, { status: 'partial' });
    expect(unchanged.completion_percentage).toBe(50);
    const pending = optimisticTask(baseTask, { status: 'pending' });
    expect(pending.completion_percentage).toBe(50);
    expect(pending.missed_reason).toBeNull();
    const slept = optimisticTask(baseTask, { status: 'slept' });
    expect(slept.completion_percentage).toBe(50);
    expect(slept.missed_reason).toBe('slept');
  });

  it('trims notes and updates only the provided optional fields', () => {
    const updated = optimisticTask(baseTask, { notes: '  revise percentages  ', attempted_questions: 20 });
    expect(updated.notes).toBe('revise percentages');
    expect(updated.attempted_questions).toBe(20);
    expect(updated.actual_minutes).toBe(0);
  });
});

describe('optimistic timer state', () => {
  it('creates an idle state when none exists and merges patches', () => {
    const state = optimisticTimerState(
      null,
      { status: 'running', mode: 'pomodoro', target_seconds: 1500 },
      'user-x',
    );
    expect(state.user_id).toBe('user-x');
    expect(state.status).toBe('running');
    expect(state.accumulated_seconds).toBe(0);
    const idle: TimerState = optimisticTimerState(state, { status: 'idle', segment_started_at: null }, 'user-x');
    expect(idle.status).toBe('idle');
    expect(idle.target_seconds).toBe(1500);
  });
});
