import type { BackupPayload } from '@/types/database.types';
import { computeAccuracy, round1 } from './calculations';
import { exportBackup } from './database';
import { getTodayKey } from './date-utils';
import { AppError } from './errors';

export const MAX_BACKUP_FILE_BYTES = 25 * 1024 * 1024;

const BACKUP_TABLES = [
  'study_records',
  'subjects',
  'topics',
  'timetable_templates',
  'timetable_items',
  'day_overrides',
  'daily_plans',
  'tasks',
  'task_status_history',
  'study_sessions',
  'mock_tests',
  'mock_sections',
  'revisions',
] as const;

export interface BackupSummary {
  exportedAt: string | null;
  totalRecords: number;
  counts: Record<string, number>;
  tasks: number;
  completedTasks: number;
  mocks: number;
}

export type BackupValidation =
  | { ok: true; payload: BackupPayload; summary: BackupSummary }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Validates the wrapper and table shapes before an import is offered. */
export function validateBackupPayload(value: unknown): BackupValidation {
  if (!isRecord(value)) {
    return { ok: false, error: 'This file is not a BankPrep backup. Choose a JSON file exported from BankPrep.' };
  }
  if (value.app !== 'BankPrep 2.0') {
    return { ok: false, error: 'This JSON file is not a BankPrep backup.' };
  }
  if (typeof value.version !== 'number' || !Number.isFinite(value.version) || value.version < 1) {
    return { ok: false, error: 'The backup version is missing or not supported.' };
  }
  if (!isRecord(value.data)) {
    return { ok: false, error: 'The backup has no data section.' };
  }
  const data = value.data;
  for (const table of BACKUP_TABLES) {
    if (table in data && !Array.isArray(data[table])) {
      return { ok: false, error: `The backup table "${table}" is not a list and cannot be imported.` };
    }
  }
  if ('user_settings' in data && data.user_settings != null && !isRecord(data.user_settings)) {
    return { ok: false, error: 'The backup settings section is not valid.' };
  }

  const counts: Record<string, number> = {};
  let totalRecords = 0;
  for (const table of BACKUP_TABLES) {
    const list = Array.isArray(data[table]) ? (data[table] as unknown[]) : [];
    counts[table] = list.length;
    totalRecords += list.length;
  }
  if ('user_settings' in data && data.user_settings != null) {
    counts.user_settings = 1;
    totalRecords += 1;
  }
  const tasks = Array.isArray(data.tasks) ? (data.tasks as Array<Record<string, unknown>>) : [];
  const completedTasks = tasks.filter((task) => isRecord(task) && task.status === 'completed').length;

  return {
    ok: true,
    payload: value as unknown as BackupPayload,
    summary: {
      exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : null,
      totalRecords,
      counts,
      tasks: counts.tasks ?? 0,
      completedTasks,
      mocks: counts.mock_tests ?? 0,
    },
  };
}

/** True when any row in the backup is owned by a different account. */
export function backupBelongsToAnotherUser(payload: BackupPayload, currentUserId: string): boolean {
  const data = payload.data;
  for (const table of BACKUP_TABLES) {
    const list = data[table];
    if (!Array.isArray(list)) continue;
    for (const row of list) {
      if (isRecord(row) && typeof row.user_id === 'string' && row.user_id && row.user_id !== currentUserId) {
        return true;
      }
    }
  }
  const settings = data.user_settings;
  if (
    isRecord(settings) &&
    typeof settings.user_id === 'string' &&
    settings.user_id &&
    settings.user_id !== currentUserId
  ) {
    return true;
  }
  return false;
}

export async function readBackupFile(file: File): Promise<BackupValidation> {
  if (file.size > MAX_BACKUP_FILE_BYTES) {
    return { ok: false, error: 'This file is larger than 25 MB and was not read.' };
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    return { ok: false, error: 'The file could not be read. Try choosing it again.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: 'This file is not valid JSON. Choose the .json backup file exported from BankPrep.',
    };
  }
  return validateBackupPayload(parsed);
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' && /^[\s]*[=+@-]/.test(value)) return '"\'' + value.replace(/"/g, '""') + '"';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(csvCell).join(',')];
  for (const row of rows) lines.push(row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function backupDate(payload: BackupPayload): string {
  const date = payload.exportedAt ? new Date(payload.exportedAt) : new Date();
  return Number.isNaN(date.getTime()) ? getTodayKey() : getTodayKey(date);
}

function listOf(data: Record<string, unknown>, table: string): Array<Record<string, unknown>> {
  const value = data[table];
  return Array.isArray(value) ? (value as Array<Record<string, unknown>>) : [];
}

/** Downloads the complete RLS-scoped cloud backup as JSON. Returns the file name. */
export async function downloadBackupJson(): Promise<string> {
  const payload = await exportBackup();
  const filename = `bankprep-backup-${backupDate(payload)}.json`;
  downloadTextFile(filename, `${JSON.stringify(payload, null, 2)}\n`, 'application/json;charset=utf-8');
  return filename;
}

/** Downloads tasks with their recorded status and actual minutes as CSV. */
export async function downloadStudyCsv(): Promise<string> {
  const payload = await exportBackup();
  const data = payload.data;
  const subjects = listOf(data, 'subjects');
  const subjectById = new Map(subjects.map((s) => [String(s.id), String(s.name ?? s.slug ?? '')]));
  const tasks = [...listOf(data, 'tasks')].sort(
    (a, b) =>
      String(a.scheduled_date ?? '').localeCompare(String(b.scheduled_date ?? '')) ||
      String(a.scheduled_start ?? '').localeCompare(String(b.scheduled_start ?? '')),
  );
  const headers = [
    'scheduled_date',
    'scheduled_start',
    'scheduled_end',
    'activity_name',
    'subject',
    'status',
    'completion_percentage',
    'planned_minutes',
    'actual_minutes',
    'measured_seconds',
    'lost_minutes',
    'missed_reason',
    'attempted_questions',
    'correct_answers',
    'incorrect_answers',
    'is_break',
    'notes',
  ];
  const rows = tasks.map((task) => [
    task.scheduled_date,
    task.scheduled_start,
    task.scheduled_end,
    task.activity_name,
    task.subject_id ? (subjectById.get(String(task.subject_id)) ?? '') : '',
    task.status,
    task.completion_percentage,
    task.planned_minutes,
    task.actual_minutes,
    task.measured_seconds ?? 0,
    task.lost_minutes ?? 0,
    task.missed_reason ?? '',
    task.attempted_questions ?? 0,
    task.correct_answers ?? 0,
    task.incorrect_answers ?? 0,
    task.is_break ? 'yes' : 'no',
    task.notes ?? '',
  ]);
  const filename = `bankprep-study-${backupDate(payload)}.csv`;
  downloadTextFile(filename, toCsv(headers, rows), 'text/csv;charset=utf-8');
  return filename;
}

/** Downloads mock tests with one row per section (or one row if no sections exist). */
export async function downloadMocksCsv(): Promise<string> {
  const payload = await exportBackup();
  const data = payload.data;
  const tests = listOf(data, 'mock_tests');
  const sections = listOf(data, 'mock_sections');
  const headers = [
    'mock_name',
    'test_date',
    'exam_type',
    'stage',
    'platform',
    'total_score',
    'max_marks',
    'normalized_pct',
    'duration_minutes',
    'percentile',
    'rank',
    'cutoff',
    'overall_accuracy_pct',
    'section_name',
    'section_score',
    'section_max_marks',
    'section_total_questions',
    'section_attempted',
    'section_correct',
    'section_incorrect',
    'section_accuracy_pct',
    'section_time_minutes',
    'negative_marking',
    'mistake_notes',
  ];
  const rows: unknown[][] = [];
  for (const test of [...tests].sort((a, b) =>
    String(a.test_date ?? '').localeCompare(String(b.test_date ?? '')),
  )) {
    const own = sections
      .filter((section) => section.mock_test_id === test.id)
      .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
    const overallCorrect = own.reduce((sum, s) => sum + Number(s.correct_answers ?? 0), 0);
    const overallIncorrect = own.reduce((sum, s) => sum + Number(s.incorrect_answers ?? 0), 0);
    const overallAccuracy = computeAccuracy(overallCorrect, overallIncorrect);
    const totalScore = Number(test.total_score ?? 0);
    const maxMarks = Number(test.max_marks ?? 0);
    const normalized = maxMarks > 0 ? round1((totalScore / maxMarks) * 100) : '';
    const base = [
      test.name,
      test.test_date,
      test.exam_type,
      test.stage,
      test.platform,
      test.total_score,
      test.max_marks,
      normalized,
      test.duration_minutes,
      test.percentile ?? '',
      test.rank ?? '',
      test.cutoff ?? '',
      overallAccuracy == null ? '' : round1(overallAccuracy),
    ];
    if (own.length === 0) {
      rows.push([...base, '', '', '', '', '', '', '', '', '', '', test.mistake_notes ?? '']);
      continue;
    }
    for (const section of own) {
      const accuracy = computeAccuracy(
        Number(section.correct_answers ?? 0),
        Number(section.incorrect_answers ?? 0),
      );
      rows.push([
        ...base,
        section.name,
        section.score ?? '',
        section.max_marks ?? '',
        section.total_questions,
        section.attempted_questions,
        section.correct_answers,
        section.incorrect_answers,
        accuracy == null ? '' : round1(accuracy),
        section.time_minutes ?? '',
        section.negative_marking,
        test.mistake_notes ?? '',
      ]);
    }
  }
  const filename = `bankprep-mocks-${backupDate(payload)}.csv`;
  downloadTextFile(filename, toCsv(headers, rows), 'text/csv;charset=utf-8');
  return filename;
}

export function ensureBackupPayload(value: unknown): BackupPayload {
  const check = validateBackupPayload(value);
  if (!check.ok) throw new AppError(check.error);
  return check.payload;
}
