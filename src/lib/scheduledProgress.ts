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

type Span = { start: number; end: number };
export type ProgressPoint = {
  label: string;
  value: number;
  detail?: string;
  badge?: string;
  date?: string;
  interval?: Span;
  slots?: Span[];
  missing?: boolean;
};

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
  const scheduled = series.filter((day) => !day.isFuture && !day.isRestDay && groups.has(day.date));
  if (!scheduled.length) return [];
  // Keep calendar gaps between observed days. A missing plan has no score.
  const days = series.slice(
    series.indexOf(scheduled[0]),
    series.indexOf(scheduled[scheduled.length - 1]) + 1,
  );
  return days.flatMap((day): ProgressPoint[] => {
    const slots = (groups.get(day.date) ?? []).sort(
      (a, b) => timeToMinutes(a.scheduled_start) - timeToMinutes(b.scheduled_start),
    );
    const date = formatShortDate(day.date);
    if (day.isRestDay || !slots.length) {
      const reason = day.isRestDay ? 'Rest day' : 'No plan saved';
      return [
        {
          label: date,
          value: 0,
          missing: true,
          badge: reason,
          detail: formatDayAndDate(day.date) + ' · ' + reason,
        },
      ];
    }
    const detail =
      formatDayAndDate(day.date) +
      ' · ' +
      formatDuration(day.actualMinutes) +
      ' recorded / ' +
      formatDuration(day.plannedMinutes) +
      ' planned';
    const spans = slots.map((slot) => ({
      start: timeToMinutes(slot.scheduled_start),
      end: timeToMinutes(slot.scheduled_end),
    }));
    if (days.length > 1)
      return [
        {
          label: formatShortDate(day.date),
          value: round1(day.completionPct),
          badge: day.completedCount + '/' + day.academicCount + ' sessions done',
          detail,
          slots: spans,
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
        date,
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
          date,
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

/** A position within a day represents scheduled minutes only, excluding gaps. */
export function timeInSlots(slots: Span[], fraction: number) {
  const duration = (item: Span) => Math.max(0, item.end - item.start);
  let remaining = slots.reduce((sum, item) => sum + duration(item), 0) * Math.min(1, Math.max(0, fraction));
  for (const slot of slots) {
    if (remaining <= duration(slot)) return scheduleStamp(slot, remaining / Math.max(1, duration(slot)));
    remaining -= duration(slot);
  }
  return slots.length ? scheduleStamp(slots[slots.length - 1], 1) : '';
}
