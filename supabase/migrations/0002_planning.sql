-- BankPrep 3.0 · additive planning and timekeeping upgrade.
-- Apply once, after 0001_initial_schema.sql. No template or task is deleted
-- by this migration. The changed defaults only seed NEW template rows.
alter type public.task_status add value if not exists 'distracted';
alter type public.task_status add value if not exists 'rescheduled';
alter table public.tasks
  add column if not exists lost_minutes integer not null default 0 check (lost_minutes between 0 and 1440),
  add column if not exists measured_seconds integer not null default 0 check (measured_seconds >= 0);

-- Classify existing duration totals without overwriting manual edits.
update public.tasks t set measured_seconds = s.seconds
from (
  select user_id, task_id, sum(duration_seconds)::integer seconds
  from public.study_sessions where task_id is not null group by user_id, task_id
) s where t.id = s.task_id and t.user_id = s.user_id and t.measured_seconds = 0;

-- ----------------------------------------------------------------------------
-- 5. Default data and first-run initialization
-- ----------------------------------------------------------------------------
-- Internal function. It is NOT executable by API roles. It never overwrites
-- existing rows: every insert is ON CONFLICT DO NOTHING or runs only when a
-- template has no items yet.
create or replace function public._seed_user_defaults(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day integer;
  v_template_id uuid;
  v_mock integer;
  v_analysis integer;
begin
  if p_user_id is null then
    raise exception 'user_id_required' using errcode = '22004';
  end if;

  select coalesce(default_mock_duration_minutes, 60), coalesce(default_analysis_minutes, 90)
    into v_mock, v_analysis
  from public.user_settings where user_id = p_user_id;
  if v_mock is null then
    v_mock := 60;
    v_analysis := 90;
  end if;

  -- Subjects
  insert into public.subjects (user_id, slug, name, short_name, color, sort_order) values
    (p_user_id, 'maths', 'Quantitative Aptitude', 'Maths', '#8B7CF6', 1),
    (p_user_id, 'calculation', 'Calculation', 'Calc', '#38BDF8', 2),
    (p_user_id, 'data_interpretation', 'Data Interpretation', 'DI', '#2DD4BF', 3),
    (p_user_id, 'reasoning', 'Reasoning', 'Reasoning', '#FBBF24', 4),
    (p_user_id, 'english', 'English', 'English', '#FB7185', 5),
    (p_user_id, 'general_awareness', 'General Awareness', 'GA', '#A78BFA', 6)
  on conflict (user_id, slug) do nothing;

  -- Topics. Reasoning is marked completed and English as learning to match the
  -- stated starting point. Maths, Calculation, DI and GA start fresh.
  insert into public.topics (user_id, subject_id, name, status, sort_order)
  select p_user_id, s.id, d.name, d.status::public.topic_status, d.ord
  from (values
    ('maths', 'Number System', 'not_started', 1),
    ('maths', 'Percentage', 'not_started', 2),
    ('maths', 'Ratio and Proportion', 'not_started', 3),
    ('maths', 'Average', 'not_started', 4),
    ('maths', 'Profit and Loss', 'not_started', 5),
    ('maths', 'Discount', 'not_started', 6),
    ('maths', 'Simple Interest', 'not_started', 7),
    ('maths', 'Compound Interest', 'not_started', 8),
    ('maths', 'Time and Work', 'not_started', 9),
    ('maths', 'Pipes and Cisterns', 'not_started', 10),
    ('maths', 'Time, Speed and Distance', 'not_started', 11),
    ('maths', 'Trains', 'not_started', 12),
    ('maths', 'Boats and Streams', 'not_started', 13),
    ('maths', 'Partnership', 'not_started', 14),
    ('maths', 'Ages', 'not_started', 15),
    ('maths', 'Mixture and Alligation', 'not_started', 16),
    ('maths', 'Mensuration', 'not_started', 17),
    ('maths', 'Probability', 'not_started', 18),
    ('maths', 'Permutation and Combination', 'not_started', 19),
    ('maths', 'Quadratic Equations', 'not_started', 20),
    ('maths', 'Number Series', 'not_started', 21),
    ('maths', 'Quantity Comparison', 'not_started', 22),
    ('reasoning', 'Puzzles', 'completed', 1),
    ('reasoning', 'Seating Arrangement', 'completed', 2),
    ('reasoning', 'Syllogism', 'completed', 3),
    ('reasoning', 'Inequality', 'completed', 4),
    ('reasoning', 'Blood Relations', 'completed', 5),
    ('reasoning', 'Direction and Distance', 'completed', 6),
    ('reasoning', 'Coding-Decoding', 'completed', 7),
    ('reasoning', 'Order and Ranking', 'completed', 8),
    ('reasoning', 'Alphanumeric Series', 'completed', 9),
    ('reasoning', 'Input-Output', 'completed', 10),
    ('reasoning', 'Data Sufficiency', 'completed', 11),
    ('reasoning', 'Logical Reasoning', 'completed', 12),
    ('english', 'Grammar', 'learning', 1),
    ('english', 'Vocabulary', 'learning', 2),
    ('english', 'Reading', 'learning', 3),
    ('english', 'Reading Comprehension Concepts', 'learning', 4),
    ('english', 'Error Detection Concepts', 'learning', 5),
    ('english', 'Sentence Improvement', 'learning', 6),
    ('english', 'Editorial Reading', 'learning', 7),
    ('english', 'Revision', 'learning', 8),
    ('data_interpretation', 'Table DI', 'not_started', 1),
    ('data_interpretation', 'Bar Graph DI', 'not_started', 2),
    ('data_interpretation', 'Line Graph DI', 'not_started', 3),
    ('data_interpretation', 'Pie Chart DI', 'not_started', 4),
    ('data_interpretation', 'Caselet DI', 'not_started', 5),
    ('data_interpretation', 'Mixed DI', 'not_started', 6),
    ('data_interpretation', 'Missing DI', 'not_started', 7),
    ('data_interpretation', 'Arithmetic DI', 'not_started', 8),
    ('calculation', 'Multiplication Tables 1-20', 'not_started', 1),
    ('calculation', 'Squares 1-40', 'not_started', 2),
    ('calculation', 'Cubes 1-30', 'not_started', 3),
    ('calculation', 'Square Roots', 'not_started', 4),
    ('calculation', 'Cube Roots', 'not_started', 5),
    ('calculation', 'Fraction to Percentage', 'not_started', 6),
    ('calculation', 'Percentage to Fraction', 'not_started', 7),
    ('calculation', 'Mental Multiplication', 'not_started', 8),
    ('calculation', 'Mental Division', 'not_started', 9),
    ('calculation', 'Addition and Subtraction', 'not_started', 10),
    ('calculation', 'Important Formulas', 'not_started', 11),
    ('calculation', 'Speed Mathematics', 'not_started', 12),
    ('general_awareness', 'Daily Current Affairs', 'not_started', 1),
    ('general_awareness', 'Banking Awareness', 'not_started', 2),
    ('general_awareness', 'Financial Awareness', 'not_started', 3),
    ('general_awareness', 'Economic Awareness', 'not_started', 4),
    ('general_awareness', 'RBI and Banking Updates', 'not_started', 5),
    ('general_awareness', 'Government Schemes', 'not_started', 6),
    ('general_awareness', 'Static GK', 'not_started', 7)
  ) as d(slug, name, status, ord)
  join public.subjects s on s.user_id = p_user_id and s.slug = d.slug
  on conflict (subject_id, name) do nothing;

  -- One editable template for each day of the week (0 = Sunday, 6 = Saturday).
  for v_day in 0..6 loop
    insert into public.timetable_templates (user_id, name, day_of_week, is_weekend, is_active)
    values (
      p_user_id,
      case v_day
        when 0 then 'Sunday' when 1 then 'Monday' when 2 then 'Tuesday'
        when 3 then 'Wednesday' when 4 then 'Thursday' when 5 then 'Friday'
        else 'Saturday'
      end,
      v_day,
      v_day in (0, 6),
      true
    )
    on conflict (user_id, day_of_week) do nothing
    returning id into v_template_id;

    -- Only seed a template created by this call. An existing empty template
    -- may be intentional and must remain empty on the next sign-in.
    if not found then continue; end if;

    if not exists (
      select 1 from public.timetable_items where template_id = v_template_id
    ) then
      if v_day between 1 and 5 then
        insert into public.timetable_items
          (user_id, template_id, subject_id, activity_name, start_time, end_time, planned_minutes, sort_order, is_break, topic_key)
        values
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Calculation practice · tables, squares, cubes, fractions and percentages', time '12:30', time '12:50', 20, 1, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Simplification and approximation · 20–25 questions', time '12:50', time '13:15', 25, 2, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Maths concept learning', time '13:15', time '14:00', 45, 3, false, 'maths_focus'),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Maths question practice', time '14:00', time '14:30', 30, 4, false, 'maths_focus'),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Arithmetic practice', time '14:30', time '15:15', 45, 5, false, null),
          (p_user_id, v_template_id, null, 'Walking break', time '15:15', time '15:45', 30, 6, true, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'reasoning'), 'Reasoning practice', time '15:45', time '16:45', 60, 7, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'data_interpretation'), 'Data Interpretation', time '16:45', time '17:45', 60, 8, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'english'), 'English revision and vocabulary', time '17:45', time '18:15', 30, 9, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'general_awareness'), 'General Awareness and current affairs', time '18:15', time '19:30', 75, 10, false, null),
          (p_user_id, v_template_id, null, 'Revision, mistakes and pending work', time '19:30', time '20:00', 30, 11, false, null);
      else
        -- Weekend: no weekday-only Maths, DI, English or GA sessions.
        insert into public.timetable_items
          (user_id, template_id, subject_id, activity_name, start_time, end_time, planned_minutes, sort_order, is_break, topic_key)
        values
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Basic calculation warm-up', time '12:30', time '12:40', 10, 1, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Tables, squares and cubes revision', time '12:40', time '12:50', 10, 2, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Simplification practice', time '12:50', time '13:15', 25, 3, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'reasoning'), 'Reasoning practice', time '13:15', time '14:15', 60, 4, false, null),
          (p_user_id, v_template_id, null, 'Full-length Guidely mock test · English, Quant and Reasoning', time '14:15', (time '14:15' + make_interval(mins => v_mock))::time, v_mock, 5, false, null),
          (p_user_id, v_template_id, null, 'Walking break (optional)', (time '14:15' + make_interval(mins => v_mock))::time, (time '14:45' + make_interval(mins => v_mock))::time, 30, 6, true, null),
          (p_user_id, v_template_id, null, 'Detailed mock test analysis', (time '14:45' + make_interval(mins => v_mock))::time, (time '14:45' + make_interval(mins => v_mock + v_analysis))::time, v_analysis, 7, false, null),
          (p_user_id, v_template_id, null, 'Incorrect question revision', (time '14:45' + make_interval(mins => v_mock + v_analysis))::time, (time '15:30' + make_interval(mins => v_mock + v_analysis))::time, 45, 8, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Weak-topic improvement', (time '15:30' + make_interval(mins => v_mock + v_analysis))::time, (time '16:15' + make_interval(mins => v_mock + v_analysis))::time, 45, 9, false, null);
      end if;
    end if;
  end loop;
end;
$$;



-- ----------------------------------------------------------------------------
-- 7. Task status updates and pending-task rescheduling
-- ----------------------------------------------------------------------------
-- Applies a partial update with optimistic concurrency and idempotency.
-- p_patch may contain: status, completion_percentage, missed_reason, notes,
-- actual_minutes, attempted_questions, correct_answers, incorrect_answers,
-- topic_id. Returns the updated task as JSON.
create or replace function public.apply_task_update(
  p_task_id uuid,
  p_patch jsonb,
  p_expected_version integer default null,
  p_operation_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_task public.tasks%rowtype;
  v_status public.task_status;
  v_from_status public.task_status;
  v_completion integer;
  v_reason text;
  v_notes text;
  v_actual integer;
  v_attempted integer;
  v_correct integer;
  v_incorrect integer;
  v_topic_id uuid;
  v_patch jsonb := coalesce(p_patch, '{}'::jsonb);
  v_reason_values text[] := array[
    'slept', 'tired', 'distracted', 'personal_work',
    'coaching', 'health', 'insufficient_time', 'other'
  ];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_operation_id is not null then
    select t.* into v_task
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      return to_jsonb(v_task);
    end if;
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;

  -- Check again after the row lock: a retry may have completed while waiting.
  if p_operation_id is not null then
    select t.* into v_task
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      return to_jsonb(v_task);
    end if;
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and user_id = v_uid;
  if p_expected_version is not null and v_task.version <> p_expected_version then
    raise exception 'version_conflict' using errcode = '40001';
  end if;

  v_from_status := v_task.status;
  v_status := coalesce(nullif(v_patch ->> 'status', '')::public.task_status, v_task.status);

  if (v_status = 'rescheduled') <> (v_task.status = 'rescheduled') then
    raise exception 'Use the linked continuation to update rescheduled work.';
  end if;
  -- Completion rules: completed is always 100%. Partial needs 1-99%. Other
  -- statuses keep previously recorded partial credit. not_started resets to 0.
  if v_status = 'completed' then
    v_completion := 100;
  elsif v_patch ? 'completion_percentage' and nullif(v_patch ->> 'completion_percentage', '') is not null then
    v_completion := (v_patch ->> 'completion_percentage')::integer;
    if v_completion < 0 or v_completion > 100 then
      raise exception 'invalid_completion_percentage' using errcode = '22003';
    end if;
    if v_completion = 100 then
      raise exception 'completion_requires_completed_status' using errcode = '23514';
    end if;
  elsif v_status = 'not_started' or v_task.status = 'completed' then
    v_completion := 0;
  else
    v_completion := v_task.completion_percentage;
  end if;

  if v_status = 'partial' and v_completion < 1 then
    raise exception 'partial_requires_percentage' using errcode = '23514';
  end if;

  v_actual := coalesce(nullif(v_patch ->> 'actual_minutes', '')::integer, v_task.actual_minutes);
  if v_actual < 0 or v_actual > 1440 then
    raise exception 'invalid_actual_minutes' using errcode = '22003';
  end if;

  v_attempted := coalesce(nullif(v_patch ->> 'attempted_questions', '')::integer, v_task.attempted_questions);
  v_correct := coalesce(nullif(v_patch ->> 'correct_answers', '')::integer, v_task.correct_answers);
  v_incorrect := coalesce(nullif(v_patch ->> 'incorrect_answers', '')::integer, v_task.incorrect_answers);
  if v_attempted < 0 or v_correct < 0 or v_incorrect < 0 then
    raise exception 'invalid_question_counts' using errcode = '22003';
  end if;

  v_notes := case when v_patch ? 'notes' then nullif(btrim(coalesce(v_patch ->> 'notes', '')), '') else v_task.notes end;

  -- Missed reason. Slept / Overslept always records the reason as slept.
  if v_status = 'slept' then
    v_reason := 'slept';
  elsif v_status = 'distracted' then
    v_reason := 'distracted';
  elsif v_status in ('pending', 'not_done', 'skipped', 'rescheduled') then
    if v_patch ? 'missed_reason' then
      v_reason := nullif(btrim(coalesce(v_patch ->> 'missed_reason', '')), '');
    else
      v_reason := v_task.missed_reason;
    end if;
  else
    v_reason := null;
  end if;
  if v_reason is not null and not (v_reason = any(v_reason_values)) then
    raise exception 'invalid_missed_reason' using errcode = '22023';
  end if;

  if v_patch ? 'topic_id' then
    v_topic_id := nullif(v_patch ->> 'topic_id', '')::uuid;
    if v_topic_id is not null and not exists (
      select 1 from public.topics tp
      where tp.id = v_topic_id and tp.user_id = v_uid
        and (v_task.subject_id is null or tp.subject_id = v_task.subject_id)
    ) then
      raise exception 'topic_not_found' using errcode = 'P0002';
    end if;
  else
    v_topic_id := v_task.topic_id;
  end if;

  update public.tasks
  set status = v_status,
      completion_percentage = v_completion,
      missed_reason = v_reason,
      notes = v_notes,
      actual_minutes = v_actual,
      lost_minutes = case
        when v_reason in ('slept','distracted') then coalesce((v_patch ->> 'lost_minutes')::integer,
          case when v_reason = v_task.missed_reason then v_task.lost_minutes else 0 end)
        else 0 end,
      attempted_questions = v_attempted,
      correct_answers = v_correct,
      incorrect_answers = v_incorrect,
      topic_id = v_topic_id,
      version = version + 1,
      updated_at = now()
  where id = v_task.id and user_id = v_uid
  returning * into v_task;

  -- Maths concept learning and question practice share one topic per day.
  if v_patch ? 'topic_id' and v_task.topic_key is not null then
    update public.tasks
    set topic_id = v_task.topic_id, updated_at = now(), version = version + 1
    where user_id = v_uid
      and daily_plan_id = v_task.daily_plan_id
      and topic_key = v_task.topic_key
      and id <> v_task.id;
  end if;

  insert into public.task_status_history (
    user_id, task_id, from_status, to_status, completion_percentage,
    missed_reason, note, operation_id
  )
  values (
    v_uid, v_task.id, v_from_status, v_status, v_completion,
    v_reason, v_notes, p_operation_id
  )
  on conflict (user_id, operation_id) where operation_id is not null do nothing;

  return to_jsonb(v_task);
end;
$$;

-- Moves a pending/not-done task to a later date as a linked continuation.
-- The original task stays in history with any partial credit it already had.
-- The continuation starts at 0%, so completed work is never counted twice.
create or replace function public.reschedule_task(
  p_task_id uuid,
  p_target_date date,
  p_operation_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_orig public.tasks%rowtype;
  v_updated public.tasks%rowtype;
  v_cont public.tasks%rowtype;
  v_root uuid;
  v_plan_id uuid;
  v_plan public.daily_plans%rowtype;
  v_start time;
  v_mins integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target_date is null then
    raise exception 'target_date_required' using errcode = '22004';
  end if;

  if p_operation_id is not null then
    select t.* into v_orig
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      v_root := coalesce(v_orig.original_task_id, v_orig.id);
      select * into v_cont from public.tasks
      where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
      select * into v_updated from public.tasks where id = v_orig.id and user_id = v_uid;
      return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
    end if;
  end if;

  select * into v_orig
  from public.tasks
  where id = p_task_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if v_orig.status = 'completed' then
    raise exception 'task_already_completed' using errcode = 'P0001';
  end if;
  if p_target_date <= v_orig.scheduled_date then
    raise exception 'target_date_must_be_later' using errcode = '22023';
  end if;

  v_root := coalesce(v_orig.original_task_id, v_orig.id);

  -- Re-check idempotency after the row lock.
  if p_operation_id is not null then
    select t.* into v_updated
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      select * into v_cont from public.tasks
      where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
      return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
    end if;
  end if;

  v_plan_id := public.ensure_daily_plan(p_target_date);
  select * into v_plan from public.daily_plans where id = v_plan_id and user_id = v_uid for update;
  if v_plan.is_rest_day then
    raise exception 'target_is_rest_day' using errcode = 'P0001';
  end if;

  select * into v_cont from public.tasks
  where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
  if v_cont.id is not null and v_orig.status = 'rescheduled' then
    return jsonb_build_object('original', to_jsonb(v_orig), 'continuation', to_jsonb(v_cont));
  end if;
  if v_orig.status = 'rescheduled' or exists (
    select 1 from public.tasks where user_id = v_uid and original_task_id = v_root
    and scheduled_date > v_orig.scheduled_date and scheduled_date <> p_target_date
  ) then
    raise exception 'Already moved. Reschedule the linked activity instead.';
  end if;
  if exists (select 1 from public.timer_state where user_id = v_uid and task_id = v_orig.id and status <> 'idle') then
    raise exception 'Finish the linked timer before moving this activity.';
  end if;
  if v_cont.id is null then
    -- Choose a free slot. Prefer the original time, then a gap after
    -- a scheduled activity, then the start of the library day.
    v_mins := greatest(1, ceil(v_orig.planned_minutes * (100 - v_orig.completion_percentage) / 100.0)::int);
    select slot into v_start from (
      select v_orig.scheduled_start as slot union select '12:30'::time
      union select scheduled_end from public.tasks where daily_plan_id = v_plan_id and user_id = v_uid
    ) candidates
    where slot + make_interval(mins => v_mins) > slot
      and not exists (
        select 1 from public.tasks where daily_plan_id = v_plan_id and user_id = v_uid
        and scheduled_start < slot + make_interval(mins => v_mins) and scheduled_end > slot
      )
    order by slot = v_orig.scheduled_start desc, slot limit 1;
    if v_start is null then raise exception 'No free block on that date. Choose another date.'; end if;
    begin
      insert into public.tasks (
        user_id, daily_plan_id, subject_id, topic_id, activity_name, scheduled_date,
        scheduled_start, scheduled_end, planned_minutes, status, completion_percentage,
        is_break, topic_key, original_task_id
      )
      values (
        v_uid, v_plan_id, v_orig.subject_id, v_orig.topic_id, v_orig.activity_name, p_target_date,
        v_start, v_start + make_interval(mins => v_mins), v_mins, 'not_started', 0,
        v_orig.is_break, null, v_root
      )
      returning * into v_cont;
    exception when unique_violation then
      select * into v_cont from public.tasks
      where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
    end;
  end if;

  -- Keep partial credit and any missed reason on the original row. Never mark it
  -- completed. The continuation starts fresh at 0%.
  update public.tasks
  set status = 'rescheduled', version = version + 1, updated_at = now()
  where id = v_orig.id and user_id = v_uid
  returning * into v_updated;

  insert into public.task_status_history (
    user_id, task_id, from_status, to_status, completion_percentage,
    missed_reason, note, operation_id
  )
  values (
    v_uid, v_updated.id, v_orig.status, 'rescheduled', v_updated.completion_percentage,
    v_updated.missed_reason, 'Moved to ' || p_target_date::text, p_operation_id
  )
  on conflict (user_id, operation_id) where operation_id is not null do nothing;

  return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. Focus timer (one active timer per user, timestamp based)
-- ----------------------------------------------------------------------------
-- p_action: start | pause | resume | finish | reset
-- Only meaningful events are written. No per-second database writes are needed:
-- elapsed time is derived from started_at, segment_started_at and accumulated.
create or replace function public.timer_event(
  p_action text,
  p_mode text default null,
  p_phase text default null,
  p_task_id uuid default null,
  p_target_seconds integer default null,
  p_operation_id uuid default null,
  p_at timestamptz default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_state public.timer_state%rowtype;
  v_session public.study_sessions%rowtype;
  v_mode public.timer_mode;
  v_phase text;
  v_prev_phase text;
  v_task_id uuid;
  v_target integer;
  v_added integer := 0;
  v_total integer := 0;
  v_end timestamptz;
  v_session_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  -- Retrying a finish after a lost response must not record a second session.
  if p_operation_id is not null then
    select * into v_session
    from public.study_sessions
    where user_id = v_uid and operation_id = p_operation_id;
    if found then
      select * into v_state from public.timer_state where user_id = v_uid;
      return jsonb_build_object(
        'state', coalesce(to_jsonb(v_state), 'null'::jsonb),
        'already_applied', true,
        'session_id', v_session.id,
        'seconds', v_session.duration_seconds
      );
    end if;
  end if;

  insert into public.timer_state (user_id) values (v_uid)
  on conflict (user_id) do nothing;

  select * into v_state from public.timer_state where user_id = v_uid for update;
  v_prev_phase := v_state.phase;

  if p_action = 'start' then
    if v_state.status <> 'idle' then
      raise exception 'timer_already_active' using errcode = 'P0001';
    end if;
    v_mode := coalesce(nullif(p_mode, '')::public.timer_mode, 'stopwatch');
    v_phase := coalesce(nullif(p_phase, ''), 'focus');
    if v_phase not in ('focus', 'short_break', 'long_break') then
      raise exception 'invalid_timer_phase' using errcode = '22023';
    end if;

    if v_phase = 'focus' then
      if p_task_id is null or not exists (
        select 1 from public.tasks t where t.id = p_task_id and t.user_id = v_uid and not t.is_break and t.status <> 'rescheduled'
      ) then
        raise exception 'timer_task_required' using errcode = '22023';
      end if;
      v_task_id := p_task_id;
    else
      v_task_id := p_task_id;
    end if;

    v_target := greatest(coalesce(p_target_seconds, 0), 0);
    if v_mode = 'stopwatch' then
      v_target := 0;
    elsif v_target <= 0 then
      raise exception 'invalid_timer_target' using errcode = '22023';
    end if;
    v_target := least(v_target, 86400);

    update public.timer_state
    set mode = v_mode, phase = v_phase, status = 'running', task_id = v_task_id,
        started_at = now(), segment_started_at = now(), accumulated_seconds = 0,
        target_seconds = v_target, updated_at = now()
    where user_id = v_uid
    returning * into v_state;

    return jsonb_build_object('state', to_jsonb(v_state));

  elsif p_action = 'pause' then
    if v_state.status <> 'running' then
      raise exception 'timer_not_running' using errcode = 'P0001';
    end if;
    v_added := greatest(0, floor(extract(epoch from (now() - v_state.segment_started_at))))::integer;
    update public.timer_state
    set accumulated_seconds = least(86400, accumulated_seconds + v_added),
        segment_started_at = null, status = 'paused', updated_at = now()
    where user_id = v_uid
    returning * into v_state;

    return jsonb_build_object('state', to_jsonb(v_state));

  elsif p_action = 'resume' then
    if v_state.status <> 'paused' then
      raise exception 'timer_not_paused' using errcode = 'P0001';
    end if;
    update public.timer_state
    set status = 'running', segment_started_at = now(), updated_at = now()
    where user_id = v_uid
    returning * into v_state;

    return jsonb_build_object('state', to_jsonb(v_state));

  elsif p_action in ('finish', 'reset') then
    if v_state.status = 'idle' then
      if p_action = 'reset' then
        return jsonb_build_object('state', to_jsonb(v_state), 'seconds', 0);
      end if;
      raise exception 'timer_not_active' using errcode = 'P0001';
    end if;

    v_total := v_state.accumulated_seconds;
    v_end := least(coalesce(p_at, now()), now() + interval '60 seconds');

    if v_state.status = 'running' then
      v_added := greatest(
        0,
        floor(extract(epoch from (v_end - v_state.segment_started_at)))::integer
      );
      v_total := v_total + v_added;
    end if;

    -- Countdown and Pomodoro never record more than their target duration.
    if v_state.target_seconds > 0 and v_state.mode in ('countdown', 'pomodoro') then
      v_total := least(v_total, v_state.target_seconds);
    end if;
    v_total := greatest(0, least(v_total, 86400));
    if v_state.status = 'running' and v_state.target_seconds > 0 then
      v_end := least(v_end, v_state.segment_started_at + make_interval(
        secs => greatest(0, v_state.target_seconds - v_state.accumulated_seconds)));
    end if;

    if p_action = 'finish' and v_state.phase = 'focus' and v_total > 0 then
      if v_state.task_id is not null then
        begin
          insert into public.study_sessions (
            user_id, task_id, mode, started_at, ended_at, duration_seconds, operation_id
          )
          values (
            v_uid, v_state.task_id, v_state.mode,
            least(v_state.started_at, v_end - make_interval(secs => v_total)), v_end, v_total, p_operation_id
          )
          returning * into v_session;
          v_session_id := v_session.id;

          -- Manual entries represent the total, including any timed work.
          -- Count seconds across sessions before rounding once per task.
          update public.tasks
          set measured_seconds = measured_seconds + v_total,
              actual_minutes = least(1440, greatest(actual_minutes,
                round((measured_seconds + v_total)::numeric / 60)::integer)),
              version = version + 1,
              updated_at = now()
          where id = v_state.task_id and user_id = v_uid;
        exception when unique_violation then
          select * into v_session from public.study_sessions
          where user_id = v_uid and operation_id = p_operation_id;
          v_session_id := v_session.id;
        end;
      end if;
    end if;

    update public.timer_state
    set status = 'idle', task_id = null, accumulated_seconds = 0, segment_started_at = null,
        started_at = null, target_seconds = 0, phase = 'focus',
        cycle_count = cycle_count + case
          when p_action = 'finish' and v_prev_phase = 'focus' and v_state.mode = 'pomodoro' and v_total > 0 then 1 else 0
        end,
        updated_at = now()
    where user_id = v_uid
    returning * into v_state;

    return jsonb_build_object(
      'state', to_jsonb(v_state),
      'seconds', case when p_action = 'finish' then v_total else 0 end,
      'session_id', v_session_id,
      'finished_phase', case when p_action = 'finish' then v_prev_phase else null end
    );

  else
    raise exception 'invalid_timer_action' using errcode = '22023';
  end if;
end;
$$;

-- Replayed offline finishes and stale tabs must never stop a newer session.
create or replace function public.timer_event_checked(
  p_action text, p_started_at timestamptz, p_operation_id uuid, p_at timestamptz
)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  s public.timer_state%rowtype;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select * into s from public.timer_state where user_id = auth.uid() for update;
  if not found or p_action not in ('pause','resume','reset','finish') then
    raise exception 'timer_not_active';
  end if;
  if s.started_at is null or date_trunc('milliseconds', s.started_at)
     is distinct from date_trunc('milliseconds', p_started_at) then
    return jsonb_build_object('state',to_jsonb(s),'already_applied',true);
  end if;
  return public.timer_event(p_action, null, null, null, null, p_operation_id, p_at);
end;
$$;
revoke all on function public.timer_event_checked(text,timestamptz,uuid,timestamptz) from public, anon;
grant execute on function public.timer_event_checked(text,timestamptz,uuid,timestamptz) to authenticated;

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
     incorrect_answers, original_task_id, topic_key, is_break, version, created_at, updated_at, lost_minutes, measured_seconds)
  select r.id, v_uid, r.daily_plan_id, r.subject_id, r.topic_id, r.activity_name, r.scheduled_date,
         r.scheduled_start, r.scheduled_end, r.planned_minutes, coalesce(r.actual_minutes, 0),
         coalesce(r.status, 'not_started'::public.task_status), coalesce(r.completion_percentage, 0),
         r.missed_reason, r.notes, coalesce(r.attempted_questions, 0), coalesce(r.correct_answers, 0),
         coalesce(r.incorrect_answers, 0), null::uuid, r.topic_key, coalesce(r.is_break, false),
         coalesce(r.version, 1), coalesce(r.created_at, now()), coalesce(r.updated_at, now()),
         coalesce(r.lost_minutes, 0), coalesce(r.measured_seconds, 0)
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

  -- Earlier backups have no measured_seconds column.
  update public.tasks t set measured_seconds = s.seconds
  from (
    select task_id, sum(duration_seconds)::integer seconds
    from public.study_sessions where user_id = v_uid group by task_id
  ) s where t.id = s.task_id and t.user_id = v_uid and t.measured_seconds = 0;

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

create or replace function public.set_day_override(
  p_date date,
  p_is_rest_day boolean,
  p_template_id uuid default null,
  p_note text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_template_id uuid := p_template_id;
  v_plan public.daily_plans%rowtype;
  v_plan_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_date is null or p_is_rest_day is null then
    raise exception 'date_and_rest_flag_required' using errcode = '22004';
  end if;

  if p_is_rest_day then
    v_template_id := null;
  else
    if v_template_id is null then
      select id into v_template_id
      from public.timetable_templates
      where user_id = v_uid
        and day_of_week = extract(dow from p_date)::integer
        and is_active;
    end if;
    if v_template_id is null or not exists (
      select 1 from public.timetable_templates
      where id = v_template_id and user_id = v_uid
    ) then
      raise exception 'template_not_found' using errcode = 'P0002';
    end if;
  end if;

  insert into public.day_overrides (user_id, override_date, is_rest_day, template_id, note)
  values (v_uid, p_date, p_is_rest_day, v_template_id, nullif(btrim(coalesce(p_note, '')), ''))
  on conflict (user_id, override_date) do update
    set is_rest_day = excluded.is_rest_day,
        template_id = excluded.template_id,
        note = excluded.note,
        updated_at = now();

  select * into v_plan
  from public.daily_plans
  where user_id = v_uid and plan_date = p_date
  for update;

  if not found then
    v_plan_id := public.ensure_daily_plan(p_date);
    return jsonb_build_object('plan_id', v_plan_id, 'regenerated', true);
  end if;

  -- Never rewrite a day that has any recorded work or an active timer.
  if exists (
    select 1 from public.tasks t
    where t.daily_plan_id = v_plan.id and t.user_id = v_uid
      and (
        t.status <> 'not_started' or t.completion_percentage <> 0
        or t.topic_id is not null or t.original_task_id is not null or t.measured_seconds > 0
        or exists (select 1 from public.task_status_history h where h.task_id = t.id)
        or exists (select 1 from public.revisions r where r.task_id = t.id)
        or exists (select 1 from public.study_sessions s where s.task_id = t.id)
        or t.actual_minutes <> 0 or t.missed_reason is not null
        or nullif(btrim(coalesce(t.notes, '')), '') is not null
        or t.attempted_questions > 0 or t.correct_answers > 0 or t.incorrect_answers > 0
      )
  ) or exists (
    select 1 from public.timer_state ts
    join public.tasks t on t.id = ts.task_id and t.user_id = ts.user_id
    where ts.user_id = v_uid and ts.status <> 'idle' and t.daily_plan_id = v_plan.id
  ) then
    raise exception 'plan_has_progress'
      using errcode = 'P0001',
            hint = 'This day already has recorded progress. The override was not applied.';
  end if;

  delete from public.tasks where daily_plan_id = v_plan.id and user_id = v_uid;

  update public.daily_plans
  set template_id = v_template_id, is_rest_day = p_is_rest_day, updated_at = now()
  where id = v_plan.id
  returning * into v_plan;

  if not p_is_rest_day then
    insert into public.tasks (
      user_id, daily_plan_id, subject_id, activity_name, scheduled_date,
      scheduled_start, scheduled_end, planned_minutes, is_break, topic_key, notes
    )
    select
      v_uid, v_plan.id, ti.subject_id, ti.activity_name, p_date,
      ti.start_time, ti.end_time, ti.planned_minutes, ti.is_break, ti.topic_key, ti.notes
    from public.timetable_items ti
    where ti.template_id = v_template_id and ti.user_id = v_uid
    order by ti.sort_order, ti.start_time;
  end if;

  return jsonb_build_object('plan_id', v_plan.id, 'regenerated', true);
end;
$$;

-- One-day timetable editor. Existing IDs stay stable. Only untouched rows may
-- be removed. p_versions is the { task_id: version } map the editor opened.
create or replace function public.save_day_schedule(p_date date, p_entries jsonb, p_versions jsonb)
returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  uid uuid := auth.uid();
  pid uuid;
  versions jsonb;
  row_data record;
  t public.tasks%rowtype;
  prior_end time := time '00:00';
  minutes integer;
  seen uuid[] := '{}';
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_date is null or p_date < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Past schedules stay in history.';
  end if;
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) > 200 then
    raise exception 'Invalid schedule';
  end if;
  pid := public.ensure_daily_plan(p_date);
  perform 1 from public.daily_plans where id = pid and user_id = uid for update;
  perform 1 from public.tasks where user_id = uid and daily_plan_id = pid order by id for update;
  select coalesce(jsonb_object_agg(id, version), '{}'::jsonb) into versions
    from public.tasks where user_id = uid and daily_plan_id = pid;
  if versions is distinct from p_versions then raise exception 'version_conflict'; end if;

  for row_data in
    select * from jsonb_to_recordset(p_entries) as e(
      id uuid, activity_name text, subject_id uuid, scheduled_start time, scheduled_end time, is_break boolean
    ) order by scheduled_start
  loop
    if row_data.scheduled_start is null or row_data.scheduled_end is null
      or row_data.scheduled_end <= row_data.scheduled_start
      or extract(second from row_data.scheduled_start) <> 0 or extract(second from row_data.scheduled_end) <> 0
      or coalesce(length(trim(row_data.activity_name)),0) not between 1 and 160 then
      raise exception 'Enter a name and a valid start and end time.';
    end if;
    if row_data.scheduled_start < prior_end then raise exception 'timetable_overlap'; end if;
    prior_end := row_data.scheduled_end;
    minutes := (extract(epoch from row_data.scheduled_end - row_data.scheduled_start)/60)::int;
    if row_data.id is null then
      insert into public.tasks (
        user_id, daily_plan_id, scheduled_date, activity_name, subject_id,
        scheduled_start, scheduled_end, planned_minutes, is_break
      ) values (
        uid, pid, p_date, trim(row_data.activity_name), row_data.subject_id,
        row_data.scheduled_start, row_data.scheduled_end, minutes, row_data.is_break
      ) returning id into t.id;
    else
      select * into t from public.tasks where user_id = uid and id = row_data.id and daily_plan_id = pid;
      if not found or t.id = any(seen) then raise exception 'task_not_found'; end if;
      if (t.activity_name, t.subject_id, t.scheduled_start, t.scheduled_end, t.is_break) is distinct from
         (trim(row_data.activity_name), row_data.subject_id, row_data.scheduled_start, row_data.scheduled_end, row_data.is_break)
      then
        if t.status <> 'not_started' or t.measured_seconds > 0 or t.actual_minutes > 0
           or t.attempted_questions > 0 or t.correct_answers > 0 or t.incorrect_answers > 0
           or exists (select 1 from public.timer_state where task_id = t.id and status <> 'idle') then
          raise exception 'A session with progress or an active timer cannot be moved.';
        end if;
        update public.tasks set activity_name = trim(row_data.activity_name),
          topic_id = case when subject_id = row_data.subject_id then topic_id end,
          topic_key = case when subject_id = row_data.subject_id then topic_key end,
          subject_id = row_data.subject_id, scheduled_start = row_data.scheduled_start,
          scheduled_end = row_data.scheduled_end, planned_minutes = minutes, is_break = row_data.is_break,
          version = version + 1 where user_id = uid and id = t.id;
      end if;
    end if;
    seen := array_append(seen, t.id);
  end loop;

  for t in select * from public.tasks where daily_plan_id = pid and user_id = uid and not (id = any(seen)) loop
    if t.status <> 'not_started' or t.actual_minutes > 0 or t.measured_seconds > 0
      or t.attempted_questions > 0 or t.correct_answers > 0 or t.incorrect_answers > 0
      or t.topic_id is not null or t.notes is not null or t.original_task_id is not null
      or exists (select 1 from public.timer_state where task_id = t.id)
      or exists (select 1 from public.task_status_history where task_id = t.id)
      or exists (select 1 from public.study_sessions where task_id = t.id)
      or exists (select 1 from public.revisions where task_id = t.id)
      or exists (select 1 from public.tasks where original_task_id = t.id) then
      raise exception 'This activity has history. Mark it skipped to preserve the record.';
    end if;
    delete from public.tasks where id = t.id and user_id = uid;
  end loop;
  update public.daily_plans set is_rest_day = cardinality(seen) = 0 where id = pid and user_id = uid;
  return jsonb_build_object('id',pid,'count',cardinality(seen));
end;
$$;
revoke all on function public.save_day_schedule(date,jsonb,jsonb) from public, anon;
grant execute on function public.save_day_schedule(date,jsonb,jsonb) to authenticated;

-- Apply a holiday atomically. One protected day cancels the entire change.
create or replace function public.set_holiday_range(p_start date, p_end date)
returns int language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  d date := p_start;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if p_start is null or p_end is null or p_start < (now() at time zone 'Asia/Kolkata')::date
      or p_end - p_start not between 0 and 365 then raise exception 'Choose up to 366 consecutive dates from today.'; end if;
  while d <= p_end loop
    perform public.set_day_override(d, true, null, 'Holiday');
    d := d + 1;
  end loop;
  return p_end - p_start + 1;
end;
$$;
revoke all on function public.set_holiday_range(date,date) from public, anon;
grant execute on function public.set_holiday_range(date,date) to authenticated;

