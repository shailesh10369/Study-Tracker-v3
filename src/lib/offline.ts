import { openDB, type IDBPDatabase } from 'idb';
import type { Task, TaskPatch, TimerState } from '@/types/database.types';
import { isNetworkError, toAppError } from './errors';
import { requireSupabase } from './supabase';

// ---------------------------------------------------------------------------
// IndexedDB cache and outbox
// ---------------------------------------------------------------------------
// Supabase remains the authoritative database. IndexedDB only holds a read
// cache for recently used screens and a queue of offline mutations. Every key
// includes the authenticated user id so accounts never share cached records.

const DB_NAME = 'bankprep-offline-v2';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase> | null = null;

function getDb(): Promise<IDBPDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this browser.'));
  }
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('cache')) db.createObjectStore('cache');
        if (!db.objectStoreNames.contains('outbox')) {
          const outbox = db.createObjectStore('outbox', { keyPath: 'id' });
          outbox.createIndex('by-user', 'userId');
        }
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
      },
    });
  }
  return dbPromise;
}

export interface CacheRecord<T> {
  value: T;
  savedAt: string;
}

export async function cacheGet<T>(userId: string, key: string): Promise<CacheRecord<T> | null> {
  try {
    const db = await getDb();
    const record = (await db.get('cache', `${userId}:${key}`)) as CacheRecord<T> | undefined;
    return record ?? null;
  } catch {
    return null;
  }
}

export async function cacheSet<T>(userId: string, key: string, value: T): Promise<void> {
  try {
    const db = await getDb();
    await db.put('cache', { value, savedAt: new Date().toISOString() }, `${userId}:${key}`);
  } catch {
    // A cache write failure must never break a successful cloud save.
  }
}

export async function clearUserCache(userId: string): Promise<void> {
  try {
    const db = await getDb();
    const keys = await db.getAllKeys('cache');
    await Promise.all(
      keys
        .filter((key) => typeof key === 'string' && key.startsWith(`${userId}:`))
        .map((key) => db.delete('cache', key)),
    );
  } catch {
    // ignore
  }
}

export async function purgeOfflineAccount(userId: string) {
  const db = await getDb();
  const tx = db.transaction(['cache', 'outbox', 'meta'], 'readwrite');
  const cache = tx.objectStore('cache');
  const outbox = tx.objectStore('outbox');
  const [keys, queued] = await Promise.all([
    cache.getAllKeys(),
    outbox.index('by-user').getAllKeys(userId),
  ]);
  await Promise.all([
    ...keys.filter(k => String(k).startsWith(userId + ':')).map(k => cache.delete(k)),
    ...queued.map(k => outbox.delete(k)),
    tx.objectStore('meta').delete(metaKey(userId)),
    tx.done,
  ]);
}

export interface SyncMeta {
  lastSyncedAt: string | null;
  lastUserId?: string;
}

function metaKey(userId: string): string {
  return `${userId}:meta`;
}

export async function getSyncMeta(userId: string): Promise<SyncMeta> {
  try {
    const db = await getDb();
    const meta = (await db.get('meta', metaKey(userId))) as SyncMeta | undefined;
    return meta ?? { lastSyncedAt: null };
  } catch {
    return { lastSyncedAt: null };
  }
}

export async function setSyncMeta(userId: string, patch: Partial<SyncMeta>): Promise<void> {
  try {
    const db = await getDb();
    const current = (await db.get('meta', metaKey(userId))) as SyncMeta | undefined;
    await db.put('meta', { ...(current ?? { lastSyncedAt: null }), ...patch }, metaKey(userId));
  } catch {
    // ignore
  }
}

export type OutboxKind = 'task_update' | 'reschedule_task' | 'timer_finish';

export interface OutboxOperation {
  id: string;
  userId: string;
  kind: OutboxKind;
  taskId?: string;
  patch?: TaskPatch;
  expectedVersion?: number;
  targetDate?: string;
  endedAt?: string;
  startedAt?: string;
  createdAt: string;
  status: 'pending' | 'failed';
  error?: string;
  attempts: number;
}

function emitOutboxChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('bankprep:outbox-changed'));
  }
}

export function newOperationId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  // RFC 4122 v4 fallback for older browsers.
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function enqueueOutbox(
  userId: string,
  op: Omit<OutboxOperation, 'userId' | 'createdAt' | 'status' | 'attempts'>,
): Promise<OutboxOperation> {
  const full: OutboxOperation = {
    ...op,
    userId,
    createdAt: new Date().toISOString(),
    status: 'pending',
    attempts: 0,
  };
  const db = await getDb();
  await db.put('outbox', full);
  emitOutboxChanged();
  return full;
}

export async function getOutbox(userId: string): Promise<OutboxOperation[]> {
  try {
    const db = await getDb();
    const ops = (await db.getAllFromIndex('outbox', 'by-user', userId)) as OutboxOperation[];
    return ops.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  } catch {
    return [];
  }
}

export async function getOutboxCounts(userId: string): Promise<{ pending: number; failed: number }> {
  const ops = await getOutbox(userId);
  return {
    pending: ops.filter((o) => o.status === 'pending').length,
    failed: ops.filter((o) => o.status === 'failed').length,
  };
}

export async function removeOutbox(id: string): Promise<void> {
  try {
    const db = await getDb();
    await db.delete('outbox', id);
    emitOutboxChanged();
  } catch {
    // ignore
  }
}

async function updateOutbox(id: string, patch: Partial<OutboxOperation>): Promise<void> {
  try {
    const db = await getDb();
    const existing = (await db.get('outbox', id)) as OutboxOperation | undefined;
    if (!existing) return;
    await db.put('outbox', { ...existing, ...patch });
    emitOutboxChanged();
  } catch {
    // ignore
  }
}

export function isOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine !== false;
}

/** Mirrors the server rules so the UI can update before the network replies. */
export function optimisticTask(task: Task, patch: TaskPatch): Task {
  const status = patch.status ?? task.status;
  let completion = task.completion_percentage;
  if (status === 'completed') completion = 100;
  else if (patch.completion_percentage !== undefined) completion = patch.completion_percentage;
  else if (status === 'not_started' || task.status === 'completed') completion = 0;

  let missedReason = task.missed_reason;
  if (status === 'slept') missedReason = 'slept';
  else if (status === 'distracted') missedReason = 'distracted';
  else if (status === 'pending' || status === 'not_done' || status === 'skipped' || status === 'rescheduled') {
    if (patch.missed_reason !== undefined) missedReason = patch.missed_reason;
  } else missedReason = null;

  return {
    ...task,
    status,
    completion_percentage: completion,
    missed_reason: missedReason,
    lost_minutes:
      missedReason === 'slept' || missedReason === 'distracted'
        ? (patch.lost_minutes ?? (missedReason === task.missed_reason ? (task.lost_minutes ?? 0) : 0))
        : 0,
    notes: patch.notes !== undefined ? (patch.notes?.trim() ? patch.notes.trim() : null) : task.notes,
    actual_minutes: patch.actual_minutes !== undefined ? patch.actual_minutes : task.actual_minutes,
    attempted_questions: patch.attempted_questions ?? task.attempted_questions,
    correct_answers: patch.correct_answers ?? task.correct_answers,
    incorrect_answers: patch.incorrect_answers ?? task.incorrect_answers,
    topic_id: patch.topic_id !== undefined ? patch.topic_id : task.topic_id,
    version: task.version + 1,
    updated_at: new Date().toISOString(),
  };
}

export function optimisticTimerState(
  state: TimerState | null,
  patch: Partial<TimerState>,
  userId: string,
): TimerState {
  const base: TimerState = state ?? {
    user_id: userId,
    mode: 'stopwatch',
    phase: 'focus',
    status: 'idle',
    task_id: null,
    started_at: null,
    segment_started_at: null,
    accumulated_seconds: 0,
    target_seconds: 0,
    cycle_count: 0,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };
  return { ...base, ...patch, updated_at: new Date().toISOString() };
}

function patchMatchesTask(task: Record<string, unknown>, patch: TaskPatch): boolean {
  if (patch.status !== undefined && task.status !== patch.status) return false;
  if (patch.completion_percentage !== undefined && task.completion_percentage !== patch.completion_percentage)
    return false;
  if (patch.status === 'completed' && task.completion_percentage !== 100) return false;
  if (patch.status === 'not_started' && task.completion_percentage !== 0) return false;
  if (patch.missed_reason !== undefined && (task.missed_reason ?? null) !== patch.missed_reason) return false;
  if (patch.status === 'slept' && task.missed_reason !== 'slept') return false;
  if (patch.status === 'distracted' && task.missed_reason !== 'distracted') return false;
  if (patch.lost_minutes !== undefined && task.lost_minutes !== patch.lost_minutes) return false;
  if (patch.notes !== undefined && (task.notes ?? null) !== (patch.notes?.trim() ? patch.notes.trim() : null))
    return false;
  if (patch.actual_minutes !== undefined && task.actual_minutes !== patch.actual_minutes) return false;
  if (patch.attempted_questions !== undefined && task.attempted_questions !== patch.attempted_questions)
    return false;
  if (patch.correct_answers !== undefined && task.correct_answers !== patch.correct_answers) return false;
  if (patch.incorrect_answers !== undefined && task.incorrect_answers !== patch.incorrect_answers) return false;
  if (patch.topic_id !== undefined && (task.topic_id ?? null) !== patch.topic_id) return false;
  return true;
}

export interface FlushResult {
  processed: number;
  failed: number;
  remaining: number;
  offline: boolean;
}

const activeFlushes = new Map<string, Promise<FlushResult>>();

/**
 * Sends queued operations in order. Each operation carries a unique id, so a
 * retry after a lost response cannot apply the same change twice. A version
 * conflict is never overwritten automatically: the operation is marked failed
 * and waits for an explicit retry by the user.
 */
export function flushOutbox(userId: string): Promise<FlushResult> {
  const inFlight = activeFlushes.get(userId);
  if (inFlight) return inFlight;
  const promise = runFlush(userId).finally(() => activeFlushes.delete(userId));
  activeFlushes.set(userId, promise);
  return promise;
}

async function runFlush(userId: string): Promise<FlushResult> {
  const client = requireSupabase();
  let processed = 0;
  let failed = 0;
  let offline = false;
  const ops = (await getOutbox(userId)).filter((o) => o.status === 'pending');

  for (const op of ops) {
    if (!isOnline()) {
      offline = true;
      break;
    }
    try {
      if (op.kind === 'task_update') {
        const { error } = await client.rpc('apply_task_update', {
          p_task_id: op.taskId,
          p_patch: op.patch ?? {},
          p_expected_version: op.expectedVersion ?? null,
          p_operation_id: op.id,
        });
        if (error) throw error;
      } else if (op.kind === 'reschedule_task') {
        const { error } = await client.rpc('reschedule_task', {
          p_task_id: op.taskId,
          p_target_date: op.targetDate,
          p_operation_id: op.id,
        });
        if (error) throw error;
      } else if (op.kind === 'timer_finish') {
        const { error } = op.startedAt
          ? await client.rpc('timer_event_checked', {
              p_action: 'finish',
              p_started_at: op.startedAt,
              p_operation_id: op.id,
              p_at: op.endedAt ?? new Date().toISOString(),
            })
          : await client.rpc('timer_event', {
              p_action: 'finish',
              p_mode: null,
              p_phase: null,
              p_task_id: null,
              p_target_seconds: null,
              p_operation_id: op.id,
              p_at: op.endedAt ?? new Date().toISOString(),
            });
        if (error) throw error;
      }
      await removeOutbox(op.id);
      processed += 1;
    } catch (err) {
      const appErr = toAppError(err);
      if (isNetworkError(err)) {
        offline = true;
        break;
      }

      if (op.kind === 'task_update' && (appErr.code === 'version_conflict' || appErr.code === '40001')) {
        // The change may already be on the server, or another device may have
        // changed the task. Only discard the operation when the stored row
        // already matches every field in the queued patch.
        const { data: current, error } = await client
          .from('tasks')
          .select('*')
          .eq('id', op.taskId)
          .eq('user_id', userId)
          .maybeSingle();
        if (error && isNetworkError(error)) {
          offline = true;
          break;
        }
        if (current && patchMatchesTask(current as Record<string, unknown>, op.patch ?? {})) {
          await removeOutbox(op.id);
          processed += 1;
          continue;
        }
        await updateOutbox(op.id, {
          status: 'failed',
          error: 'Another device changed this task. Open Sync to retry on the latest version.',
          attempts: op.attempts + 1,
        });
        failed += 1;
        continue;
      }

      if (op.kind === 'timer_finish' && (appErr.code === 'timer_not_active' || appErr.code === 'P0001')) {
        const { data: state, error } = await client
          .from('timer_state')
          .select('status')
          .eq('user_id', userId)
          .maybeSingle();
        if (error && isNetworkError(error)) {
          offline = true;
          break;
        }
        if ((state as { status?: string } | null)?.status === 'idle') {
          await removeOutbox(op.id);
          processed += 1;
          continue;
        }
      }

      await updateOutbox(op.id, { status: 'failed', error: appErr.userMessage, attempts: op.attempts + 1 });
      failed += 1;
    }
  }

  if (processed > 0) await setSyncMeta(userId, { lastSyncedAt: new Date().toISOString() });
  const pending = await getOutboxCounts(userId);
  return { processed, failed, remaining: pending.pending + pending.failed, offline };
}

/**
 * Explicit user action: retry failed operations on top of the latest cloud
 * version of each task. Without this action a stale queued change never
 * overwrites work saved from another device.
 */
export async function retryFailedOperations(userId: string): Promise<number> {
  const client = requireSupabase();
  const ops = (await getOutbox(userId)).filter((o) => o.status === 'failed');
  let retried = 0;
  for (const op of ops) {
    if (op.kind === 'task_update' || op.kind === 'reschedule_task') {
      const { data, error } = await client
        .from('tasks')
        .select('version')
        .eq('id', op.taskId)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) throw error;
      if (!data) {
        await updateOutbox(op.id, { error: 'The original task no longer exists.' });
        continue;
      }
      await updateOutbox(op.id, {
        status: 'pending',
        error: undefined,
        expectedVersion: (data as { version: number }).version,
      });
    } else {
      await updateOutbox(op.id, { status: 'pending', error: undefined });
    }
    retried += 1;
  }
  return retried;
}
