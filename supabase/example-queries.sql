-- ============================================================================
-- BankPrep 2.0 · example-queries.sql
-- ============================================================================
-- Read-only examples and safe verification queries.
--
-- IMPORTANT
--   * The Supabase SQL Editor runs as the project owner and bypasses row-level
--     security (RLS). Queries there can see every account. Always filter by the
--     user id you are inspecting.
--   * In the app, requests run as the signed-in user with the publishable key.
--     RLS policies restrict every table to auth.uid(), so you never add
--     "where user_id = ..." in the browser.
--   * Replace the placeholder email in the `me` CTE below with your own account
--     email before running the SQL Editor examples.
-- ============================================================================


-- 1. Today's plan (Asia/Kolkata date) for one account -------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  t.scheduled_start,
  t.scheduled_end,
  t.activity_name,
  s.short_name as subject,
  t.status,
  t.completion_percentage,
  t.planned_minutes,
  t.actual_minutes,
  t.missed_reason
from public.tasks t
join me on me.user_id = t.user_id
left join public.subjects s on s.id = t.subject_id
where t.scheduled_date = (now() at time zone 'Asia/Kolkata')::date
order by t.scheduled_start;


-- 2. Unfinished activities from the last 14 days ------------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  t.scheduled_date,
  t.scheduled_start,
  t.activity_name,
  t.status,
  t.completion_percentage,
  t.planned_minutes,
  t.actual_minutes
from public.tasks t
join me on me.user_id = t.user_id
where t.is_break = false
  and t.status in ('in_progress', 'partial', 'pending', 'slept', 'not_done')
  and t.scheduled_date >= ((now() at time zone 'Asia/Kolkata')::date - 13)
  and t.scheduled_date <= (now() at time zone 'Asia/Kolkata')::date
order by t.scheduled_date desc, t.scheduled_start;


-- 3. Actual study minutes by subject for the current month --------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  coalesce(s.name, 'Unassigned / break') as subject,
  count(*) as sessions,
  sum(t.planned_minutes) as planned_minutes,
  sum(t.actual_minutes) as actual_minutes
from public.tasks t
join me on me.user_id = t.user_id
left join public.subjects s on s.id = t.subject_id
where t.scheduled_date >= date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date
  and t.scheduled_date <= (now() at time zone 'Asia/Kolkata')::date
group by s.name
order by actual_minutes desc;


-- 4. Completion and missed-session summary for the current week ---------------
-- Week starts on Monday. Breaks are excluded. Scheduled time is never counted
-- as actual study time: completion comes from completion_percentage only, and
-- actual_minutes is reported separately.
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
),
bounds as (
  select
    date_trunc('week', (now() at time zone 'Asia/Kolkata')::date)::date as week_start,
    (now() at time zone 'Asia/Kolkata')::date as today
)
select
  count(*) filter (where not t.is_break) as academic_sessions,
  round(avg(t.completion_percentage) filter (where not t.is_break), 1) as avg_completion_pct,
  count(*) filter (where not t.is_break and t.status = 'completed') as completed,
  count(*) filter (where not t.is_break and t.status = 'partial') as partial,
  count(*) filter (where not t.is_break and t.status = 'pending') as pending,
  count(*) filter (where not t.is_break and t.status in ('slept', 'not_done', 'skipped')) as missed,
  sum(t.actual_minutes) filter (where not t.is_break) as actual_study_minutes,
  sum(t.planned_minutes) filter (where not t.is_break) as planned_minutes
from public.tasks t
join me on me.user_id = t.user_id
cross join bounds b
where t.scheduled_date between b.week_start and b.today;


-- 5. Missed reasons in the last 30 days ---------------------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  coalesce(t.missed_reason::text, '(no reason recorded)') as reason,
  count(*) as sessions
from public.tasks t
join me on me.user_id = t.user_id
where t.is_break = false
  and t.status in ('pending', 'slept', 'not_done', 'skipped')
  and t.scheduled_date >= ((now() at time zone 'Asia/Kolkata')::date - 29)
group by t.missed_reason
order by sessions desc;


-- 6. Mock test history with overall accuracy ----------------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  m.test_date,
  m.name,
  m.exam_type,
  m.stage,
  m.platform,
  m.total_score,
  m.max_marks,
  round((m.total_score / nullif(m.max_marks, 0)) * 100, 1) as normalized_pct,
  coalesce(sum(sec.attempted_questions), 0) as attempted,
  coalesce(sum(sec.correct_answers), 0) as correct,
  coalesce(sum(sec.incorrect_answers), 0) as incorrect,
  round(
    100.0 * sum(sec.correct_answers)
      / nullif(sum(sec.correct_answers) + sum(sec.incorrect_answers), 0),
    1
  ) as accuracy_pct
from public.mock_tests m
join me on me.user_id = m.user_id
left join public.mock_sections sec on sec.mock_test_id = m.id
group by m.id
order by m.test_date desc, m.created_at desc;


-- 7. Section performance across all recorded mocks ----------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  sec.name as section,
  sum(sec.attempted_questions) as attempted,
  sum(sec.correct_answers) as correct,
  sum(sec.incorrect_answers) as incorrect,
  round(
    100.0 * sum(sec.correct_answers)
      / nullif(sum(sec.correct_answers) + sum(sec.incorrect_answers), 0),
    1
  ) as accuracy_pct,
  sum(sec.time_minutes) as time_minutes
from public.mock_sections sec
join public.mock_tests m on m.id = sec.mock_test_id
join me on me.user_id = m.user_id
where sec.correct_answers + sec.incorrect_answers > 0
group by sec.name
order by accuracy_pct desc;


-- 8. Pending revisions for one account ----------------------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  r.revision_date,
  r.title,
  r.status,
  s.short_name as subject,
  tp.name as topic
from public.revisions r
join me on me.user_id = r.user_id
left join public.subjects s on s.id = r.subject_id
left join public.topics tp on tp.id = r.topic_id
where r.status = 'pending'
order by r.revision_date;


-- 9. Timetable layout for one account -----------------------------------------
with me as (
  select id as user_id from auth.users where email = 'you@example.com'
)
select
  tt.name as template,
  tt.day_of_week,
  ti.start_time,
  ti.end_time,
  ti.activity_name,
  s.short_name as subject,
  ti.is_break,
  ti.topic_key
from public.timetable_templates tt
join me on me.user_id = tt.user_id
join public.timetable_items ti on ti.template_id = tt.id
left join public.subjects s on s.id = ti.subject_id
order by tt.day_of_week, ti.start_time;


-- 10. Status history for one task (replace both UUIDs) ------------------------
-- select h.created_at, h.from_status, h.to_status, h.completion_percentage,
--        h.missed_reason, h.note, h.operation_id
-- from public.task_status_history h
-- where h.task_id = '00000000-0000-0000-0000-000000000000'
-- order by h.created_at desc;


-- 11. Storage overview: confirm all data belongs to the expected account ------
-- select 'tasks' as table_name, user_id, count(*) from public.tasks group by user_id
-- union all
-- select 'mock_tests', user_id, count(*) from public.mock_tests group by user_id
-- union all
-- select 'revisions', user_id, count(*) from public.revisions group by user_id
-- order by user_id, table_name;


-- 12. Row-level security check (run as the authenticated role in a client) ----
-- Do not use the service_role key in a browser. To verify policies from SQL,
-- impersonate a user inside a rolled-back transaction:
--
-- begin;
--   select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
--   set local role authenticated;
--   select count(*) from public.tasks;      -- should be only that user's rows
-- rollback;
--
-- On hosted Supabase, auth.uid() also reads the request.jwt.claims setting.
-- The app's own RLS test in scripts/test-schema.mjs covers two separate users.


-- 13. Client-side RPC examples (browser console or app data layer) -------------
-- These functions use auth.uid() automatically, so never pass a user id:
--
--   await supabase.rpc('initialize_user');
--   await supabase.rpc('ensure_daily_plan', { p_date: '2026-12-15' });
--   await supabase.rpc('get_study_streak');
--   await supabase.rpc('export_backup');
--
-- Status update (optimistic concurrency + idempotency):
--   await supabase.rpc('apply_task_update', {
--     p_task_id: '<task uuid>',
--     p_patch: { status: 'partial', completion_percentage: 60 },
--     p_expected_version: 1,
--     p_operation_id: crypto.randomUUID()
--   });
--
-- Calling these from the SQL Editor fails with not_authenticated unless a JWT
-- subject is set, because there is no signed-in browser session there.


-- 14. Check that Realtime is enabled for the tables the app listens to --------
-- select pubname, tablename
-- from pg_publication_tables
-- where pubname = 'supabase_realtime'
--   and tablename in ('tasks', 'timer_state', 'mock_tests')
-- order by tablename;
