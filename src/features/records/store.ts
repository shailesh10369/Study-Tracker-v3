import { openDB } from 'idb';
import { supabase } from '@/lib/supabase';
import { LOCAL_ID } from '@/lib/localId';

export type Kind =
  | 'preferences'
  | 'practice'
  | 'vocabulary'
  | 'grammar'
  | 'awareness'
  | 'round'
  | 'math'
  | 'stars'
  | 'recent';
export type Item = { id: string };
export type Entry = {
  owner: string;
  kind: Kind;
  key: string;
  payload: Item | null;
  version: number;
  op: string;
  dirty: boolean;
  conflict?: boolean;
};
type Remote = {
  user_id: string;
  kind: Kind;
  record_key: string;
  payload: Item | null;
  version: number;
  operation_id: string;
};
function database() {
  return openDB('bankprep-records', 1, {
    upgrade(db) {
      db.createObjectStore('entries', { keyPath: ['owner', 'kind', 'key'] }).createIndex('owner', 'owner');
    },
  });
}
let connection: ReturnType<typeof database> | undefined;
const db = () => (connection ??= database());
export async function readEntries(id: string): Promise<Entry[]> {
  return (await db()).getAllFromIndex('entries', 'owner', id);
}
const realAccount = (id: string) => id !== LOCAL_ID;
const events = new EventTarget();
const bus =
  typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
    ? new BroadcastChannel('bankprep-records')
    : null;
if (bus) bus.onmessage = (e) => events.dispatchEvent(new Event(e.data));
export function onChange(id: string, fn: () => void) {
  events.addEventListener(id, fn);
  return () => events.removeEventListener(id, fn);
}
function announce(id: string) {
  events.dispatchEvent(new Event(id));
  bus?.postMessage(id);
}
export async function saveEntry(id: string, kind: Kind, key: string, payload: Item | null) {
  if (!id || !key || key.length > 120) throw Error('Invalid record');
  const tx = (await db()).transaction('entries', 'readwrite');
  const previous: Entry | undefined = await tx.store.get([id, kind, key]);
  if (previous && JSON.stringify(previous.payload) === JSON.stringify(payload)) return;
  await tx.store.put({
    owner: id,
    kind,
    key,
    payload,
    version: previous?.version ?? 0,
    op: crypto.randomUUID(),
    dirty: realAccount(id),
  } satisfies Entry);
  await tx.done;
  announce(id);
  schedule(id);
}
export function reconcile(local: Entry | undefined, remote: Remote): Entry {
  if (local && local.version > remote.version) return local;
  if (local?.dirty && local.op !== remote.operation_id) {
    if (local.version === remote.version) return local;
    return { ...local, conflict: true };
  }
  return {
    owner: remote.user_id,
    kind: remote.kind,
    key: remote.record_key,
    payload: remote.payload,
    version: remote.version,
    op: remote.operation_id,
    dirty: false,
  };
}
async function receive(rows: Remote[], sent?: Entry) {
  const tx = (await db()).transaction('entries', 'readwrite');
  for (const r of rows) {
    const local: Entry | undefined = await tx.store.get([r.user_id, r.kind, r.record_key]);
    if (local && sent && sent.op === r.operation_id && local.op !== sent.op) {
      await tx.store.put({ ...local, version: r.version });
    } else await tx.store.put(reconcile(local, r));
  }
  await tx.done;
}
export const syncState = new Map<string, 'saving' | 'failed' | 'idle'>();
const timers = new Map<string, number>();
export async function purgeAccountEntries(id: string) {
  clearTimeout(timers.get(id));
  timers.delete(id);
  const purge = async () => {
    const tx = (await db()).transaction('entries', 'readwrite');
    const keys = await tx.store.index('owner').getAllKeys(id);
    await Promise.all(keys.map(key => tx.store.delete(key)));
    await tx.done;
    syncState.delete(id);
  };
  if (navigator.locks) await navigator.locks.request('bp-records-' + id, purge);
  else await purge();
}

export function schedule(id: string) {
  if (!realAccount(id)) return;
  clearTimeout(timers.get(id));
  timers.set(
    id,
    window.setTimeout(() => void syncEntries(id, false), 450),
  );
}
export async function syncEntries(id: string, pull = true) {
  if (!supabase || !id || !realAccount(id) || !navigator.onLine) return;
  const client = supabase;
  const sync = async () => {
    syncState.set(id, 'saving');
    events.dispatchEvent(new Event(id));
    try {
      const key = 'bp.records.since.' + id;
      const since = (await (await db()).countFromIndex('entries', 'owner', id)) ? localStorage.getItem(key) : null;
      let latest = since;
      if (pull)
        for (let offset = 0; ; offset += 500) {
          let query = client.from('study_records').select('*').eq('user_id', id);
          if (since) query = query.gte('updated_at', since);
          const { data, error } = await query
            .order('updated_at')
            .order('id')
            .range(offset, offset + 499);
          if (error) throw error;
          if (data.length) await receive(data as Remote[]);
          const stamp = data.at(-1)?.updated_at;
          if (stamp) latest = stamp;
          if (data.length < 500) break;
        }
      if (latest) localStorage.setItem(key, latest);
      for (const row of await readEntries(id)) {
        if (!row.dirty || row.conflict) continue;
        const { data: auth } = await client.auth.getSession();
        if (auth.session?.user.id !== id) throw Error('Sign in again to sync');
        const { data, error } = await client.rpc('sync_study_record', {
          p_kind: row.kind,
          p_key: row.key,
          p_payload: row.payload,
          p_version: row.version,
          p_operation: row.op,
        });
        if (error || data?.user_id !== id) throw error ?? Error('Sync failed');
        await receive([data], row);
      }
      syncState.set(id, 'idle');
    } catch {
      syncState.set(id, 'failed');
    }
    announce(id);
  };
  if (navigator.locks) await navigator.locks.request('bp-records-' + id, sync);
  else await sync();
}
export async function resolve(row: Entry, keepLocal: boolean) {
  if (!supabase) return;
  const { data, error } = await supabase
    .from('study_records')
    .select('*')
    .eq('user_id', row.owner)
    .eq('kind', row.kind)
    .eq('record_key', row.key)
    .single();
  if (error) throw error;
  const tx = (await db()).transaction('entries', 'readwrite');
  const current = await tx.store.get([row.owner, row.kind, row.key]);
  if (current.op === row.op)
    await tx.store.put(
      keepLocal
        ? { ...row, version: data.version, conflict: false, op: crypto.randomUUID() }
        : reconcile(undefined, data),
    );
  await tx.done;
  announce(row.owner);
  schedule(row.owner);
}
