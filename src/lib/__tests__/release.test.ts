import { it, expect, vi } from 'vitest';
import 'fake-indexeddb/auto';
import { practiceStats, recurringMiss, paceSuggestion } from '@/lib/insights';
import { calculateDayStats } from '@/lib/calculations';
import { isQuiet } from '@/lib/notifications';
import { defaults } from '@/features/records/usePreferences';
import { readEntries, saveEntry, reconcile, type Entry } from '@/features/records/store';
import type { Task } from '@/types/database.types';
import type { Round } from '@/features/subjects/drill';

const task = {
  status: 'completed',
  completion_percentage: 100,
  planned_minutes: 30,
  scheduled_end: '13:30',
  scheduled_start: '13:00',
  actual_minutes: 23,
  measured_seconds: 1220,
} as Task;
it('excludes breaks from elapsed sessions and never adds measured time twice', () => {
  const result = calculateDayStats(
    [
      task,
      { ...task, is_break: true },
      { ...task, status: 'distracted', scheduled_end: '17:30', actual_minutes: 0, completion_percentage: 0 },
    ],
    { nowMinutes: 840 },
  );
  expect(result).toMatchObject({
    elapsedCount: 1,
    elapsedCompletionPct: 100,
    missedCount: 0,
    actualMinutes: 23,
    completionPct: 50,
  });
});
it('requires separate elapsed days with recurring misses before suggesting a change', () => {
  const rows = ['01', '02', '03'].map(
    (day) => ({ ...task, scheduled_date: '2026-12-' + day, status: 'skipped', activity_name: 'Tables' }) as Task,
  );
  expect(recurringMiss(rows, '2026-12-03', 780)).toBeNull();
  expect(recurringMiss(rows, '2026-12-03', 830)).toContain('3 of 3');
  expect(recurringMiss([...rows, ...rows], '2026-12-02', 830)).toBeNull();
});
it('compares answer pace only with enough attempts and ignores an idle pause', () => {
  const answers = Array.from({ length: 16 }, (_, i) => ({
    category: i < 8 ? 'Addition' : 'Division',
    ms: i < 8 ? 2200 : 5700,
    outcome: 'correct',
  }));
  expect(paceSuggestion([{ answers } as Round])).toContain('Division averaged 5.7 s');
  answers[8].ms = 160000;
  expect(paceSuggestion([{ answers } as Round])).toBeNull();
});
it('counts lost minutes separately and excludes skips from accuracy', () => {
  const r = { at: Date.now(), mode: 'Tables', right: 4, wrong: 2, elapsed: 60, skipped: 5 } as Round;
  const out = practiceStats(
    [
      task,
      { ...task, status: 'slept', lost_minutes: 10, actual_minutes: 0 },
      { ...task, status: 'distracted', lost_minutes: 8, actual_minutes: 0 },
    ],
    [],
    [r],
  );
  expect(out).toMatchObject({
    sleep: 10,
    distraction: 8,
    trend: [{ accuracy: 67, speed: 6 }],
    weak: [{ name: 'Tables', attempts: 6 }],
  });
  expect(out.hours[13].minutes).toBe(23);
});
it('recognises quiet hours across local midnight and at the boundary', () => {
  expect(isQuiet(defaults, 0)).toBe(true);
  expect(isQuiet(defaults, 22 * 60)).toBe(true);
  expect(isQuiet(defaults, 480)).toBe(false);
  expect(isQuiet({ ...defaults, quietStart: '09:15', quietEnd: '09:30' }, 560)).toBe(true);
});
it('keeps the local change on conflict until a choice is made', () => {
  const row: Entry = {
    owner: 'a',
    kind: 'vocabulary',
    key: 't',
    op: 'local',
    version: 8,
    payload: { id: 't' },
    dirty: true,
  };
  const remote = {
    operation_id: 'server',
    user_id: 'a',
    kind: row.kind,
    version: 9,
    record_key: 't',
    payload: null,
  };
  expect(reconcile(row, remote)).toEqual({ ...row, conflict: true });
  expect(reconcile(row, { ...remote, operation_id: 'local' }).dirty).toBe(false);
  expect(reconcile({ ...row, dirty: false }, remote).payload).toBe(null);
});
it('isolates offline notebooks and deduplicates identical saves', async () => {
  vi.stubGlobal('window', { setTimeout: () => 0 });
  try {
    await saveEntry('one', 'practice', 'a', { id: 'a' });
    const row = (await readEntries('one'))[0];
    expect(row.dirty).toBe(true);
    await saveEntry('one', 'practice', 'a', { id: 'a' });
    expect(await readEntries('one')).toEqual([row]);
    expect(await readEntries('two')).toEqual([]);
    await saveEntry('one', 'practice', 'a', null);
    expect((await readEntries('one'))[0]).toMatchObject({ payload: null, dirty: true });
  } finally {
    vi.unstubAllGlobals();
  }
});
