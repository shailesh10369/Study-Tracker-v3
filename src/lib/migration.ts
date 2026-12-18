import type { LegacyTaskRecord } from './database';
import { getTodayKey, isValidDateKey } from './date-utils';
import { AppError } from './errors';

/**
 * Legacy BankPrep migration helpers.
 *
 * Old browsers, JSON exports, SQLite files and SQL dumps do not agree on field
 * names. This module detects task-like arrays, normalizes them into the
 * shape accepted by import_legacy_records(), and never writes to Supabase by
 * itself. The signed-in user reviews the preview and starts the import.
 */

export const MAX_LEGACY_FILE_BYTES = 15 * 1024 * 1024;

export interface LegacyExtraction {
  records: LegacyTaskRecord[];
  skipped: number;
  warnings: string[];
  sources: string[];
}

const DATE_KEYS = ['scheduled_date', 'study_date', 'scheduledDate', 'studyDate', 'date', 'plan_date', 'day'];
const NAME_KEYS = [
  'activity_name',
  'activityName',
  'activity',
  'task_name',
  'taskName',
  'title',
  'task',
  'name',
  'topic',
];
const START_KEYS = ['scheduled_start', 'scheduledStart', 'start_time', 'startTime', 'start', 'time'];
const END_KEYS = ['scheduled_end', 'scheduledEnd', 'end_time', 'endTime', 'end'];
const PLANNED_KEYS = [
  'planned_minutes',
  'plannedMinutes',
  'duration_minutes',
  'durationMinutes',
  'duration',
  'planned',
  'minutes',
];
const ACTUAL_KEYS = [
  'actual_minutes',
  'actualMinutes',
  'study_minutes',
  'studyMinutes',
  'studied_minutes',
  'spent_minutes',
  'time_spent',
  'actual',
];
const STATUS_KEYS = ['status', 'state', 'completion_status'];
const COMPLETION_KEYS = [
  'completion_percentage',
  'completion_percent',
  'completionPercent',
  'completion',
  'percent_complete',
  'progress',
];
const REASON_KEYS = ['missed_reason', 'missedReason', 'reason', 'miss_reason'];
const SUBJECT_KEYS = ['subject_slug', 'subjectSlug', 'subject_name', 'subjectName', 'subject', 'course'];
const NOTES_KEYS = ['notes', 'note', 'comment', 'remarks'];

const VALID_STATUSES = [
  'not_started',
  'in_progress',
  'completed',
  'partial',
  'pending',
  'not_done',
  'slept',
  'skipped',
] as const;
type LegacyStatus = (typeof VALID_STATUSES)[number];

const VALID_REASONS = [
  'slept',
  'tired',
  'distracted',
  'personal_work',
  'coaching',
  'health',
  'insufficient_time',
  'other',
] as const;
type LegacyReason = (typeof VALID_REASONS)[number];

const SUBJECT_ALIASES: Record<string, string> = {
  maths: 'maths',
  math: 'maths',
  mathematics: 'maths',
  quantitative: 'maths',
  quantitative_aptitude: 'maths',
  quant: 'maths',
  calculation: 'calculation',
  calc: 'calculation',
  data_interpretation: 'data_interpretation',
  data_interpretation_di: 'data_interpretation',
  di: 'data_interpretation',
  reasoning: 'reasoning',
  reasoning_ability: 'reasoning',
  logical_reasoning: 'reasoning',
  logical: 'reasoning',
  english: 'english',
  english_language: 'english',
  english_language_ability: 'english',
  ga: 'general_awareness',
  general_awareness: 'general_awareness',
  general_awareness_ga: 'general_awareness',
  current_affairs: 'general_awareness',
  gk: 'general_awareness',
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function pick(record: Record<string, unknown>, keys: string[]): unknown {
  for (const key of keys) {
    if (!(key in record)) continue;
    const value = record[key];
    if (value === undefined || value === null) continue;
    if (typeof value === 'string' && value.trim() === '') continue;
    return value;
  }
  return undefined;
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const match = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/);
    if (!match) return null;
    const parsed = Number(match[0]);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function normalizeLegacyDate(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : getTodayKey(value);
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value > 1e11 ? value : value * 1000;
    return getTodayKey(new Date(ms));
  }
  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const key = text.slice(0, 10);
    return isValidDateKey(key) ? key : null;
  }
  // Indian day-first formats: 15/12/2026, 15-12-2026, 15.12.2026
  const dayFirst = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (dayFirst) {
    const [, d, m, y] = dayFirst;
    const key = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    return isValidDateKey(key) ? key : null;
  }
  const parsed = new Date(text);
  if (Number.isNaN(parsed.getTime())) return null;
  return getTodayKey(parsed);
}

function normalizeTime(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const text = value.trim().toLowerCase();
  if (!text) return undefined;
  const ampm = text.match(/^(\d{1,2})(?:[:.](\d{1,2}))?(?::\d{1,2})?\s*(am|pm)$/);
  if (ampm) {
    let hour = Number(ampm[1]);
    const minute = Number(ampm[2] ?? 0);
    if (hour < 1 || hour > 12 || minute > 59) return undefined;
    if (ampm[3] === 'am') hour = hour === 12 ? 0 : hour;
    else hour = hour === 12 ? 12 : hour + 12;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }
  const plain = text.match(/^(\d{1,2})[:.](\d{2})(?::\d{1,2})?$/);
  if (!plain) return undefined;
  const hour = Number(plain[1]);
  const minute = Number(plain[2]);
  if (hour > 23 || minute > 59) return undefined;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function timeToMinutes(value: string | undefined): number | null {
  if (!value) return null;
  const [h, m] = value.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

export function normalizeLegacyStatus(value: unknown, completion?: number | null): LegacyStatus {
  if (typeof value === 'string' && value.trim()) {
    const key = value
      .trim()
      .toLowerCase()
      .replace(/[\s-]+/g, '_')
      .replace(/[^a-z_]/g, '');
    if ((VALID_STATUSES as readonly string[]).includes(key)) return key as LegacyStatus;
    if (key.includes('partial')) return 'partial';
    if (key.includes('sleep') || key.includes('slep')) return 'slept';
    if (key.includes('skip')) return 'skipped';
    if (key.includes('not_done') || key.includes('notdone') || key.includes('miss')) return 'not_done';
    if (key.includes('not_started') || key.includes('notstarted')) return 'not_started';
    if (key.includes('progress') || key.includes('ongoing') || key.includes('started')) return 'in_progress';
    if (key.includes('pending') || key.includes('later') || key.includes('postpone')) return 'pending';
    if (key.includes('complete') || key.includes('done') || key.includes('finish')) return 'completed';
  }
  if (completion == null) return 'not_started';
  if (completion >= 100) return 'completed';
  if (completion > 0) return 'partial';
  return 'not_started';
}

function normalizeLegacyReason(value: unknown): LegacyReason | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z_]/g, '');
  if ((VALID_REASONS as readonly string[]).includes(key)) return key as LegacyReason;
  if (key.includes('sleep')) return 'slept';
  if (key.includes('tire') || key.includes('fatigue')) return 'tired';
  if (key.includes('distract')) return 'distracted';
  if (key.includes('personal') || key.includes('family') || key.includes('work')) return 'personal_work';
  if (key.includes('coach') || key.includes('class')) return 'coaching';
  if (key.includes('health') || key.includes('sick') || key.includes('ill') || key.includes('fever'))
    return 'health';
  if (key.includes('time')) return 'insufficient_time';
  return 'other';
}

function normalizeLegacySubject(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const key = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return SUBJECT_ALIASES[key] ?? null;
}

function looksLikeLegacyTask(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  const date = normalizeLegacyDate(pick(value, DATE_KEYS));
  const name = pick(value, NAME_KEYS);
  return Boolean(date && (typeof name === 'string' ? name.trim().length > 0 : typeof name === 'number'));
}

function completionFromRaw(raw: number | null, status: LegacyStatus): number {
  if (status === 'completed') return 100;
  let completion = raw == null ? 0 : raw > 0 && raw < 1 ? raw * 100 : raw;
  completion = Math.round(completion);
  if (status === 'partial') {
    if (completion < 1) return 50;
    return Math.max(1, Math.min(99, completion));
  }
  return Math.max(0, Math.min(99, completion));
}

export function normalizeLegacyRecord(raw: unknown): LegacyTaskRecord | null {
  if (!isRecord(raw)) return null;
  const scheduled_date = normalizeLegacyDate(pick(raw, DATE_KEYS));
  const rawName = pick(raw, NAME_KEYS);
  const activity_name =
    typeof rawName === 'string' ? rawName.trim() : typeof rawName === 'number' ? String(rawName) : '';
  if (!scheduled_date || activity_name.length < 1) return null;

  const start = normalizeTime(pick(raw, START_KEYS)) ?? '12:30';
  const end = normalizeTime(pick(raw, END_KEYS));
  let planned = toNumber(pick(raw, PLANNED_KEYS));
  const startMin = timeToMinutes(start);
  const endMin = timeToMinutes(end);
  if ((planned == null || planned <= 0) && startMin != null && endMin != null && endMin > startMin) {
    planned = endMin - startMin;
  }
  const planned_minutes = Math.max(1, Math.min(1440, Math.round(planned ?? 60)));
  const actualRaw = toNumber(pick(raw, ACTUAL_KEYS));
  const actual_minutes = Math.max(0, Math.min(1440, Math.round(actualRaw ?? 0)));

  const completionRaw = toNumber(pick(raw, COMPLETION_KEYS));
  const status = normalizeLegacyStatus(pick(raw, STATUS_KEYS), completionRaw);
  const completion_percentage = completionFromRaw(completionRaw, status);

  const subject_slug = normalizeLegacySubject(pick(raw, SUBJECT_KEYS));
  const breakFlag = raw.is_break;
  const is_break =
    typeof breakFlag === 'boolean'
      ? breakFlag
      : typeof breakFlag === 'string'
        ? breakFlag.trim().toLowerCase() === 'true'
        : !subject_slug && /(^|\b)(break|walk|walking|lunch|dinner|rest)(\b|$)/i.test(activity_name);

  const notesValue = pick(raw, NOTES_KEYS);
  const notes = typeof notesValue === 'string' && notesValue.trim() ? notesValue.trim().slice(0, 1000) : null;

  const record: LegacyTaskRecord = {
    scheduled_date,
    activity_name,
    scheduled_start: start,
    planned_minutes,
    actual_minutes,
    status,
    completion_percentage,
    notes,
    subject_slug,
    is_break,
  };

  if (status === 'slept') {
    record.missed_reason = 'slept';
  } else if (status === 'pending' || status === 'not_done' || status === 'skipped') {
    record.missed_reason = normalizeLegacyReason(pick(raw, REASON_KEYS));
  } else {
    record.missed_reason = null;
  }
  return record;
}

export function legacyRecordSignature(record: LegacyTaskRecord): string {
  return `${record.scheduled_date}|${record.scheduled_start ?? '12:30'}|${record.activity_name.trim().toLowerCase()}`;
}

function emptyExtraction(source?: string): LegacyExtraction {
  return { records: [], skipped: 0, warnings: [], sources: source ? [source] : [] };
}

function mapTaskArray(items: unknown[], source: string): LegacyExtraction {
  const result = emptyExtraction(source);
  for (const item of items) {
    const mapped = normalizeLegacyRecord(item);
    if (mapped) result.records.push(mapped);
    else result.skipped += 1;
  }
  if (result.records.length === 0) {
    result.warnings.push(
      `${source}: found ${items.length} item(s), but none had a usable date and activity name.`,
    );
  } else if (result.skipped > 0) {
    result.warnings.push(`${source}: skipped ${result.skipped} item(s) without a usable date or activity name.`);
  }
  return result;
}

/** Recursively finds the largest task-like array inside any parsed JSON value. */
export function findLegacyTaskArray(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown[] | null {
  if (depth > 6 || value === null || value === undefined || typeof value !== 'object') return null;
  if (seen.has(value)) return null;
  seen.add(value);
  if (Array.isArray(value)) {
    const taskLike = value.filter(looksLikeLegacyTask);
    if (taskLike.length > 0) {
      // Arrays can contain a few malformed rows; keep the whole array so the
      // mapping step can report them as skipped instead of silently losing them.
      return value;
    }
    let best: unknown[] | null = null;
    for (const item of value) {
      const found = findLegacyTaskArray(item, depth + 1, seen);
      if (found && (!best || found.length > best.length)) best = found;
    }
    return best;
  }
  let best: unknown[] | null = null;
  for (const key of Object.keys(value as Record<string, unknown>)) {
    const found = findLegacyTaskArray((value as Record<string, unknown>)[key], depth + 1, seen);
    if (found && (!best || found.length > best.length)) best = found;
  }
  return best;
}

export function extractLegacyRecordsFromUnknown(value: unknown, source: string): LegacyExtraction {
  const array = findLegacyTaskArray(value);
  if (!array) {
    const result = emptyExtraction(source);
    result.warnings.push(`${source}: no task-like records were found.`);
    return result;
  }
  return mapTaskArray(array, source);
}

export function mergeLegacyExtractions(extractions: LegacyExtraction[]): LegacyExtraction {
  const merged = emptyExtraction();
  const seen = new Set<string>();
  for (const extraction of extractions) {
    merged.skipped += extraction.skipped;
    merged.warnings.push(...extraction.warnings);
    merged.sources.push(...extraction.sources);
    for (const record of extraction.records) {
      const signature = legacyRecordSignature(record);
      if (seen.has(signature)) continue;
      seen.add(signature);
      merged.records.push(record);
    }
  }
  return merged;
}

// ---------------------------------------------------------------------------
// Browser-local legacy data
// ---------------------------------------------------------------------------
const OWN_LOCAL_KEYS = new Set(['bankprep.theme', 'bankprep.sidebar.collapsed']);
const LEGACY_KEY_PATTERN = /bank.?prep|study|tracker|exam|task/i;
const OWN_IDB_PATTERN = /^(?:bankprep-offline|bankprep-records$|\/?bankprep-local-v3(?:$|\/))/i;
const LEGACY_IDB_PATTERN = /bank.?prep|study|tracker/i;

function readLocalStorageLegacy(): LegacyExtraction[] {
  const extractions: LegacyExtraction[] = [];
  if (typeof localStorage === 'undefined') return extractions;
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key || /^(?:bp\.|sb-)/.test(key) || OWN_LOCAL_KEYS.has(key) || key.startsWith('bankprep.timerTask.'))
      continue;
    if (!LEGACY_KEY_PATTERN.test(key)) continue;
    const raw = localStorage.getItem(key);
    if (!raw || raw.length > 2_000_000) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      continue;
    }
    const extraction = extractLegacyRecordsFromUnknown(parsed, `localStorage: ${key}`);
    if (extraction.records.length > 0) extractions.push(extraction);
  }
  return extractions;
}

function readAllFromStore(db: IDBDatabase, storeName: string): Promise<unknown[]> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.getAll();
      request.onsuccess = () => resolve(Array.isArray(request.result) ? request.result.slice(0, 5000) : []);
      request.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

function openExistingDatabase(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(name);
      request.onupgradeneeded = () => {
        // The database disappeared between listing and opening. Do not create it.
        request.transaction?.abort();
        resolve(null);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIndexedDbLegacy(): Promise<LegacyExtraction[]> {
  const extractions: LegacyExtraction[] = [];
  if (typeof indexedDB === 'undefined') return extractions;
  const listDatabases = (indexedDB as IDBFactory & { databases?: () => Promise<IDBDatabaseInfo[]> }).databases;
  if (typeof listDatabases !== 'function') return extractions;
  let databases: IDBDatabaseInfo[] = [];
  try {
    databases = await indexedDB.databases();
  } catch {
    return extractions;
  }
  for (const info of databases) {
    const name = info.name;
    if (!name || OWN_IDB_PATTERN.test(name) || !LEGACY_IDB_PATTERN.test(name)) continue;
    const db = await openExistingDatabase(name);
    if (!db) continue;
    try {
      const storeNames = Array.from(db.objectStoreNames);
      for (const storeName of storeNames) {
        const rows = await readAllFromStore(db, storeName);
        if (rows.length === 0) continue;
        const extraction = extractLegacyRecordsFromUnknown(rows, `IndexedDB: ${name}/${storeName}`);
        if (extraction.records.length > 0) extractions.push(extraction);
      }
    } finally {
      db.close();
    }
  }
  return extractions;
}

/** Scans old BankPrep keys/databases in this browser without modifying them. */
export async function scanBrowserLegacySources(): Promise<LegacyExtraction> {
  const local = readLocalStorageLegacy();
  let indexed: LegacyExtraction[] = [];
  try {
    indexed = await readIndexedDbLegacy();
  } catch {
    indexed = [];
  }
  const merged = mergeLegacyExtractions([...local, ...indexed]);
  if (merged.records.length === 0) {
    merged.warnings.push(
      "No legacy BankPrep task data was found in this browser's local storage or IndexedDB. You can still upload a JSON, SQLite or SQL export below.",
    );
  }
  return merged;
}

// ---------------------------------------------------------------------------
// SQLite and SQL files (sql.js is loaded only when needed)
// ---------------------------------------------------------------------------
async function loadSqlJs() {
  const [{ default: initSqlJs }, wasmModule] = await Promise.all([
    import('sql.js'),
    import('sql.js/dist/sql-wasm.wasm?url'),
  ]);
  const wasmUrl = wasmModule.default;
  return initSqlJs({ locateFile: () => wasmUrl });
}

async function extractFromSqlite(
  bytes: Uint8Array,
  source: string,
  asSqlText: boolean,
): Promise<LegacyExtraction> {
  let SQL: Awaited<ReturnType<typeof loadSqlJs>>;
  try {
    SQL = await loadSqlJs();
  } catch {
    throw new AppError('The SQLite reader could not be loaded. Check your connection and try again.');
  }
  let db: import('sql.js').Database | null = null;
  try {
    db = new SQL.Database(asSqlText ? undefined : bytes);
    if (asSqlText) {
      db.run(new TextDecoder('utf-8').decode(bytes));
    }
    const tableResult = db.exec("SELECT name FROM sqlite_master WHERE type = 'table'");
    const tableNames = (tableResult[0]?.values ?? [])
      .map((row) => String(row[0]))
      .filter((name) => !name.startsWith('sqlite_'));
    if (tableNames.length === 0) {
      const empty = emptyExtraction(source);
      empty.warnings.push(`${source}: no tables were found in this file.`);
      return empty;
    }
    const candidates: LegacyExtraction[] = [];
    for (const tableName of tableNames) {
      const safeName = tableName.replace(/"/g, '""');
      let result;
      try {
        result = db.exec(`SELECT * FROM "${safeName}" LIMIT 5000`);
      } catch {
        continue;
      }
      const first = result[0];
      if (!first || first.values.length === 0) continue;
      const columns = first.columns.map(String);
      const rows = first.values.map((row) => Object.fromEntries(columns.map((col, i) => [col, row[i]])));
      const extraction = mapTaskArray(rows, `${source} · table ${tableName}`);
      if (extraction.records.length > 0) candidates.push(extraction);
    }
    if (candidates.length === 0) {
      const empty = emptyExtraction(source);
      empty.warnings.push(`${source}: no table contained task-like records with a date and activity name.`);
      return empty;
    }
    const best = candidates.sort((a, b) => b.records.length - a.records.length)[0];
    best.sources = [source];
    return best;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      asSqlText
        ? 'The SQL dump could not be loaded. Make sure it is a plain SQLite dump with INSERT statements.'
        : 'This file is not a readable SQLite database.',
    );
  } finally {
    try {
      db?.close();
    } catch {
      // ignore close errors
    }
  }
}

/** Reads a legacy JSON export, SQLite database file or SQL dump chosen by the user. */
export async function parseLegacyFile(file: File): Promise<LegacyExtraction> {
  if (file.size > MAX_LEGACY_FILE_BYTES) {
    throw new AppError('This file is larger than 15 MB and was not read.');
  }
  const name = file.name || 'uploaded file';
  const extension = name.toLowerCase().split('.').pop() ?? '';
  if (['sqlite', 'sqlite3', 'db'].includes(extension)) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return extractFromSqlite(bytes, name, false);
  }
  if (extension === 'sql') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    return extractFromSqlite(bytes, name, true);
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new AppError('The file could not be read. Try choosing it again.');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AppError(
      'This file is not valid JSON. Choose a BankPrep legacy JSON export, SQLite file or SQL dump.',
    );
  }
  return extractLegacyRecordsFromUnknown(parsed, name);
}
