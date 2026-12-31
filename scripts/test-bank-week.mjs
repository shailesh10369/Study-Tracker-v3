// Executes the project migrations in PGlite and checks
// the schedule. Run with node scripts/test-bank-week.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const schema = fs
  .readdirSync('supabase/migrations')
  .sort()
  .map((n) => fs.readFileSync('supabase/migrations/' + n, 'utf8'))
  .join('\n');
const db = new PGlite();

const prelude = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key,
    email text,
    raw_user_meta_data jsonb default '{}'::jsonb
  );
  create or replace function auth.uid() returns uuid
  language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
`;

await db.exec(prelude);
await db.exec(schema);
console.log('✓ Local database migrations executed');

const id = '11111111-1111-4111-8111-111111111111';
await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
await db.query('insert into auth.users (id) values ($1)', [id]);
await db.query("select ensure_daily_plan((now() at time zone 'Asia/Kolkata')::date)");
const sql = fs.readFileSync('scripts/install-bank-week.sql', 'utf8');
await db.exec(sql);
await db.exec(sql);
const rows = (
  await db.query(
    'select day_of_week d,count(*)::int n, min(start_time)::text s,max(end_time)::text e,sum(planned_minutes) filter(where not i.is_break)::int m from timetable_templates t join timetable_items i on i.template_id=t.id where t.is_active group by 1 order by 1',
  )
).rows;
assert.equal(rows.length, 7);
for (const row of rows) {
  const weekend = row.d === 0 || row.d === 6;
  assert.equal(row.n, weekend ? 5 : 15);
  assert.equal(row.s, '12:30:00');
  assert.equal(row.e, weekend ? '17:00:00' : '20:30:00');
  assert.equal(row.m, weekend ? 270 : 390);
}
assert.equal(
  (
    await db.query(
      'select count(*)::int as n from daily_plans p join timetable_templates t on p.template_id=t.id where t.is_active',
    )
  ).rows[0].n,
  1,
);
assert.equal(
  (
    await db.query(
      "select count(*)::int as n from timetable_templates where not is_active and plan_name='Bank exam'",
    )
  ).rows[0].n,
  7,
);
console.log('Bank week, idempotence, active date and prior template passed');
await db.close();
