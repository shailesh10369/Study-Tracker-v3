import { describe, expect, it } from 'vitest';
import { optimisticTask, optimisticTimerState } from '@/lib/offline';
import { elapsedAt } from '@/lib/timer-client';
import type { Task } from '@/types/database.types';
import { durationOf, reorder, schedule, type Slot } from './schedule';

const first: Slot = {
  id: 'a',
  activity_name: 'Calculation',
  subject_id: null,
  scheduled_start: '12:30',
  scheduled_end: '12:50',
  is_break: false,
};
const second: Slot = {
  ...first,
  id: 'b',
  activity_name: 'Arithmetic',
  scheduled_start: '12:50',
  scheduled_end: '13:15',
};
const third: Slot = {
  ...first,
  id: 'c',
  activity_name: 'Revision',
  scheduled_start: '13:30',
  scheduled_end: '14:00',
};
const slots = [first, second, third];

describe('single-day scheduling', () => {
  it('keeps the source schedule intact and rejects overlaps', () => {
    expect(() => schedule(slots, first, 28, false)).toThrow(/overlaps/);
    expect(first.scheduled_end).toBe('12:50');
    expect(() => schedule(slots, { ...second, scheduled_start: '12:45' }, 15, true)).toThrow(/overlaps/);
  });
  it('delays only the following activities that would overlap', () => {
    const adjusted = schedule(slots, first, 28, true);
    expect(adjusted[1].scheduled_start).toBe('12:58');
    expect(durationOf(adjusted[1])).toBe(25);
    expect(adjusted[2]).toEqual(third);
  });
  it('duplicates by placing a new untimed record with no task id', () => {
    const duplicate = schedule(slots, { ...first, id: null, scheduled_start: '14:00' }, 20, false);
    expect(duplicate).toHaveLength(4);
    expect(duplicate[3].scheduled_end).toBe('14:20');
    expect(duplicate[3].id).toBeNull();
  });
  it('preserves duration and gaps when dragging a session', () => {
    const result = reorder(slots, 2, 0);
    expect(result.map((s) => s.id)).toEqual(['c', 'a', 'b']);
    expect(result.map(durationOf)).toEqual([30, 20, 25]);
    expect(result.map((s) => s.scheduled_start)).toEqual(['12:30', '13:00', '13:35']);
  });
  it('rejects midnight rollover and invalid durations', () => {
    expect(() => schedule(slots, third, 800, false)).toThrow(/within this day/);
    expect(() => schedule(slots, first, -1, true)).toThrow(/minute/);
  });
});
describe('timer and offline task rules', () => {
  it('uses timestamps through refresh and freezes a paused timer', () => {
    const running = optimisticTimerState(
      null,
      {
        segment_started_at: '2026-01-01T00:00:00Z',
        accumulated_seconds: 30,
        status: 'running',
        target_seconds: 90,
      },
      'test',
    );
    const now = Date.parse('2026-01-01T00:00:38Z');
    expect(elapsedAt(JSON.parse(JSON.stringify(running)), now)).toBe(68);
    expect(elapsedAt(running, now + 300000)).toBe(90);
    expect(elapsedAt({ ...running, status: 'paused' }, now + 300000)).toBe(30);
  });
  it('separates lost minutes from work and resets credit when correcting completed', () => {
    const done = {
      ...first,
      status: 'completed',
      completion_percentage: 100,
      actual_minutes: 0,
      version: 1,
    } as Task;
    const missed = optimisticTask(done, { status: 'distracted', lost_minutes: 10 });
    expect(missed).toMatchObject({
      actual_minutes: 0,
      missed_reason: 'distracted',
      lost_minutes: 10,
      completion_percentage: 0,
    });
    expect(optimisticTask(missed, { status: 'completed' })).toMatchObject({
      lost_minutes: 0,
      completion_percentage: 100,
    });
  });
});
