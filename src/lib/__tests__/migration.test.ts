import { describe, expect, it } from 'vitest';
import {
  extractLegacyRecordsFromUnknown,
  findLegacyTaskArray,
  legacyRecordSignature,
  mergeLegacyExtractions,
  normalizeLegacyDate,
  normalizeLegacyRecord,
  normalizeLegacyStatus,
} from '@/lib/migration';

describe('legacy normalization', () => {
  it('parses ISO, Indian day-first and timestamp dates', () => {
    expect(normalizeLegacyDate('2026-12-15')).toBe('2026-12-15');
    expect(normalizeLegacyDate('2026-12-15T08:30:00Z')).toBe('2026-12-15');
    expect(normalizeLegacyDate('15/12/2026')).toBe('2026-12-15');
    expect(normalizeLegacyDate('5-1-2027')).toBe('2027-01-05');
    expect(normalizeLegacyDate('31/02/2026')).toBeNull();
    expect(normalizeLegacyDate('not a date')).toBeNull();
    expect(normalizeLegacyDate('')).toBeNull();
  });

  it('maps aliases and completion fallbacks to the eight statuses', () => {
    expect(normalizeLegacyStatus('Done')).toBe('completed');
    expect(normalizeLegacyStatus('in progress')).toBe('in_progress');
    expect(normalizeLegacyStatus('Partially Completed')).toBe('partial');
    expect(normalizeLegacyStatus('not done')).toBe('not_done');
    expect(normalizeLegacyStatus('Overslept')).toBe('slept');
    expect(normalizeLegacyStatus('not started')).toBe('not_started');
    expect(normalizeLegacyStatus('weird value', 55)).toBe('partial');
    expect(normalizeLegacyStatus('weird value', 100)).toBe('completed');
    expect(normalizeLegacyStatus(undefined, 0)).toBe('not_started');
  });

  it('normalizes a legacy record with alternative field names', () => {
    const record = normalizeLegacyRecord({
      date: '15/12/2026',
      title: 'Percentage practice',
      start_time: '1:15 pm',
      end_time: '2:15 pm',
      status: 'completed',
      actual: '45 min',
      subject: 'Quantitative Aptitude',
      note: '  20 questions  ',
    });
    expect(record).toMatchObject({
      scheduled_date: '2026-12-15',
      activity_name: 'Percentage practice',
      scheduled_start: '13:15',
      planned_minutes: 60,
      actual_minutes: 45,
      status: 'completed',
      completion_percentage: 100,
      subject_slug: 'maths',
      notes: '20 questions',
      is_break: false,
      missed_reason: null,
    });
  });

  it('keeps partial credit and forces slept reason', () => {
    const partial = normalizeLegacyRecord({
      scheduled_date: '2026-12-15',
      activity: 'DI set',
      status: 'partial',
      completion: '0.4',
    });
    expect(partial?.completion_percentage).toBe(40);
    expect(partial?.status).toBe('partial');
    const partialDefault = normalizeLegacyRecord({
      scheduled_date: '2026-12-15',
      activity: 'DI set',
      status: 'partial',
    });
    expect(partialDefault?.completion_percentage).toBe(50);

    const slept = normalizeLegacyRecord({
      scheduled_date: '2026-12-15',
      activity: 'GA',
      status: 'slept',
      completion: 25,
      reason: 'tired',
    });
    expect(slept?.missed_reason).toBe('slept');
    expect(slept?.completion_percentage).toBe(25);

    const pending = normalizeLegacyRecord({
      scheduled_date: '2026-12-15',
      activity: 'Reasoning',
      status: 'pending',
      completion: 30,
      reason: 'personal work',
    });
    expect(pending?.completion_percentage).toBe(30);
    expect(pending?.missed_reason).toBe('personal_work');
  });

  it('detects breaks, unknown subjects and invalid rows', () => {
    const walk = normalizeLegacyRecord({
      scheduled_date: '2026-12-15',
      activity: 'Walking break',
      start_time: '16:00',
      end_time: '16:30',
    });
    expect(walk?.is_break).toBe(true);
    expect(walk?.planned_minutes).toBe(30);
    expect(walk?.subject_slug).toBeNull();
    expect(normalizeLegacyRecord({ scheduled_date: 'bad', activity: 'X' })).toBeNull();
    expect(normalizeLegacyRecord({ scheduled_date: '2026-12-15', activity: '   ' })).toBeNull();
    expect(normalizeLegacyRecord('not an object')).toBeNull();
  });
});

describe('legacy extraction', () => {
  it('finds the largest task-like array inside nested exports', () => {
    const data = {
      exported: 'old app',
      data: {
        tasks: [
          { date: '2026-12-01', title: 'Calculation', status: 'done' },
          { date: '2026-12-01', title: 'Reasoning practice', status: 'partial', completion: 50 },
          { date: '2026-12-02', title: 'English', status: 'not done' },
        ],
        subjects: [{ id: 1, name: 'Maths' }],
      },
    };
    expect(findLegacyTaskArray(data)).toHaveLength(3);
    const extraction = extractLegacyRecordsFromUnknown(data, 'old.json');
    expect(extraction.records).toHaveLength(3);
    expect(extraction.sources).toEqual(['old.json']);
    expect(extraction.skipped).toBe(0);
    expect(extraction.records.map((r) => r.activity_name)).toEqual([
      'Calculation',
      'Reasoning practice',
      'English',
    ]);
  });

  it('counts unusable items and warns when nothing is found', () => {
    const extraction = extractLegacyRecordsFromUnknown(
      { tasks: [{ date: '2026-12-01', title: 'Valid task' }, { title: 'No date' }, 'junk'] },
      'mixed.json',
    );
    expect(extraction.records).toHaveLength(1);
    expect(extraction.skipped).toBe(2);
    expect(extraction.warnings.some((w) => w.includes('skipped 2'))).toBe(true);

    const none = extractLegacyRecordsFromUnknown({ hello: 'world' }, 'none.json');
    expect(none.records).toHaveLength(0);
    expect(none.warnings[0]).toContain('no task-like records');
  });

  it('deduplicates identical records across sources', () => {
    const a = extractLegacyRecordsFromUnknown(
      [{ date: '2026-12-01', title: 'Calculation', start_time: '12:30' }],
      'a',
    );
    const b = extractLegacyRecordsFromUnknown(
      [
        { scheduled_date: '2026-12-01', activity_name: 'calculation', scheduled_start: '12:30' },
        { scheduled_date: '2026-12-02', activity_name: 'English', scheduled_start: '17:30' },
      ],
      'b',
    );
    const merged = mergeLegacyExtractions([a, b]);
    expect(merged.records).toHaveLength(2);
    expect(merged.sources).toEqual(['a', 'b']);
    expect(merged.records.map((record) => record.activity_name)).toEqual(['Calculation', 'English']);
    expect(legacyRecordSignature(a.records[0])).toBe(legacyRecordSignature(b.records[0]));
  });
});
