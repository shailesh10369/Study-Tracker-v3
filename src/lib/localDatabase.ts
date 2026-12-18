import type { PGliteWorker } from '@electric-sql/pglite/worker';
import type { SupabaseClient } from '@supabase/supabase-js';

let pending: Promise<PGliteWorker> | undefined;
async function connect() {
  const { PGliteWorker } = await import('@electric-sql/pglite/worker');
  const worker = new Worker(new URL('./local.worker.ts', import.meta.url), { type: 'module' });
  return PGliteWorker.create(worker, { id: 'bankprep-study-v3' });
}
async function run(sql: string, values: unknown[]) {
  pending ??= connect().catch((error) => {
    pending = undefined;
    throw error;
  });
  return (await pending).query<{ item: unknown }>(sql, values);
}

function ident(name: string) {
  if (!/^[a-z_][a-z0-9_]*$/i.test(name)) throw Error('Invalid SQL identifier');
  return '"' + name + '"';
}
type RecordData = Record<string, unknown>;
type Reply = { data: unknown; error: unknown; count?: number };
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('bankprep-local-changes');
if (channel) channel.onmessage = () => window.dispatchEvent(new Event('local-study-update'));

// Only the query operators used in database.ts are supported. Bind every value,
// and encode results in Postgres so dates and numeric values match PostgREST.
class LocalQuery {
  constructor(private table: string) {}
  private filters: string[] = [];
  private sort: string[] = [];
  private values: unknown[] = [];
  private change = '';
  private paging = '';
  private bind(value: unknown) {
    return '$' + this.values.push(value);
  }
  select() {
    return this;
  }
  private where(name: string, op: string, value: unknown) {
    this.filters.push(ident(name) + op + this.bind(value));
    return this;
  }
  eq(n: string, v: unknown) {
    return this.where(n, '=', v);
  }
  gte(n: string, v: unknown) {
    return this.where(n, '>=', v);
  }
  lte(n: string, v: unknown) {
    return this.where(n, '<=', v);
  }
  order(n: string, options?: { ascending?: boolean }) {
    this.sort.push(ident(n) + (options?.ascending === false ? ' desc' : ' asc'));
    return this;
  }
  limit(n: number) {
    this.paging = ' limit ' + this.bind(n);
    return this;
  }
  range(a: number, b: number) {
    this.limit(b - a + 1);
    this.paging += ' offset ' + this.bind(a);
    return this;
  }
  update(patch: RecordData) {
    this.change =
      'update ' +
      ident(this.table) +
      ' set ' +
      Object.entries(patch)
        .map(([k, v]) => ident(k) + '=' + this.bind(v))
        .join(',');
    return this;
  }
  insert(row: RecordData) {
    this.change =
      'insert into ' +
      ident(this.table) +
      ' (' +
      Object.keys(row).map(ident).join(',') +
      ') values (' +
      Object.values(row)
        .map((v) => this.bind(v))
        .join(',') +
      ')';
    return this;
  }
  delete() {
    this.change = 'delete from ' + ident(this.table);
    return this;
  }
  maybeSingle() {
    return this.execute(true);
  }
  single() {
    return this.execute(true, true);
  }
  then(resolve: (r: Reply) => unknown, reject: (error: unknown) => unknown) {
    return this.execute().then(resolve, reject);
  }
  async execute(single = false, required = false): Promise<Reply> {
    try {
      const base =
        (this.change || 'select * from ' + ident(this.table)) +
        (this.filters.length ? ' where ' + this.filters.join(' and ') : '');
      const sql = this.change
        ? base + ' returning *'
        : base + (this.sort.length ? ' order by ' + this.sort.join(',') : '') + this.paging;
      const { rows } = await run(
        'with result as (' + sql + ') select to_jsonb(result) as item from result',
        this.values,
      );
      if (this.change) channel?.postMessage('changed');
      if ((required && !rows.length) || (single && rows.length > 1)) throw Error('Expected one record');
      return { data: single ? (rows[0]?.item ?? null) : rows.map((r) => r.item), count: rows.length, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
}

export const localDatabase = {
  from: (name: string) => new LocalQuery(name),
  async rpc(name: string, params: RecordData = {}): Promise<Reply> {
    try {
      const args = Object.keys(params).map((k, i) => ident(k) + ' => $' + (i + 1));
      const result = await run(
        'select to_jsonb(public.' + ident(name) + '(' + args.join(',') + ')) as item',
        Object.values(params).map((v) => (typeof v === 'object' && v !== null ? JSON.stringify(v) : v)),
      );
      if (!['initialize_user', 'ensure_daily_plan', 'get_study_streak', 'export_backup'].includes(name))
        channel?.postMessage(name);
      return { data: result.rows[0]?.item ?? null, error: null };
    } catch (error) {
      return { error, data: null };
    }
  },
} as unknown as SupabaseClient;
