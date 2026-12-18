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
  elsif v_status = 'not_started' then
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
  elsif v_status in ('pending', 'not_done', 'skipped') then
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
  select * into v_plan from public.daily_plans where id = v_plan_id and user_id = v_uid;
  if v_plan.is_rest_day then
    raise exception 'target_is_rest_day' using errcode = 'P0001';
  end if;

  select * into v_cont from public.tasks
  where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
  if not found then
    begin
      insert into public.tasks (
        user_id, daily_plan_id, subject_id, topic_id, activity_name, scheduled_date,
        scheduled_start, scheduled_end, planned_minutes, status, completion_percentage,
        is_break, topic_key, original_task_id
      )
      values (
        v_uid, v_plan_id, v_orig.subject_id, v_orig.topic_id, v_orig.activity_name, p_target_date,
        v_orig.scheduled_start, v_orig.scheduled_end, v_orig.planned_minutes, 'not_started', 0,
        v_orig.is_break, v_orig.topic_key, v_root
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
  set status = 'pending', version = version + 1, updated_at = now()
  where id = v_orig.id and user_id = v_uid
  returning * into v_updated;

  insert into public.task_status_history (
    user_id, task_id, from_status, to_status, completion_percentage,
    missed_reason, note, operation_id
  )
  values (
    v_uid, v_updated.id, v_orig.status, 'pending', v_updated.completion_percentage,
    v_updated.missed_reason, 'Moved to ' || p_target_date::text, p_operation_id
  )
  on conflict (user_id, operation_id) where operation_id is not null do nothing;

  return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
end;
$$;
