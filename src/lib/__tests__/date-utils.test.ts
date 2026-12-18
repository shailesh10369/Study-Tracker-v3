import { describe, expect, it } from 'vitest';
import {
  addDaysKey,
  dateKeyRange,
  formatTime12h,
  getDayOfWeek,
  getMonthRange,
  getTodayKey,
  getWeekRange,
  isValidDateKey,
  timeToMinutes,
} from '@/lib/date-utils';

describe('date-utils (Asia/Kolkata)', () => {
  it('changes the study date at IST midnight, not UTC midnight', () => {
    expect(getTodayKey(new Date('2026-12-15T18:29:59Z'))).toBe('2026-12-15');
    expect(getTodayKey(new Date('2026-12-15T18:30:00Z'))).toBe('2026-12-16');
  });

  it('adds days across month, year and leap boundaries', () => {
    expect(addDaysKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysKey('2028-03-01', -1)).toBe('2028-02-29');
    expect(addDaysKey('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('validates calendar dates and rejects impossible ones', () => {
    expect(isValidDateKey('2026-12-15')).toBe(true);
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-13-01')).toBe(false);
    expect(isValidDateKey('15-12-2026')).toBe(false);
    expect(isValidDateKey('')).toBe(false);
  });

  it('returns weekday numbers with Sunday = 0', () => {
    expect(getDayOfWeek('2026-12-13')).toBe(0);
    expect(getDayOfWeek('2026-12-14')).toBe(1);
    expect(getDayOfWeek('2026-12-19')).toBe(6);
  });

  it('builds Monday-first and Sunday-first week ranges', () => {
    // 2026-12-15 is a Tuesday.
    expect(getWeekRange('2026-12-15', 1)).toEqual({ start: '2026-12-14', end: '2026-12-20' });
    expect(getWeekRange('2026-12-15', 0)).toEqual({ start: '2026-12-13', end: '2026-12-19' });
    expect(getWeekRange('2026-12-14', 1)).toEqual({ start: '2026-12-14', end: '2026-12-20' });
  });

  it('builds month ranges including leap February', () => {
    expect(getMonthRange('2028-02-10')).toEqual({ start: '2028-02-01', end: '2028-02-29' });
    expect(getMonthRange('2026-12-15')).toEqual({ start: '2026-12-01', end: '2026-12-31' });
  });

  it('creates inclusive date ranges and an empty range when reversed', () => {
    expect(dateKeyRange('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
    expect(dateKeyRange('2026-12-15', '2026-12-14')).toEqual([]);
  });

  it('formats times in 12-hour form', () => {
    expect(formatTime12h('13:15')).toBe('1:15 PM');
    expect(formatTime12h('00:05')).toBe('12:05 AM');
    expect(formatTime12h('12:00')).toBe('12:00 PM');
    expect(timeToMinutes('16:30')).toBe(990);
  });
});
