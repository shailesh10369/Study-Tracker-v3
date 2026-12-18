import { describe, expect, it } from 'vitest';
import {
  buildMockInsights,
  calculateConsistency,
  calculateDayStats,
  calculateStreaks,
  getCurrentAndNext,
  getMockComparison,
  getMockMetrics,
  pickTimerTask,
  rangeCompletion,
  round1,
} from '@/lib/calculations';
import type { MockSection, MockTest, Task } from '@/types/database.types';

function task(overrides: Partial<Task> = {}): Task {
  return {
    id: overrides.id ?? 't1',
    user_id: 'u1',
    daily_plan_id: 'p1',
    subject_id: null,
    topic_id: null,
    activity_name: 'Maths practice',
    scheduled_date: '2026-12-15',
    scheduled_start: '14:15',
    scheduled_end: '15:15',
    planned_minutes: 60,
    actual_minutes: 0,
    status: 'not_started',
    completion_percentage: 0,
    missed_reason: null,
    notes: null,
    attempted_questions: 0,
    correct_answers: 0,
    incorrect_answers: 0,
    original_task_id: null,
    topic_key: null,
    is_break: false,
    version: 1,
    created_at: '2026-12-15T00:00:00Z',
    updated_at: '2026-12-15T00:00:00Z',
    ...overrides,
  };
}

function mock(
  id: string,
  date: string,
  overall: Partial<MockTest>,
  sections: Partial<MockSection>[],
): MockTest & { sections: MockSection[] } {
  const base: MockTest = {
    id,
    user_id: 'u1',
    test_date: date,
    name: `Mock ${id}`,
    exam_type: 'SBI PO',
    stage: 'prelims',
    platform: 'Guidely',
    total_score: 50,
    max_marks: 100,
    duration_minutes: 60,
    percentile: null,
    rank: null,
    cutoff: null,
    analysis_checklist: {},
    mistake_notes: null,
    created_at: `${date}T10:00:00Z`,
    updated_at: `${date}T10:00:00Z`,
    ...overall,
  };
  return {
    ...base,
    sections: sections.map((section, index) => ({
      id: `${id}-s${index}`,
      user_id: 'u1',
      mock_test_id: id,
      name: 'Quantitative Aptitude',
      sort_order: index,
      max_marks: 25,
      score: null,
      total_questions: 20,
      attempted_questions: 0,
      correct_answers: 0,
      incorrect_answers: 0,
      unattempted_questions: 20,
      time_minutes: null,
      marks_per_correct: 1,
      negative_marking: 0.25,
      created_at: `${date}T10:00:00Z`,
      updated_at: `${date}T10:00:00Z`,
      ...section,
    })),
  };
}

describe('daily stats', () => {
  it('excludes breaks and never turns planned minutes into actual minutes', () => {
    const tasks = [
      task({ id: 'a', status: 'completed', completion_percentage: 100, actual_minutes: 0 }),
      task({ id: 'b', status: 'partial', completion_percentage: 50, actual_minutes: 20 }),
      task({
        id: 'c',
        is_break: true,
        activity_name: 'Walking break',
        planned_minutes: 30,
        scheduled_start: '16:00',
        scheduled_end: '16:30',
      }),
    ];
    const stats = calculateDayStats(tasks, { relation: 'past' });
    expect(stats.academicCount).toBe(2);
    expect(stats.completionPct).toBe(75);
    expect(stats.plannedMinutes).toBe(120);
    expect(stats.actualMinutes).toBe(20);
    expect(stats.remainingMinutes).toBe(100);
    expect(stats.studied).toBe(true);
  });

  it('does not auto-complete tasks after scheduled end passes today', () => {
    const tasks = [
      task({
        id: 'a',
        scheduled_start: '12:30',
        scheduled_end: '12:50',
        planned_minutes: 20,
        status: 'not_started',
      }),
      task({
        id: 'b',
        scheduled_start: '16:30',
        scheduled_end: '17:30',
        planned_minutes: 60,
        status: 'not_started',
      }),
    ];
    const stats = calculateDayStats(tasks, { nowMinutes: 17 * 60 + 45, relation: 'today' });
    expect(stats.completionPct).toBe(0);
    expect(stats.completedCount).toBe(0);
    expect(stats.pendingCount).toBe(2);
    expect(stats.elapsedCount).toBe(2);
    expect(stats.elapsedCompletionPct).toBe(0);
  });

  it('keeps prior partial credit for pending, missed and slept statuses', () => {
    const tasks = [
      task({ id: 'a', status: 'partial', completion_percentage: 40 }),
      task({ id: 'b', status: 'pending', completion_percentage: 40 }),
      task({ id: 'c', status: 'slept', completion_percentage: 20, missed_reason: 'slept' }),
      task({ id: 'd', status: 'not_done', completion_percentage: 0 }),
    ];
    const stats = calculateDayStats(tasks, { relation: 'past' });
    expect(stats.creditSum).toBe(1);
    expect(stats.completionPct).toBe(25);
    expect(stats.partialCount).toBe(1);
    expect(stats.pendingCount).toBe(1);
    expect(stats.missedCount).toBe(2);
  });

  it('marks a planned rest day only when it has no academic tasks', () => {
    const empty = calculateDayStats([], { relation: 'today', isRestDay: true });
    expect(empty.isRestDay).toBe(true);
    expect(empty.completionPct).toBe(0);
    const withAcademic = calculateDayStats([task()], { relation: 'today', isRestDay: true });
    expect(withAcademic.isRestDay).toBe(false);
  });
});

describe('current, next and timer suggestion', () => {
  const tasks = [
    task({
      id: 'a',
      scheduled_start: '12:30',
      scheduled_end: '12:50',
      planned_minutes: 20,
      activity_name: 'Calculation',
    }),
    task({
      id: 'b',
      scheduled_start: '12:50',
      scheduled_end: '13:15',
      planned_minutes: 25,
      activity_name: 'Simplification',
    }),
    task({
      id: 'c',
      scheduled_start: '16:00',
      scheduled_end: '16:30',
      planned_minutes: 30,
      activity_name: 'Walking break',
      is_break: true,
    }),
  ];

  it('finds active, break, gap, before and after phases', () => {
    expect(getCurrentAndNext(tasks, 12 * 60 + 40).phase).toBe('active');
    expect(getCurrentAndNext(tasks, 12 * 60 + 40).current?.id).toBe('a');
    expect(getCurrentAndNext(tasks, 16 * 60 + 10).phase).toBe('break');
    expect(getCurrentAndNext(tasks, 16 * 60 + 45).phase).toBe('after');
    expect(getCurrentAndNext(tasks, 10 * 60).phase).toBe('before');
    expect(getCurrentAndNext(tasks, 14 * 60).phase).toBe('gap');
    expect(getCurrentAndNext(tasks, 14 * 60).minutesUntilNext).toBe(120);
  });

  it('prefers the current uncompleted academic task, then the next one', () => {
    expect(pickTimerTask(tasks, 12 * 60 + 40)?.id).toBe('a');
    expect(pickTimerTask([{ ...tasks[0], status: 'completed' }, tasks[1]], 12 * 60 + 40)?.id).toBe('b');
    expect(
      pickTimerTask(
        [
          { ...tasks[0], status: 'completed' },
          { ...tasks[1], status: 'completed' },
        ],
        12 * 60 + 40,
      )?.id,
    ).toBe('b');
  });
});

describe('streaks and consistency', () => {
  const day = (date: string, studied: boolean, isRestDay = false) => ({
    date,
    isRestDay,
    hasAcademic: !isRestDay,
    studied,
  });

  it('skips rest days and does not break the streak for an unstudied today', () => {
    const result = calculateStreaks(
      [
        day('2026-12-10', true),
        day('2026-12-11', true),
        day('2026-12-12', false, true),
        day('2026-12-13', true),
        day('2026-12-14', true),
        day('2026-12-15', false),
      ],
      '2026-12-15',
    );
    expect(result.current).toBe(4);
    expect(result.longest).toBe(4);
  });

  it('breaks the current streak after an unstudied non-rest past day', () => {
    const result = calculateStreaks(
      [
        day('2026-12-11', true),
        day('2026-12-12', true),
        day('2026-12-13', false),
        day('2026-12-14', true),
        day('2026-12-15', true),
      ],
      '2026-12-15',
    );
    expect(result.current).toBe(2);
    expect(result.longest).toBe(2);
  });

  it('computes consistency over non-rest days only', () => {
    expect(
      calculateConsistency([day('2026-12-13', true), day('2026-12-14', false), day('2026-12-15', false, true)]),
    ).toBe(50);
    expect(calculateConsistency([day('2026-12-15', false, true)])).toBeNull();
  });

  it('rangeCompletion excludes breaks and uses completion fractions', () => {
    const result = rangeCompletion([
      task({ status: 'completed', completion_percentage: 100, actual_minutes: 30 }),
      task({ status: 'partial', completion_percentage: 50, actual_minutes: 10 }),
      task({ is_break: true, planned_minutes: 30, actual_minutes: 5 }),
    ]);
    expect(result.academicTasks).toBe(2);
    expect(result.completionPct).toBe(75);
    expect(result.actualMinutes).toBe(40);
    expect(result.plannedMinutes).toBe(120);
  });
});

describe('mock analytics', () => {
  it('calculates section accuracy, attempt rate, strongest and weakest', () => {
    const test = mock('m1', '2026-12-01', {}, [
      {
        name: 'English',
        total_questions: 30,
        attempted_questions: 24,
        correct_answers: 20,
        incorrect_answers: 4,
        time_minutes: 18,
      },
      {
        name: 'Quant',
        total_questions: 35,
        attempted_questions: 20,
        correct_answers: 10,
        incorrect_answers: 10,
        time_minutes: 30,
      },
    ]);
    const metrics = getMockMetrics(test);
    expect(metrics.scorePct).toBe(50);
    expect(round1(metrics.accuracyPct ?? 0)).toBe(round1((30 / 44) * 100));
    expect(round1(metrics.accuracyPct ?? 0)).toBe(68.2);
    expect(round1(metrics.attemptRatePct ?? 0)).toBe(round1(((24 + 20) / 65) * 100));
    expect(metrics.strongest?.section.name).toBe('English');
    expect(metrics.weakest?.section.name).toBe('Quant');
    expect(metrics.unattempted).toBe(21);
    expect(round1(metrics.sections[0].secondsPerQuestion ?? 0)).toBe(45);
    expect(metrics.sections[1].unattempted).toBe(15);
  });

  it('compares only with the previous mock of the same exam and stage', () => {
    const tests = [
      mock('m1', '2026-12-01', { total_score: 40, max_marks: 100 }, []),
      mock('m2', '2026-12-05', { total_score: 70, max_marks: 100, exam_type: 'IBPS PO' }, []),
      mock('m3', '2026-12-10', { total_score: 55, max_marks: 100 }, []),
    ];
    const comparison = getMockComparison(tests);
    expect(comparison?.latest.id).toBe('m3');
    expect(comparison?.previous?.id).toBe('m1');
    expect(comparison?.comparableCount).toBe(1);
    expect(comparison?.deltaNormalizedPct).toBe(15);
    expect(round1(comparison?.deltaNormalizedPct ?? 0)).toBe(15);
    expect(comparison?.deltaRaw).toBe(15);
    expect(comparison?.sameMaxMarks).toBe(true);
    const insights = buildMockInsights(comparison);
    expect(insights.some((line) => line.includes('improved by 15 marks'))).toBe(true);
  });

  it('never compares raw marks when maximum marks differ', () => {
    const tests = [
      mock('m1', '2026-12-01', { total_score: 50, max_marks: 100 }, []),
      mock('m2', '2026-12-10', { total_score: 80, max_marks: 200 }, []),
    ];
    const comparison = getMockComparison(tests);
    expect(comparison?.deltaRaw).toBeNull();
    expect(comparison?.sameMaxMarks).toBe(false);
    expect(comparison?.deltaNormalizedPct).toBe(-10);
    expect(round1(comparison?.deltaNormalizedPct ?? 0)).toBe(-10);
    const insights = buildMockInsights(comparison);
    expect(insights.some((line) => line.includes('Maximum marks differ'))).toBe(true);
    expect(insights.some((line) => line.includes('marks ('))).toBe(false);
  });

  it('does not invent percentile, rank or cutoff insights', () => {
    const comparison = getMockComparison([
      mock('m1', '2026-12-01', { percentile: null, rank: null, cutoff: null }, []),
    ]);
    const insights = buildMockInsights(comparison).join(' ');
    expect(insights).not.toMatch(/percentile|rank|cutoff/i);
    expect(insights).not.toMatch(/improved|dropped/i);
  });

  it('treats zero attempts as no accuracy instead of 0%', () => {
    const test = mock('m1', '2026-12-01', {}, [
      { name: 'GA', total_questions: 40, attempted_questions: 0, correct_answers: 0, incorrect_answers: 0 },
    ]);
    const metrics = getMockMetrics(test);
    expect(metrics.accuracyPct).toBeNull();
    expect(metrics.strongest).toBeNull();
  });
});
