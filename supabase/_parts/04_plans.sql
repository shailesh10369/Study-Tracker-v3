-- ----------------------------------------------------------------------------
-- 6. Daily plans and temporary day overrides
-- ----------------------------------------------------------------------------
-- Creates today's plan and tasks once. A second call never duplicates tasks.
-- Existing plans are never regenerated when a future template changes.
create or replace function public.ensure_daily_plan(p_date date)
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_existing_id uuid;
  v_plan_id uuid;
  v_template_id uuid;
  v_override public.day_overrides%rowtype;
  v_is_rest boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_date is null then
    raise exception 'date_required' using errcode = '22004';
  end if;

  select id into v_existing_id
  from public.daily_plans
  where user_id = v_uid and plan_date = p_date;
  if v_existing_id is not null then
    return v_existing_id;
  end if;

  select * into v_override
  from public.day_overrides
  where user_id = v_uid and override_date = p_date;

  if found then
    v_is_rest := v_override.is_rest_day;
    v_template_id := v_override.template_id;
  else
    select id into v_template_id
    from public.timetable_templates
    where user_id = v_uid
      and day_of_week = extract(dow from p_date)::integer
      and is_active;
  end if;

  if v_template_id is null then
    v_is_rest := true;
  end if;

  insert into public.daily_plans (user_id, plan_date, template_id, is_rest_day)
  values (v_uid, p_date, v_template_id, v_is_rest)
  on conflict (user_id, plan_date) do nothing
  returning id into v_plan_id;

  -- Another device created the plan first. Return it without generating again.
  if v_plan_id is null then
    select id into v_plan_id
    from public.daily_plans
    where user_id = v_uid and plan_date = p_date;
    return v_plan_id;
  end if;

  if not v_is_rest then
    insert into public.tasks (
      user_id, daily_plan_id, subject_id, activity_name, scheduled_date,
      scheduled_start, scheduled_end, planned_minutes, is_break, topic_key, notes
    )
    select
      v_uid, v_plan_id, ti.subject_id, ti.activity_name, p_date,
      ti.start_time, ti.end_time, ti.planned_minutes, ti.is_break, ti.topic_key, ti.notes
    from public.timetable_items ti
    where ti.template_id = v_template_id and ti.user_id = v_uid
    order by ti.sort_order, ti.start_time;
  end if;

  return v_plan_id;
end;
$$;

-- Applies a temporary template or rest day to one date. If the day already has
-- recorded progress, nothing is changed and the client shows a clear message.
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
