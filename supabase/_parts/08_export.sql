-- ----------------------------------------------------------------------------
-- 10. Backup export
-- ----------------------------------------------------------------------------
create or replace function public.export_backup()
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_data jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_data := jsonb_build_object(
    'user_settings', (select to_jsonb(x) from public.user_settings x where x.user_id = v_uid),
    'subjects', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.subjects x where x.user_id = v_uid), '[]'::jsonb),
    'topics', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.topics x where x.user_id = v_uid), '[]'::jsonb),
    'timetable_templates', coalesce((select jsonb_agg(to_jsonb(x) order by x.day_of_week, x.id) from public.timetable_templates x where x.user_id = v_uid), '[]'::jsonb),
    'timetable_items', coalesce((select jsonb_agg(to_jsonb(x) order by x.template_id, x.sort_order, x.id) from public.timetable_items x where x.user_id = v_uid), '[]'::jsonb),
    'day_overrides', coalesce((select jsonb_agg(to_jsonb(x) order by x.override_date, x.id) from public.day_overrides x where x.user_id = v_uid), '[]'::jsonb),
    'daily_plans', coalesce((select jsonb_agg(to_jsonb(x) order by x.plan_date, x.id) from public.daily_plans x where x.user_id = v_uid), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(x) order by x.scheduled_date, x.scheduled_start, x.id) from public.tasks x where x.user_id = v_uid), '[]'::jsonb),
    'task_status_history', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.task_status_history x where x.user_id = v_uid), '[]'::jsonb),
    'study_sessions', coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at, x.id) from public.study_sessions x where x.user_id = v_uid), '[]'::jsonb),
    'mock_tests', coalesce((select jsonb_agg(to_jsonb(x) order by x.test_date, x.id) from public.mock_tests x where x.user_id = v_uid), '[]'::jsonb),
    'mock_sections', coalesce((select jsonb_agg(to_jsonb(x) order by x.mock_test_id, x.sort_order, x.id) from public.mock_sections x where x.user_id = v_uid), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(to_jsonb(x) order by x.revision_date, x.id) from public.revisions x where x.user_id = v_uid), '[]'::jsonb)
  );

  return jsonb_build_object(
    'app', 'BankPrep 2.0',
    'version', 1,
    'exportedAt', now(),
    'data', v_data
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 11. Backup import (merge or replace, never silent overwrite)
-- ----------------------------------------------------------------------------
-- p_data is the "data" object from export_backup(). Rows are imported only for
-- the signed-in user. user_id values from another account are rejected.
create or replace function public.import_backup(
  p_data jsonb,
  p_mode text default 'merge'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_table text;
  v_bad boolean;
  v_total integer := 0;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_mode not in ('merge', 'replace') then
    raise exception 'invalid_import_mode' using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_backup_data' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  -- Validate shape and ownership before any write.
  foreach v_table in array array[
    'subjects', 'topics', 'timetable_templates', 'timetable_items', 'day_overrides',
    'daily_plans', 'tasks', 'task_status_history', 'study_sessions',
    'mock_tests', 'mock_sections', 'revisions'
  ] loop
    if p_data ? v_table and jsonb_typeof(p_data -> v_table) <> 'array' then
      raise exception 'invalid_backup_table' using errcode = '22023', hint = v_table;
    end if;
    execute 'select exists (
      select 1 from jsonb_array_elements(coalesce($1, ''[]''::jsonb)) e
      where e ? ''user_id'' and nullif(e ->> ''user_id'', '''') is not null
        and e ->> ''user_id'' <> $2
    )' into v_bad using p_data -> v_table, v_uid::text;
    if v_bad then
      raise exception 'backup_owner_mismatch'
        using errcode = '42501',
              hint = 'The backup contains records that belong to a different account.';
    end if;
  end loop;

  if p_data ? 'user_settings' and p_data -> 'user_settings' is not null then
    if jsonb_typeof(p_data -> 'user_settings') <> 'object' then
      raise exception 'invalid_backup_table' using errcode = '22023', hint = 'user_settings';
    end if;
    if nullif(p_data -> 'user_settings' ->> 'user_id', '') is not null
       and p_data -> 'user_settings' ->> 'user_id' <> v_uid::text then
      raise exception 'backup_owner_mismatch' using errcode = '42501';
    end if;
  end if;

  if p_mode = 'replace' then
    delete from public.revisions where user_id = v_uid;
    delete from public.mock_sections where user_id = v_uid;
    delete from public.mock_tests where user_id = v_uid;
    delete from public.study_sessions where user_id = v_uid;
    delete from public.task_status_history where user_id = v_uid;
    delete from public.tasks where user_id = v_uid;
    delete from public.daily_plans where user_id = v_uid;
    delete from public.day_overrides where user_id = v_uid;
    delete from public.timetable_items where user_id = v_uid;
    delete from public.timetable_templates where user_id = v_uid;
    delete from public.topics where user_id = v_uid;
    delete from public.subjects where user_id = v_uid;
    update public.timer_state
    set status = 'idle', task_id = null, phase = 'focus', started_at = null,
        segment_started_at = null, accumulated_seconds = 0, target_seconds = 0,
        updated_at = now()
    where user_id = v_uid;
  end if;

  insert into public.subjects
    (id, user_id, slug, name, short_name, icon, color, sort_order, is_active, created_at, updated_at)
  select r.id, v_uid, r.slug, r.name, r.short_name, r.icon, r.color,
         coalesce(r.sort_order, 0), coalesce(r.is_active, true),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.subjects, coalesce(p_data -> 'subjects', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.topics
    (id, user_id, subject_id, name, status, description, sort_order, created_at, updated_at)
  select r.id, v_uid, r.subject_id, r.name, coalesce(r.status, 'not_started'::public.topic_status),
         r.description, coalesce(r.sort_order, 0),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.topics, coalesce(p_data -> 'topics', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.timetable_templates
    (id, user_id, name, day_of_week, is_weekend, is_active, valid_from, created_at, updated_at)
  select r.id, v_uid, r.name, r.day_of_week, coalesce(r.is_weekend, false),
         coalesce(r.is_active, true), r.valid_from,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.timetable_templates, coalesce(p_data -> 'timetable_templates', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.timetable_items
    (id, user_id, template_id, subject_id, activity_name, start_time, end_time,
     planned_minutes, sort_order, is_break, topic_key, notes, created_at, updated_at)
  select r.id, v_uid, r.template_id, r.subject_id, r.activity_name, r.start_time, r.end_time,
         r.planned_minutes, coalesce(r.sort_order, 0), coalesce(r.is_break, false),
         r.topic_key, r.notes, coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.timetable_items, coalesce(p_data -> 'timetable_items', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.day_overrides
    (id, user_id, override_date, is_rest_day, template_id, note, created_at, updated_at)
  select r.id, v_uid, r.override_date, coalesce(r.is_rest_day, false), r.template_id, r.note,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.day_overrides, coalesce(p_data -> 'day_overrides', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.daily_plans
    (id, user_id, plan_date, template_id, is_rest_day, created_at, updated_at)
  select r.id, v_uid, r.plan_date, r.template_id, coalesce(r.is_rest_day, false),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.daily_plans, coalesce(p_data -> 'daily_plans', '[]'::jsonb)) r
  on conflict do nothing;

  -- original_task_id is restored after all tasks exist (self-reference order).
  insert into public.tasks
    (id, user_id, daily_plan_id, subject_id, topic_id, activity_name, scheduled_date,
     scheduled_start, scheduled_end, planned_minutes, actual_minutes, status,
     completion_percentage, missed_reason, notes, attempted_questions, correct_answers,
     incorrect_answers, original_task_id, topic_key, is_break, version, created_at, updated_at)
  select r.id, v_uid, r.daily_plan_id, r.subject_id, r.topic_id, r.activity_name, r.scheduled_date,
         r.scheduled_start, r.scheduled_end, r.planned_minutes, coalesce(r.actual_minutes, 0),
         coalesce(r.status, 'not_started'::public.task_status), coalesce(r.completion_percentage, 0),
         r.missed_reason, r.notes, coalesce(r.attempted_questions, 0), coalesce(r.correct_answers, 0),
         coalesce(r.incorrect_answers, 0), null::uuid, r.topic_key, coalesce(r.is_break, false),
         coalesce(r.version, 1), coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.tasks, coalesce(p_data -> 'tasks', '[]'::jsonb)) r
  on conflict do nothing;
  get diagnostics v_count = row_count;
  v_total := v_total + v_count;

  update public.tasks t
  set original_task_id = (e ->> 'original_task_id')::uuid
  from jsonb_array_elements(coalesce(p_data -> 'tasks', '[]'::jsonb)) e
  where t.user_id = v_uid
    and t.id = (e ->> 'id')::uuid
    and nullif(e ->> 'original_task_id', '') is not null
    and t.original_task_id is null
    and exists (
      select 1 from public.tasks parent
      where parent.id = (e ->> 'original_task_id')::uuid and parent.user_id = v_uid
    );

  insert into public.task_status_history
    (id, user_id, task_id, from_status, to_status, completion_percentage, missed_reason, note, operation_id, created_at)
  select r.id, v_uid, r.task_id, r.from_status, r.to_status, r.completion_percentage,
         r.missed_reason, r.note, r.operation_id, coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.task_status_history, coalesce(p_data -> 'task_status_history', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.study_sessions
    (id, user_id, task_id, mode, started_at, ended_at, duration_seconds, operation_id, note, created_at)
  select r.id, v_uid, r.task_id, r.mode, r.started_at, r.ended_at, r.duration_seconds,
         r.operation_id, r.note, coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.study_sessions, coalesce(p_data -> 'study_sessions', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.mock_tests
    (id, user_id, test_date, name, exam_type, stage, platform, total_score, max_marks,
     duration_minutes, percentile, rank, cutoff, analysis_checklist, mistake_notes, created_at, updated_at)
  select r.id, v_uid, r.test_date, r.name, r.exam_type, r.stage, coalesce(r.platform, 'Guidely'),
         r.total_score, r.max_marks, r.duration_minutes, r.percentile, r.rank, r.cutoff,
         coalesce(r.analysis_checklist, '{}'::jsonb), r.mistake_notes,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.mock_tests, coalesce(p_data -> 'mock_tests', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.mock_sections
    (id, user_id, mock_test_id, name, sort_order, max_marks, score, total_questions,
     attempted_questions, correct_answers, incorrect_answers, time_minutes,
     marks_per_correct, negative_marking, created_at, updated_at)
  select r.id, v_uid, r.mock_test_id, r.name, coalesce(r.sort_order, 0), r.max_marks, r.score,
         coalesce(r.total_questions, 0), coalesce(r.attempted_questions, 0),
         coalesce(r.correct_answers, 0), coalesce(r.incorrect_answers, 0), r.time_minutes,
         coalesce(r.marks_per_correct, 1), coalesce(r.negative_marking, 0.25),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.mock_sections, coalesce(p_data -> 'mock_sections', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.revisions
    (id, user_id, task_id, subject_id, topic_id, title, revision_date, status, notes, created_at, updated_at)
  select r.id, v_uid, r.task_id, r.subject_id, r.topic_id, r.title, r.revision_date,
         coalesce(r.status, 'pending'), r.notes, coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.revisions, coalesce(p_data -> 'revisions', '[]'::jsonb)) r
  on conflict do nothing;

  -- Fill any missing defaults without touching imported rows.
  perform public._seed_user_defaults(v_uid);

  return jsonb_build_object('ok', true, 'mode', p_mode, 'tasks_inserted', v_total);
end;
$$;
