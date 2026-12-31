import { expect, it } from 'vitest';
import { scheduledProgress, scheduleStamp, timeInSlots } from '../scheduledProgress';
import type { DailySeriesPoint } from '../calculations';

const day = (date: string, completionPct: number): DailySeriesPoint => ({
  date,
  completionPct,
  academicCount: 2,
  completedCount: completionPct === 50 ? 1 : 0,
  actualMinutes: 20,
  plannedMinutes: 60,
  studied: completionPct > 0,
  isFuture: false,
  isRestDay: false,
});
const morning = {
  scheduled_date: '2026-12-19',
  scheduled_start: '09:20',
  scheduled_end: '09:50',
  is_break: false,
  completion_percentage: 100,
  actual_minutes: 20,
};
const lunch = {
  ...morning,
  is_break: true,
  scheduled_start: '12:30',
  scheduled_end: '13:00',
};
const evening = {
  ...morning,
  scheduled_start: '16:20',
  scheduled_end: '16:50',
  completion_percentage: 50,
};

it('uses the real session boundaries and partial credit, skipping the midday gap', () => {
  const points = scheduledProgress([day(morning.scheduled_date, 75)], [evening, lunch, morning]);
  expect(points.map((p) => p.label)).toEqual(['9:20 AM', '9:50 AM', '4:50 PM']);
  expect(points.map((p) => p.value)).toEqual([0, 50, 75]);
  expect(points[2].date).toBe('19 Dec');
});
it('distinguishes calendar gaps from scheduled zeroes', () => {
  const later = '2026-12-23';
  const series = [day('2026-12-01', 0), day(morning.scheduled_date, 75), day('2026-12-20', 0), day(later, 0)];
  const data = scheduledProgress(series, [
    morning,
    lunch,
    evening,
    { ...morning, scheduled_date: later, completion_percentage: 0 },
  ]);
  expect(data.map((p) => p.value)).toEqual([0, 75, 0, 0]);
  expect(data[2].empty).toBe(true);
  expect(data[2].slots).toBeUndefined();
  expect(data[2].badge).toBeUndefined();
  expect(data[3].empty).toBeUndefined();
  expect(timeInSlots(data[1].slots!, 0.75)).toBe('4:35 PM');
  expect(scheduledProgress(series, [lunch]).map((p) => p.value)).toEqual([0, 0, 0, 0]);
});

it('keeps pointer estimates inside the scheduled slot and away from rest periods', () => {
  const points = scheduledProgress([day(morning.scheduled_date, 75)], [evening, lunch, morning]);
  const [, first, second] = points;
  if (!first.interval || !second.interval) throw new Error('Missing session times');
  expect(scheduleStamp(first.interval, 0.5)).toBe('9:35 AM');
  expect(scheduleStamp(second.interval, 0.5)).toBe('4:35 PM');
  expect(scheduleStamp(second.interval, 0)).toBe('4:20 PM');
});
