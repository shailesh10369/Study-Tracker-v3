// Executes supabase/schema.sql in an in-memory PostgreSQL (PGlite) and checks
// the core database workflows. Run with: node scripts/test-schema.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

const schema = fs.readFileSync(new URL('../supabase/schema.sql', import.meta.url), 'utf8');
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
console.log('✓ schema.sql executes');
const prior = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
await db.query('insert into auth.users (id) values ($1)', [prior]);
await db.query("update timetable_items set activity_name = 'Keep custom timetable' where user_id = $1", [prior]);
const planning = fs.readFileSync(new URL('../supabase/migrations/0002_planning.sql', import.meta.url), 'utf8');
await db.exec(planning);
await db.query("select set_config('request.jwt.claim.sub', $1, false)", [prior]);
await db.query('select initialize_user()');
assert.equal(
  (
    await db.query(
      "select count(*)::int n from timetable_items where user_id = $1 and activity_name <> 'Keep custom timetable'",
      [prior],
    )
  ).rows[0].n,
  0,
);
console.log('✓ 0002 planning migration preserves existing customised timetable');

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

async function asUser(id) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id ?? '']);
}
async function one(sql, params = []) {
  const result = await db.query(sql, params);
  return result.rows[0];
}
async function scalar(sql, params = []) {
  const row = await one(sql, params);
  return Object.values(row)[0];
}
async function expectError(sql, params, pattern) {
  let failed = false;
  try {
    await db.query(sql, params);
  } catch (error) {
    failed = true;
    assert.match(String(error.message), pattern);
  }
  assert.equal(failed, true, `Expected error ${pattern}`);
}

// ---------------------------------------------------------------------------
// 1. Auth trigger + seeding
// ---------------------------------------------------------------------------
await db.query('insert into auth.users (id, email) values ($1, $2)', [A, 'a@example.com']);
assert.equal(await scalar('select count(*)::int from public.subjects where user_id = $1', [A]), 6);
assert.equal(await scalar('select count(*)::int from public.topics where user_id = $1', [A]), 69);
assert.equal(await scalar('select count(*)::int from public.timetable_templates where user_id = $1', [A]), 7);
assert.equal(
  await scalar(
    'select count(*)::int from public.timetable_items i join public.timetable_templates t on t.id = i.template_id where t.user_id = $1 and t.day_of_week = 1',
    [A],
  ),
  11,
);
assert.equal(
  await scalar(
    'select count(*)::int from public.timetable_items i join public.timetable_templates t on t.id = i.template_id where t.user_id = $1 and t.day_of_week = 6',
    [A],
  ),
  9,
);
await asUser(A);
await db.query('select public.initialize_user()');
assert.equal(await scalar('select count(*)::int from public.subjects where user_id = $1', [A]), 6);
assert.equal(await scalar('select count(*)::int from public.topics where user_id = $1', [A]), 69);
console.log('✓ auth trigger, default subjects, topics and templates seed once');

// Weekend schedule does not contain weekday-only subjects.
assert.equal(
  await scalar(
    "select count(*)::int from public.timetable_items i join public.timetable_templates t on t.id = i.template_id where t.user_id = $1 and t.day_of_week = 0 and i.activity_name in ('Maths concept learning','Data Interpretation','English learning','General and Banking Awareness')",
    [A],
  ),
  0,
);
console.log('✓ weekend template excludes weekday-only sessions');

// ---------------------------------------------------------------------------
// 2. Daily plan generation and idempotency
// ---------------------------------------------------------------------------
const monday = '2026-12-14';
const tuesday = '2026-12-15';
const saturday = '2026-12-19';
const p1 = await scalar('select public.ensure_daily_plan($1::date)', [monday]);
const p2 = await scalar('select public.ensure_daily_plan($1::date)', [monday]);
assert.equal(p1, p2);
assert.equal(await scalar('select count(*)::int from public.tasks where daily_plan_id = $1', [p1]), 11);
assert.equal(
  await scalar('select count(*)::int from public.tasks where daily_plan_id = $1 and is_break', [p1]),
  1,
);
await scalar('select public.ensure_daily_plan($1::date)', [saturday]);
assert.equal(
  await scalar(
    "select count(*)::int from public.tasks where scheduled_date = $1 and activity_name like '%Guidely%'",
    [saturday],
  ),
  1,
);
assert.equal(
  await scalar(
    "select count(*)::int from public.tasks where scheduled_date = $1 and activity_name = 'Maths concept learning'",
    [saturday],
  ),
  0,
);
console.log('✓ weekday and weekend plans generate once without duplicates');

const tasks = (
  await db.query('select * from public.tasks where daily_plan_id = $1 order by scheduled_start', [p1])
).rows;
const concept = tasks.find((t) => t.activity_name === 'Maths concept learning');
const practice = tasks.find((t) => t.activity_name === 'Maths question practice');
const di = tasks.find((t) => t.activity_name === 'Data Interpretation');
const walk = tasks.find((t) => t.is_break);
const reasoning = tasks.find((t) => t.activity_name === 'Reasoning practice');
assert.ok(concept && practice && di && walk && reasoning);

// ---------------------------------------------------------------------------
// 3. Smart status, partial completion, topic sharing, concurrency
// ---------------------------------------------------------------------------
const op1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const r1 = await scalar('select public.apply_task_update($1, $2::jsonb, $3, $4)', [
  concept.id,
  JSON.stringify({ status: 'partial', completion_percentage: 50 }),
  concept.version,
  op1,
]);
assert.equal(r1.status, 'partial');
assert.equal(r1.completion_percentage, 50);
// Same operation id is idempotent and does not bump the version twice.
const r1again = await scalar('select public.apply_task_update($1, $2::jsonb, $3, $4)', [
  concept.id,
  JSON.stringify({ status: 'partial', completion_percentage: 50 }),
  concept.version,
  op1,
]);
assert.equal(r1again.version, r1.version);

await expectError(
  'select public.apply_task_update($1, $2::jsonb, $3, null)',
  [concept.id, '{"status":"completed"}', concept.version],
  /version_conflict/,
);

const mathsTopic = await scalar("select id from public.topics where user_id = $1 and name = 'Percentage'", [A]);
const r2 = await scalar('select public.apply_task_update($1, $2::jsonb, $3, null)', [
  concept.id,
  JSON.stringify({ topic_id: mathsTopic }),
  r1.version,
]);
assert.equal(r2.topic_id, mathsTopic);
assert.equal(await scalar('select topic_id from public.tasks where id = $1', [practice.id]), mathsTopic);
console.log('✓ partial completion, version conflict, idempotency and shared maths topic');

const slept = await scalar('select public.apply_task_update($1, $2::jsonb, $3, null)', [
  concept.id,
  JSON.stringify({ status: 'slept' }),
  r2.version,
]);
assert.equal(slept.status, 'slept');
assert.equal(slept.missed_reason, 'slept');
assert.equal(slept.completion_percentage, 50);
const completed = await scalar('select public.apply_task_update($1, $2::jsonb, $3, null)', [
  concept.id,
  JSON.stringify({ status: 'completed' }),
  slept.version,
]);
assert.equal(completed.completion_percentage, 100);
assert.equal(completed.missed_reason, null);
console.log('✓ slept keeps partial credit; completed forces 100%');

// ---------------------------------------------------------------------------
// 4. Rescheduling (pending task -> next day, linked continuation)
// ---------------------------------------------------------------------------
const pendingDi = await scalar('select public.apply_task_update($1, $2::jsonb, $3, null)', [
  di.id,
  JSON.stringify({ status: 'pending', missed_reason: 'insufficient_time' }),
  di.version,
]);
const moveOp = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const moved = await scalar('select public.reschedule_task($1, $2::date, $3)', [di.id, tuesday, moveOp]);
assert.equal(moved.original.status, 'rescheduled');
assert.equal(moved.continuation.scheduled_start, '20:00:00');
assert.equal(pendingDi.status, 'pending');
assert.equal(moved.continuation.original_task_id, di.id);
assert.equal(moved.continuation.completion_percentage, 0);
assert.equal(moved.continuation.scheduled_date, tuesday);
const movedAgain = await scalar('select public.reschedule_task($1, $2::date, $3)', [di.id, tuesday, moveOp]);
assert.equal(movedAgain.continuation.id, moved.continuation.id);
assert.equal(
  await scalar(
    'select count(*)::int from public.tasks where original_task_id = $1 and scheduled_date = $2::date',
    [di.id, tuesday],
  ),
  1,
);
console.log('✓ reschedule keeps original history and creates one linked continuation');

// ---------------------------------------------------------------------------
// 5. Day overrides
// ---------------------------------------------------------------------------
await expectError('select public.set_day_override($1::date, false, null, null)', [monday], /plan_has_progress/);
const override = await scalar('select public.set_day_override($1::date, true, null, $2)', [
  '2026-12-20',
  'Rest day',
]);
assert.equal(override.regenerated, true);
assert.equal(
  await scalar("select is_rest_day from public.daily_plans where plan_date = '2026-12-20' and user_id = $1", [A]),
  true,
);
assert.equal(
  await scalar("select count(*)::int from public.tasks where scheduled_date = '2026-12-20' and user_id = $1", [A]),
  0,
);
console.log('✓ day override applies to untouched days and refuses days with progress');

// Reordering swaps activity content between fixed time slots.
const dayItems = (
  await db.query(
    'select i.* from public.timetable_items i join public.timetable_templates t on t.id = i.template_id where t.user_id = $1 and t.day_of_week = 1 order by i.start_time',
    [A],
  )
).rows;
const reorder = await scalar('select public.reorder_timetable_item($1, $2)', [dayItems[0].id, 'down']);
assert.equal(reorder.moved, true);
const afterFirst = await one('select * from public.timetable_items where id = $1', [dayItems[0].id]);
const afterSecond = await one('select * from public.timetable_items where id = $1', [dayItems[1].id]);
assert.equal(afterFirst.activity_name, dayItems[1].activity_name);
assert.equal(afterSecond.activity_name, dayItems[0].activity_name);
assert.equal(afterFirst.start_time, dayItems[0].start_time);
console.log('✓ timetable reorder swaps content without overlapping time slots');

// ---------------------------------------------------------------------------
// 6. Focus timer
// ---------------------------------------------------------------------------
const timerStart = await scalar('select public.timer_event($1, $2, $3, $4, $5)', [
  'start',
  'pomodoro',
  'focus',
  reasoning.id,
  1500,
]);
assert.equal(timerStart.state.status, 'running');
await expectError(
  'select public.timer_event($1, $2, $3, $4, $5)',
  ['start', 'stopwatch', 'focus', reasoning.id, 0],
  /timer_already_active/,
);
await db.query(
  "update public.timer_state set segment_started_at = now() - interval '10 minutes' where user_id = $1",
  [A],
);
const paused = await scalar("select public.timer_event('pause')");
assert.equal(paused.state.status, 'paused');
assert.ok(paused.state.accumulated_seconds >= 600);
await scalar("select public.timer_event('resume')");
const finishOp = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const finished = await scalar('select public.timer_event($1, null, null, null, null, $2)', ['finish', finishOp]);
assert.equal(finished.state.status, 'idle');
assert.equal(finished.finished_phase, 'focus');
assert.ok(finished.seconds >= 600);
assert.equal(finished.state.cycle_count, 1);
const actualBefore = completed.actual_minutes;
assert.equal(
  await scalar('select actual_minutes from public.tasks where id = $1', [reasoning.id]),
  actualBefore + 10,
);
const finishedAgain = await scalar('select public.timer_event($1, null, null, null, null, $2)', [
  'finish',
  finishOp,
]);
assert.equal(finishedAgain.already_applied, true);
assert.equal(await scalar('select count(*)::int from public.study_sessions where user_id = $1', [A]), 1);
const streak = await scalar('select public.get_study_streak()');
assert.equal(typeof streak.current, 'number');
assert.equal(typeof streak.longest, 'number');
assert.ok(streak.longest >= 1);
console.log('✓ timer is single-active, timestamp based, records a session once and adds real minutes');
console.log('✓ study streak function returns current and longest values');

// ---------------------------------------------------------------------------
// 7. Mocks
// ---------------------------------------------------------------------------
const mockId = await scalar("select public.save_mock_test($1::jsonb, $2::jsonb, null) ->> 'id'", [
  JSON.stringify({
    test_date: '2026-12-19',
    name: 'SBI PO Prelims Mock 01',
    exam_type: 'SBI PO',
    stage: 'prelims',
    platform: 'Guidely',
    total_score: 58.5,
    max_marks: 100,
    duration_minutes: 60,
    analysis_checklist: { reviewed_incorrect: true },
  }),
  JSON.stringify([
    {
      name: 'English Language',
      max_marks: 30,
      total_questions: 30,
      attempted_questions: 25,
      correct_answers: 21,
      incorrect_answers: 4,
      time_minutes: 18,
      marks_per_correct: 1,
      negative_marking: 0.25,
    },
    {
      name: 'Quantitative Aptitude',
      max_marks: 35,
      total_questions: 35,
      attempted_questions: 22,
      correct_answers: 15,
      incorrect_answers: 7,
      time_minutes: 24,
      marks_per_correct: 1,
      negative_marking: 0.25,
    },
    {
      name: 'Logical Reasoning',
      max_marks: 35,
      total_questions: 35,
      attempted_questions: 26,
      correct_answers: 23,
      incorrect_answers: 3,
      time_minutes: 18,
      marks_per_correct: 1,
      negative_marking: 0.25,
    },
  ]),
]);
const sections = (
  await db.query('select * from public.mock_sections where mock_test_id = $1 order by sort_order', [mockId])
).rows;
assert.equal(sections.length, 3);
assert.equal(Number(sections[0].score), 20);
assert.equal(sections[0].unattempted_questions, 5);
await expectError(
  'select public.save_mock_test($1::jsonb, $2::jsonb, null)',
  [
    JSON.stringify({
      name: 'Bad Mock',
      exam_type: 'SBI PO',
      stage: 'prelims',
      total_score: 1,
      max_marks: 100,
      duration_minutes: 60,
    }),
    JSON.stringify([
      { name: 'English', total_questions: 10, attempted_questions: 5, correct_answers: 2, incorrect_answers: 2 },
    ]),
  ],
  /correct_plus_incorrect_must_equal_attempted/,
);
await expectError(
  'select public.save_mock_test($1::jsonb, $2::jsonb, null)',
  [
    JSON.stringify({
      test_date: '2026-12-19',
      name: 'SBI PO Prelims Mock 01',
      exam_type: 'SBI PO',
      stage: 'prelims',
      total_score: 1,
      max_marks: 100,
      duration_minutes: 60,
    }),
    JSON.stringify([]),
  ],
  /duplicate_mock/,
);
console.log('✓ mock save, section validation, unattempted and calculated section scores');

// ---------------------------------------------------------------------------
// 8. Backup export / import and legacy import
// ---------------------------------------------------------------------------
const backup = await scalar('select public.export_backup()');
assert.equal(backup.app, 'BankPrep 2.0');
assert.equal(backup.data.mock_tests.length, 1);
assert.equal(backup.data.tasks.length, 32);
const taskCountBefore = await scalar('select count(*)::int from public.tasks where user_id = $1', [A]);
await db.query("select set_config('request.jwt.claim.sub', $1, false)", [A]);
await scalar("select public.import_backup($1::jsonb, 'merge')", [JSON.stringify(backup.data)]);
assert.equal(await scalar('select count(*)::int from public.tasks where user_id = $1', [A]), taskCountBefore);
// Ownership mismatch when another user tries to import A's backup.
await db.query('insert into auth.users (id, email) values ($1, $2)', [B, 'b@example.com']);
await asUser(B);
await scalar('select public.initialize_user()');
await expectError(
  "select public.import_backup($1::jsonb, 'merge')",
  [JSON.stringify(backup.data)],
  /backup_owner_mismatch/,
);
// Restore own backup with replace.
await asUser(A);
await scalar("select public.import_backup($1::jsonb, 'replace')", [JSON.stringify(backup.data)]);
assert.equal(await scalar('select count(*)::int from public.tasks where user_id = $1', [A]), taskCountBefore);
assert.equal(await scalar('select count(*)::int from public.mock_tests where user_id = $1', [A]), 1);
assert.equal(await scalar('select count(*)::int from public.study_sessions where user_id = $1', [A]), 1);

const legacy = await scalar('select public.import_legacy_records($1::jsonb)', [
  JSON.stringify([
    {
      scheduled_date: '2026-12-10',
      activity_name: 'Old Maths Practice',
      scheduled_start: '13:00',
      planned_minutes: 60,
      actual_minutes: 45,
      status: 'completed',
      subject_slug: 'maths',
      notes: 'Imported test',
    },
    {
      scheduled_date: '2026-12-10',
      activity_name: 'Old Maths Practice',
      scheduled_start: '13:00',
      planned_minutes: 60,
      actual_minutes: 45,
      status: 'completed',
    },
    { scheduled_date: 'not-a-date', activity_name: 'Bad' },
  ]),
]);
assert.equal(legacy.imported, 1);
assert.equal(legacy.duplicates, 1);
assert.equal(legacy.invalid, 1);
console.log('✓ backup merge/replace, owner validation, deduplication and legacy import');

// ---------------------------------------------------------------------------
// 9. Row Level Security isolation (switch to the authenticated role)
// ---------------------------------------------------------------------------
await asUser(B);
await db.exec('set role authenticated');
const visibleToB = await scalar('select count(*)::int from public.tasks');
assert.equal(visibleToB, 0, 'User B must not see User A tasks');
const visibleMocksToB = await scalar('select count(*)::int from public.mock_tests');
assert.equal(visibleMocksToB, 0);
const visibleOwnSubjectsToB = await scalar('select count(*)::int from public.subjects');
assert.equal(visibleOwnSubjectsToB, 6);
let blocked = false;
try {
  await db.query(
    "insert into public.tasks (user_id, daily_plan_id, activity_name, scheduled_date, scheduled_start, scheduled_end, planned_minutes) values ($1, $2, 'Hack', '2026-12-14', '12:30', '13:00', 30)",
    [A, p1],
  );
} catch {
  blocked = true;
}
assert.equal(blocked, true, 'User B must not insert a task for User A');
await db.exec('reset role');
await asUser(A);
assert.equal(await scalar('select count(*)::int from public.tasks where user_id = $1', [A]), taskCountBefore + 1);
console.log('✓ RLS isolates tasks, mocks and subjects between two authenticated users');

// Planning 3.0. Exercise actual permissions under the authenticated role.
await db.exec('grant usage on schema auth to authenticated; set role authenticated');
const customDate = await scalar("select ((now() at time zone 'Asia/Kolkata')::date + 365)::text");
const customPlan = await scalar('select ensure_daily_plan($1)', [customDate]);
const slots = (
  await db.query('select * from tasks where daily_plan_id = $1 order by scheduled_start', [customPlan])
).rows;
const versions = JSON.stringify(Object.fromEntries(slots.map((t) => [t.id, t.version])));
const save = 'select save_day_schedule($1::date,$2::jsonb,$3::jsonb)';
const custom = {
  ...slots[0],
  id: null,
  activity_name: 'Custom slot',
  scheduled_start: '10:00',
  scheduled_end: '10:23',
};
await expectError(
  save,
  [
    customDate,
    JSON.stringify([...slots, { ...custom, scheduled_start: '12:30', scheduled_end: '13:00' }]),
    versions,
  ],
  /timetable_overlap/,
);
slots[0].activity_name = 'Edited for a single day';
slots.pop();
const saved = await scalar(save, [customDate, JSON.stringify([...slots, custom]), versions]);
assert.equal(saved.count, slots.length + 1);
assert.equal(
  await scalar("select planned_minutes from tasks where daily_plan_id = $1 and activity_name = 'Custom slot'", [
    customPlan,
  ]),
  23,
);
await expectError(save, [customDate, JSON.stringify(slots), versions], /version_conflict/);
const testSlot = slots[0].id;
const update = (patch) => scalar('select apply_task_update($1,$2::jsonb)', [testSlot, JSON.stringify(patch)]);
await update({ status: 'completed' });
const caught = await update({ status: 'distracted', lost_minutes: 13 });
assert.equal(caught.completion_percentage, 0);
assert.equal(caught.lost_minutes, 13);
assert.equal(caught.missed_reason, 'distracted');
assert.equal(caught.actual_minutes, 0);
await expectError('select set_holiday_range($1::date - 1, $1::date)', [customDate], /plan_has_progress/);
assert.equal(await scalar('select set_holiday_range($1::date + 1, $1::date + 2)', [customDate]), 2);
assert.equal((await update({ status: 'not_started', actual_minutes: 12 })).lost_minutes, 0);
const active = await scalar("select timer_event('start','countdown','focus',$1,600)", [testSlot]);
await db.query(
  "update timer_state set segment_started_at = now() - interval '15 minutes', started_at = now() - interval '16 minutes' where user_id=$1",
  [A],
);
const stale = await scalar("select timer_event_checked('finish',$1,null,null)", [active.state.started_at]);
assert.equal(stale.already_applied, true);
assert.equal(stale.state.status, 'running');
const checked = await scalar(
  "select timer_event_checked('finish',started_at,null,null) from timer_state where user_id=$1",
  [A],
);
assert.equal(checked.seconds, 600);
assert.equal(await scalar('select actual_minutes from tasks where id=$1', [testSlot]), 12);
assert.equal(await scalar('select measured_seconds from tasks where id=$1', [testSlot]), 600);
console.log(
  '✓ schedule edits and conflicts, atomic holidays, distracted loss, stale timer guard, measured and manual totals',
);
await db.exec('reset role');
const records = fs.readFileSync(new URL('../supabase/migrations/0003_study_records.sql', import.meta.url), 'utf8');
await db.exec(records);
await db.exec(records);
await db.exec('set role authenticated');
const put = "select public.sync_study_record('vocabulary','entry',$1,$2,$3)";
const op = 'c66a4a80-193c-402e-adb6-922a32ba56d8';
const another = '21c5fe21-5d5a-48fa-9c67-40a43568e9a9';
const row = await scalar(put, [{ id: 'entry', title: 'value' }, 0, op]);
assert.equal(row.user_id, A);
assert.equal(row.version, 1);
assert.deepEqual(await scalar(put, [{ id: 'entry', title: 'value' }, 0, op]), row);
assert.deepEqual(await scalar(put, [{ id: 'entry', title: 'conflict' }, 0, another]), row);
await expectError('update public.study_records set payload=null', [], /permission denied/);
await asUser(B);
assert.equal(await scalar('select count(*)::int from public.study_records'), 0);
const otherRow = await scalar(put, [{ id: 'entry', title: 'separate' }, 0, op]);
assert.equal(otherRow.user_id, B);
await asUser(A);
assert.equal(await scalar('select count(*)::int from public.study_records'), 1);
const removed = await scalar(put, [null, 1, another]);
assert.equal(removed.payload, null);
assert.equal(removed.version, 2);
for (const stage of ['sectional', 'full_length']) {
  const result = await scalar("select public.save_mock_test($1::jsonb,'[]'::jsonb,null)", [
    {
      name: stage,
      stage,
      test_date: '2026-12-20',
      platform: 'Guidely',
      exam_type: 'Custom',
      total_score: 55,
      max_marks: 80,
      duration_minutes: 40,
    },
  ]);
  assert.ok(result.id);
}
console.log('✓ 0003 applied twice, duplicate and stale writes, ownership, tombstones, new mock stages');
await db.exec('reset role');
const weeks = fs.readFileSync(
  new URL('../supabase/migrations/20261217123646_study_weeks.sql', import.meta.url),
  'utf8',
);
await db.exec(weeks);
await db.exec(weeks);
await db.exec('set role authenticated');
await asUser(A);
const week = (action, source, name = '') => scalar('select manage_study_week($1,$2,$3)', [action, source, name]);
const weekCount = async (name) =>
  scalar(
    'select count(*)::int from timetable_items i join timetable_templates t on t.id=i.template_id where t.plan_name=$1',
    [name],
  );
const old = await weekCount('Bank exam');
assert.ok(old > 0);
await week('clone', 'Bank exam', 'University');
assert.equal(await weekCount('University'), old);
await week('new', 'University', 'Languages');
assert.equal(await weekCount('Languages'), 0);
await expectError("select manage_study_week('activate','Languages','')", [], /activity first/);
const dayIds = (
  await db.query("select id from timetable_templates where plan_name='Languages' order by day_of_week")
).rows.map((d) => d.id);
await db.query(
  "insert into timetable_items(user_id,template_id,activity_name,start_time,end_time,planned_minutes) values(auth.uid(),$1,'Spanish','12:00','13:00',60)",
  [dayIds[0]],
);
const copySql = 'select copy_study_day($1,$2::jsonb)';
assert.equal(await scalar(copySql, [dayIds[0], JSON.stringify(dayIds.slice(1, 3))]), 2);
await expectError(copySql, [dayIds[0], JSON.stringify([dayIds[3], dayIds[1]])], /empty days/);
assert.equal(await weekCount('Languages'), 3);
await week('activate', 'Languages');
const newDay = '2027-02-01';
const languagePlan = await scalar('select ensure_daily_plan($1::date)', [newDay]);
assert.equal(await scalar('select activity_name from tasks where daily_plan_id=$1', [languagePlan]), 'Spanish');
await week('activate', 'University');
assert.equal(await scalar('select ensure_daily_plan($1::date)', [newDay]), languagePlan);
assert.equal(await scalar('select activity_name from tasks where daily_plan_id=$1', [languagePlan]), 'Spanish');
await scalar('select initialize_user()');
assert.equal(
  await scalar("select count(*)::int from timetable_templates where is_active and plan_name='University'"),
  7,
);
assert.equal(await weekCount('Bank exam'), old);
await week('rename', 'Languages', 'French');
await week('archive', 'French');
await expectError("select manage_study_week('archive','University','')", [], /Cannot change/);
await asUser(B);
await expectError("select manage_study_week('activate','University','')", [], /incomplete/);
await asUser(A);
const weekBackup = await scalar('select export_backup()');
await scalar("select import_backup($1::jsonb,'replace')", [JSON.stringify(weekBackup.data)]);
assert.equal(
  await scalar("select count(*)::int from timetable_templates where archived and plan_name='French'"),
  7,
);
assert.equal(await weekCount('University'), old);
await week('restore', 'French');
await week('activate', 'Bank exam');
assert.equal(await weekCount('Bank exam'), old);
console.log('✓ Template creation, copying, switching, archive, ownership, history and restore');
// This fixture is an in-memory database. Check every public account table.
await db.exec('reset role');
const ownership = (await db.query(`
  select c.conrelid::regclass::text as name, a.attname as owner
    from pg_constraint c join pg_class t on c.conrelid=t.oid
    join pg_attribute a on a.attrelid=t.oid and a.attnum=c.conkey[1]
    where c.contype='f' and c.confdeltype='c' and t.relnamespace='public'::regnamespace
    and c.confrelid in ('auth.users'::regclass,'public.profiles'::regclass)`)).rows;
assert.equal(ownership.length, 16);
const counts = async id => Promise.all(ownership.map(({name,owner}) =>
  scalar(`select count(*)::int from ${name} where ${owner}=$1`, [id])));
const untouched = await counts(B);
assert.ok(untouched.some(Boolean));
assert.ok((await counts(A)).some(Boolean));
await db.query('delete from auth.users where id=$1', [A]);
assert.deepEqual(await counts(A), Array(16).fill(0));
assert.deepEqual(await counts(B), untouched);
console.log('✓ Deleting a fixture account clears all 16 tables for that user only');
await db.close();
console.log('\nAll database checks passed.');
