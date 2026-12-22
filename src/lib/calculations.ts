import type { MockSection, MockTest, Task } from '@/types/database.types';
import { dateKeyRange, getTodayKey, timeToMinutes } from './date-utils';

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function computeAccuracy(correct: number, incorrect: number): number | null {
  const attempted = correct + incorrect;
  if (attempted <= 0) return null;
  return (correct / attempted) * 100;
}

// ---------------------------------------------------------------------------
// Daily progress
// ---------------------------------------------------------------------------
export interface DayStats {
  totalCount: number;
  academicCount: number;
  completedCount: number;
  partialCount: number;
  pendingCount: number;
  missedCount: number;
  plannedMinutes: number;
  actualMinutes: number;
  remainingMinutes: number;
  /** Sum of fractions / applicable academic tasks * 100. Breaks are excluded. */
  completionPct: number;
  /** Completion of elapsed sessions only, or of all sessions for past days. */
  elapsedCompletionPct: number;
  elapsedCount: number;
  futureCount: number;
  hasAcademic: boolean;
  isRestDay: boolean;
  studied: boolean;
  creditSum: number;
}

export type DayRelation = 'today' | 'past' | 'future';

export function completionFraction(task: Task): number {
  if (task.is_break) return 0;
  return clamp(task.completion_percentage / 100, 0, 1);
}

/**
 * Completion is the average of recorded task fractions over applicable academic
 * tasks. Walking breaks and other breaks are excluded. Actual study minutes are
 * kept separate from completion.
 */
export function calculateDayStats(
  tasks: Task[],
  options: { nowMinutes?: number; relation?: DayRelation; isRestDay?: boolean } = {},
): DayStats {
  const { nowMinutes = 0, relation = 'today', isRestDay = false } = options;
  const academic = tasks.filter((t) => !t.is_break);

  let creditSum = 0;
  let completedCount = 0;
  let partialCount = 0;
  let pendingCount = 0;
  let missedCount = 0;
  let plannedMinutes = 0;
  let actualMinutes = 0;
  let elapsedCredit = 0;
  let elapsedCount = 0;
  let futureCount = 0;

  for (const task of tasks) {
    const ended =
      relation === 'past' || (relation === 'today' && timeToMinutes(task.scheduled_end) <= nowMinutes);
    const isFuture =
      relation === 'future' || (relation === 'today' && timeToMinutes(task.scheduled_start) > nowMinutes);

    if (task.is_break) continue;
    if (ended) elapsedCount += 1;
    if (isFuture) futureCount += 1;

    const fraction = clamp(task.completion_percentage / 100, 0, 1);
    creditSum += fraction;
    elapsedCredit += ended ? fraction : 0;
    plannedMinutes += task.planned_minutes;
    actualMinutes += task.actual_minutes;

    if (task.status === 'completed') completedCount += 1;
    else if (task.status === 'partial') partialCount += 1;
    else if (ended && ['not_done', 'slept', 'distracted', 'skipped'].includes(task.status)) missedCount += 1;
    else pendingCount += 1;
  }

  const academicCount = academic.length;
  const completionPct = academicCount > 0 ? (creditSum / academicCount) * 100 : 0;
  const elapsedCompletionPct = elapsedCount > 0 ? (elapsedCredit / elapsedCount) * 100 : 0;
  const studied = academic.some((t) => t.completion_percentage > 0 || t.actual_minutes > 0);

  return {
    totalCount: tasks.length,
    academicCount,
    completedCount,
    partialCount,
    pendingCount,
    missedCount,
    plannedMinutes,
    actualMinutes,
    remainingMinutes: Math.max(0, plannedMinutes - actualMinutes),
    completionPct,
    elapsedCompletionPct,
    elapsedCount,
    futureCount,
    hasAcademic: academicCount > 0,
    isRestDay: isRestDay && academicCount === 0,
    studied,
    creditSum,
  };
}

// ---------------------------------------------------------------------------
// Current / next activity
// ---------------------------------------------------------------------------
export type DayPhase = 'before' | 'active' | 'break' | 'gap' | 'after' | 'rest';

export interface CurrentNext {
  phase: DayPhase;
  current: Task | null;
  next: Task | null;
  minutesLeftCurrent: number | null;
  minutesUntilNext: number | null;
}

export function getCurrentAndNext(tasks: Task[], nowMinutes: number): CurrentNext {
  const sorted = [...tasks].sort(
    (a, b) => timeToMinutes(a.scheduled_start) - timeToMinutes(b.scheduled_start),
  );
  if (sorted.length === 0) {
    return { phase: 'rest', current: null, next: null, minutesLeftCurrent: null, minutesUntilNext: null };
  }

  const currentIndex = sorted.findIndex(
    (t) => nowMinutes >= timeToMinutes(t.scheduled_start) && nowMinutes < timeToMinutes(t.scheduled_end),
  );

  if (currentIndex >= 0) {
    const current = sorted[currentIndex];
    const next =
      sorted.slice(currentIndex + 1).find((t) => timeToMinutes(t.scheduled_start) >= nowMinutes) ?? null;
    return {
      phase: current.is_break ? 'break' : 'active',
      current,
      next,
      minutesLeftCurrent: Math.max(0, timeToMinutes(current.scheduled_end) - nowMinutes),
      minutesUntilNext: next ? Math.max(0, timeToMinutes(next.scheduled_start) - nowMinutes) : null,
    };
  }

  const next = sorted.find((t) => timeToMinutes(t.scheduled_start) > nowMinutes) ?? null;
  if (next) {
    const firstStart = timeToMinutes(sorted[0].scheduled_start);
    return {
      phase: nowMinutes < firstStart ? 'before' : 'gap',
      current: null,
      next,
      minutesLeftCurrent: null,
      minutesUntilNext: timeToMinutes(next.scheduled_start) - nowMinutes,
    };
  }

  return { phase: 'after', current: null, next: null, minutesLeftCurrent: null, minutesUntilNext: null };
}

/** Picks a smart default task for the focus timer. */
export function pickTimerTask(tasks: Task[], nowMinutes: number): Task | null {
  const academic = tasks.filter((t) => !t.is_break);
  if (academic.length === 0) return null;
  const sorted = [...academic].sort(
    (a, b) => timeToMinutes(a.scheduled_start) - timeToMinutes(b.scheduled_start),
  );
  const current = sorted.find(
    (t) => nowMinutes >= timeToMinutes(t.scheduled_start) && nowMinutes < timeToMinutes(t.scheduled_end),
  );
  if (current && current.status !== 'completed') return current;
  const next = sorted.find((t) => timeToMinutes(t.scheduled_start) > nowMinutes && t.status !== 'completed');
  if (next) return next;
  return sorted.find((t) => t.status !== 'completed') ?? sorted[sorted.length - 1];
}

/** Minute offset of a task's end minus its start; used by timeline positioning. */
export function taskDurationMinutes(task: Task): number {
  return Math.max(0, timeToMinutes(task.scheduled_end) - timeToMinutes(task.scheduled_start));
}

// ---------------------------------------------------------------------------
// Streaks and consistency
// ---------------------------------------------------------------------------
export interface DaySummary {
  date: string;
  isRestDay: boolean;
  hasAcademic: boolean;
  studied: boolean;
}

export interface StreakResult {
  current: number;
  longest: number;
}

/**
 * Rest days do not break a streak. Today is not counted as a break until it has
 * passed: an unstudied today is skipped when looking backwards. A past date
 * with no recorded study breaks the streak unless it was a rest day.
 */
export function calculateStreaks(days: DaySummary[], todayKey: string = getTodayKey()): StreakResult {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const pastDays = days.filter((d) => d.date <= todayKey).sort((a, b) => a.date.localeCompare(b.date));

  let longest = 0;
  let run = 0;
  for (const day of pastDays) {
    if (day.date === todayKey && !day.studied) continue;
    const isRest = day.isRestDay && !day.hasAcademic;
    if (isRest) continue;
    if (day.studied) {
      run += 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
  }
  longest = Math.max(longest, run);

  let current = 0;
  if (pastDays.length > 0) {
    const earliest = pastDays[0].date;
    let cursor = todayKey;
    let guard = 0;
    while (cursor >= earliest && guard < 4000) {
      const day = byDate.get(cursor);
      if (cursor === todayKey && !day?.studied) {
        cursor = addDays(cursor, -1);
        guard += 1;
        continue;
      }
      if (day && day.isRestDay && !day.hasAcademic) {
        cursor = addDays(cursor, -1);
        guard += 1;
        continue;
      }
      if (day?.studied) {
        current += 1;
        cursor = addDays(cursor, -1);
        guard += 1;
      } else {
        break;
      }
    }
  }

  return { current, longest: Math.max(longest, current) };
}

function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days, 12));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

/** Consistency = share of non-rest days in the range that have any recorded study. */
export function calculateConsistency(days: DaySummary[]): number | null {
  const applicable = days.filter((d) => !(d.isRestDay && !d.hasAcademic));
  if (applicable.length === 0) return null;
  return (applicable.filter((d) => d.studied).length / applicable.length) * 100;
}

// ---------------------------------------------------------------------------
// Mock test analytics
// ---------------------------------------------------------------------------
export interface SectionMetrics {
  section: MockSection;
  attempted: number;
  unattempted: number;
  accuracyPct: number | null;
  attemptRatePct: number | null;
  scorePct: number | null;
  secondsPerQuestion: number | null;
  incorrectSharePct: number | null;
  unattemptedSharePct: number | null;
}

export function getSectionMetrics(section: MockSection): SectionMetrics {
  const attempted = section.attempted_questions;
  const unattempted = Math.max(0, section.total_questions - section.attempted_questions);
  const accuracyPct = computeAccuracy(section.correct_answers, section.incorrect_answers);
  const attemptRatePct = section.total_questions > 0 ? (attempted / section.total_questions) * 100 : null;
  const scorePct =
    section.max_marks != null && section.max_marks > 0 && section.score != null
      ? (Number(section.score) / Number(section.max_marks)) * 100
      : null;
  const secondsPerQuestion =
    section.time_minutes != null && attempted > 0 ? (Number(section.time_minutes) * 60) / attempted : null;
  const incorrectSharePct = attempted > 0 ? (section.incorrect_answers / attempted) * 100 : null;
  const unattemptedSharePct =
    section.total_questions > 0 ? (unattempted / section.total_questions) * 100 : null;
  return {
    section,
    attempted,
    unattempted,
    accuracyPct,
    attemptRatePct,
    scorePct,
    secondsPerQuestion,
    incorrectSharePct,
    unattemptedSharePct,
  };
}

export interface MockMetrics {
  scorePct: number;
  sections: SectionMetrics[];
  strongest: SectionMetrics | null;
  weakest: SectionMetrics | null;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  accuracyPct: number | null;
  attemptRatePct: number | null;
}

export function getMockMetrics(mock: MockTest & { sections: MockSection[] }): MockMetrics {
  const sections = [...mock.sections].sort((a, b) => a.sort_order - b.sort_order).map(getSectionMetrics);
  const withAccuracy = sections.filter((s) => s.accuracyPct != null && s.attempted > 0);
  const ranked = [...withAccuracy].sort((a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0));
  const strongest = ranked[0] ?? null;
  const weakest = ranked.length > 1 ? ranked[ranked.length - 1] : null;

  const totalQuestions = sections.reduce((sum, s) => sum + s.section.total_questions, 0);
  const attempted = sections.reduce((sum, s) => sum + s.attempted, 0);
  const correct = sections.reduce((sum, s) => sum + s.section.correct_answers, 0);
  const incorrect = sections.reduce((sum, s) => sum + s.section.incorrect_answers, 0);

  return {
    scorePct: Number(mock.max_marks) > 0 ? (Number(mock.total_score) / Number(mock.max_marks)) * 100 : 0,
    sections,
    strongest,
    weakest,
    totalQuestions,
    attempted,
    correct,
    incorrect,
    unattempted: Math.max(0, totalQuestions - attempted),
    accuracyPct: computeAccuracy(correct, incorrect),
    attemptRatePct: totalQuestions > 0 ? (attempted / totalQuestions) * 100 : null,
  };
}

export interface MockComparison {
  latest: MockTest & { sections: MockSection[] };
  previous: (MockTest & { sections: MockSection[] }) | null;
  comparableCount: number;
  /** Difference in normalized percentage (latest - previous). Always available. */
  deltaNormalizedPct: number | null;
  /** Raw mark difference, only when both papers have the same maximum marks. */
  deltaRaw: number | null;
  sameMaxMarks: boolean;
}

/**
 * Compares the latest mock with the previous mock of the same exam type and
 * stage. Raw marks are only compared when maximum marks are identical; the
 * normalized percentage is always safe to compare and clearly labelled.
 */
export function getMockComparison(tests: (MockTest & { sections: MockSection[] })[]): MockComparison | null {
  if (tests.length === 0) return null;
  const sorted = [...tests].sort((a, b) => {
    const byDate = a.test_date.localeCompare(b.test_date);
    if (byDate !== 0) return byDate;
    return a.created_at.localeCompare(b.created_at);
  });
  const latest = sorted[sorted.length - 1];
  const comparable = sorted
    .slice(0, -1)
    .filter((t) => t.exam_type === latest.exam_type && t.stage === latest.stage);
  const previous = comparable[comparable.length - 1] ?? null;
  const sameMaxMarks = previous != null && Number(previous.max_marks) === Number(latest.max_marks);
  return {
    latest,
    previous,
    comparableCount: comparable.length,
    deltaNormalizedPct: previous
      ? round1(getMockMetrics(latest).scorePct - getMockMetrics(previous).scorePct)
      : null,
    deltaRaw: previous && sameMaxMarks ? Number(latest.total_score) - Number(previous.total_score) : null,
    sameMaxMarks,
  };
}

/** Only produces statements supported by the stored records. */
export function buildMockInsights(comparison: MockComparison | null): string[] {
  if (!comparison) return [];
  const { latest, previous, deltaNormalizedPct, deltaRaw, sameMaxMarks } = comparison;
  const metrics = getMockMetrics(latest);
  const insights: string[] = [];

  if (metrics.strongest && metrics.strongest.accuracyPct != null) {
    insights.push(
      `Strongest section by accuracy: ${metrics.strongest.section.name} (${round1(metrics.strongest.accuracyPct)}%).`,
    );
  }
  if (metrics.weakest && metrics.weakest.accuracyPct != null) {
    insights.push(
      `Weakest section by accuracy: ${metrics.weakest.section.name} (${round1(metrics.weakest.accuracyPct)}%).`,
    );
  }
  const mostIncorrect = [...metrics.sections]
    .filter((s) => s.section.incorrect_answers > 0)
    .sort((a, b) => b.section.incorrect_answers - a.section.incorrect_answers)[0];
  if (mostIncorrect) {
    insights.push(
      `Most incorrect answers were in ${mostIncorrect.section.name} (${mostIncorrect.section.incorrect_answers}).`,
    );
  }
  if (metrics.unattempted > 0) {
    insights.push(`${metrics.unattempted} of ${metrics.totalQuestions} questions were left unattempted.`);
  } else if (metrics.totalQuestions > 0) {
    insights.push('Every question in the recorded sections was attempted.');
  }
  const slowest = metrics.sections
    .filter((s) => s.secondsPerQuestion != null)
    .sort((a, b) => (b.secondsPerQuestion ?? 0) - (a.secondsPerQuestion ?? 0))[0];
  if (slowest && slowest.secondsPerQuestion != null) {
    insights.push(
      `${slowest.section.name} took the most time per attempted question (${Math.round(slowest.secondsPerQuestion)}s).`,
    );
  }
  if (previous && deltaNormalizedPct != null) {
    const direction = deltaNormalizedPct >= 0 ? 'improved' : 'dropped';
    const abs = Math.abs(round1(deltaNormalizedPct));
    if (sameMaxMarks && deltaRaw != null) {
      insights.push(
        `Compared with the previous comparable mock, the score ${direction} by ${Math.abs(deltaRaw)} marks (${abs} percentage points of maximum marks).`,
      );
    } else {
      insights.push(
        `Compared with the previous comparable mock, the normalized score ${direction} by ${abs} percentage points. Maximum marks differ, so raw marks are not compared.`,
      );
    }
  }
  return insights;
}

// ---------------------------------------------------------------------------
// Range analytics
// ---------------------------------------------------------------------------
export interface DailySeriesPoint {
  completedCount: number;
  date: string;
  completionPct: number;
  actualMinutes: number;
  plannedMinutes: number;
  academicCount: number;
  studied: boolean;
  isRestDay: boolean;
  isFuture: boolean;
}

export function buildDailySeries(
  dateKeys: string[],
  tasks: Task[],
  todayKey: string,
  isRestDayFn: (date: string) => boolean,
  nowMinutes: number,
): DailySeriesPoint[] {
  const byDate = new Map<string, Task[]>();
  for (const task of tasks) {
    const list = byDate.get(task.scheduled_date) ?? [];
    list.push(task);
    byDate.set(task.scheduled_date, list);
  }
  return dateKeys.map((date) => {
    const dayTasks = byDate.get(date) ?? [];
    const isFuture = date > todayKey;
    const relation: DayRelation = isFuture ? 'future' : date === todayKey ? 'today' : 'past';
    const stats = calculateDayStats(dayTasks, {
      nowMinutes,
      relation,
      isRestDay: isRestDayFn(date),
    });
    return {
      date,
      completionPct: stats.completionPct,
      actualMinutes: stats.actualMinutes,
      plannedMinutes: stats.plannedMinutes,
      academicCount: stats.academicCount,
      completedCount: stats.completedCount,
      studied: stats.studied,
      isRestDay: isRestDayFn(date) && stats.academicCount === 0,
      isFuture,
    };
  });
}

export function rangeCompletion(tasks: Task[]): {
  completionPct: number;
  actualMinutes: number;
  plannedMinutes: number;
  academicTasks: number;
} {
  let credits = 0;
  let actualMinutes = 0;
  let plannedMinutes = 0;
  let academicTasks = 0;
  for (const task of tasks) {
    if (task.is_break) continue;
    academicTasks += 1;
    credits += clamp(task.completion_percentage / 100, 0, 1);
    actualMinutes += task.actual_minutes;
    plannedMinutes += task.planned_minutes;
  }
  return {
    completionPct: academicTasks > 0 ? (credits / academicTasks) * 100 : 0,
    actualMinutes,
    plannedMinutes,
    academicTasks,
  };
}

/** Builds per-day summaries for streak and consistency calculations. */
export function buildDaySummaries(dateKeys: string[], tasks: Task[], restDates: Set<string>): DaySummary[] {
  return dateKeys.map((date) => {
    const dayTasks = tasks.filter((t) => t.scheduled_date === date);
    const stats = calculateDayStats(dayTasks, { isRestDay: restDates.has(date) });
    return {
      date,
      isRestDay: stats.isRestDay,
      hasAcademic: stats.hasAcademic,
      studied: stats.studied,
    };
  });
}

export { dateKeyRange };
