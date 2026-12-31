import type { Task } from '@/types/database.types';
import { round1, type DailySeriesPoint } from './calculations';
import {
  formatDayAndDate,
  formatDuration,
  formatShortDate,
  formatTime12h,
  minutesToTime,
  timeToMinutes,
} from './date-utils';

type Session = Pick<
  Task,
  | 'is_break'
  | 'scheduled_date'
  | 'scheduled_start'
  | 'scheduled_end'
  | 'actual_minutes'
  | 'completion_percentage'
>;

// Daily totals come from the same records as the dashboard. Only scheduled
// study slots have clock labels. Empty calendar days aren't zero observations.
export function scheduledProgress(series: DailySeriesPoint[], tasks: Session[]) {
  const groups = new Map<string, Session[]>();
  for (const task of tasks) {
    if (task.is_break || !task.scheduled_start || !task.scheduled_end) continue;
    const group = groups.get(task.scheduled_date) ?? [];
    group.push(task);
    groups.set(task.scheduled_date, group);
  }
  const days = series.filter((day) => !day.isFuture && !day.isRestDay && groups.has(day.date));
  return days.flatMap((day) => {
    const slots = groups
      .get(day.date)!
      .sort((a, b) => timeToMinutes(a.scheduled_start) - timeToMinutes(b.scheduled_start));
    const detail =
      formatDayAndDate(day.date) +
      ' · ' +
      formatDuration(day.actualMinutes) +
      ' recorded / ' +
      formatDuration(day.plannedMinutes) +
      ' planned';
    const hours = slots.map(
      (slot) =>
        formatTime12h(slot.scheduled_start) +
        '–' +
        formatTime12h(slot.scheduled_end) +
        ' · ' +
        round1(slot.completion_percentage) +
        '%',
    );
    if (days.length > 1)
      return [
        {
          label: formatShortDate(day.date),
          value: round1(day.completionPct),
          badge: day.completedCount + '/' + day.academicCount + ' sessions done',
          detail,
          hours,
        },
      ];

    // For a single scheduled date, follow the day's cumulative credit at
    // each session boundary. Never invent a timestamp during a gap or break.
    let credit = 0;
    return [
      {
        label: formatTime12h(slots[0].scheduled_start),
        value: 0,
        badge: 'Start of plan',
        detail,
        hours: [] as string[],
      },
      ...slots.map((slot, index) => {
        credit += Math.max(0, Math.min(100, slot.completion_percentage));
        return {
          label: formatTime12h(slot.scheduled_end),
          interval: {
            start: timeToMinutes(slot.scheduled_start),
            end: timeToMinutes(slot.scheduled_end),
          },
          value: round1(credit / slots.length),
          badge: 'Session ' + (index + 1) + '/' + slots.length,
          detail,
          hours: [hours[index]],
        };
      }),
    ];
  });
}

// Interpolate only within a session. The next segment resumes after any break.
export function scheduleStamp(interval: { start: number; end: number }, fraction: number) {
  const offset = Math.max(0, Math.min(1, fraction));
  return formatTime12h(minutesToTime(Math.round(interval.start + (interval.end - interval.start) * offset)));
}
