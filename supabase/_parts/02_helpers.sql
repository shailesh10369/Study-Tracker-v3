-- ----------------------------------------------------------------------------
-- 4. Shared trigger functions
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.validate_task_links()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_plan_date date;
begin
  select p.plan_date into v_plan_date
  from public.daily_plans p
  where p.id = new.daily_plan_id and p.user_id = new.user_id;

  if v_plan_date is null then
    raise exception 'invalid_daily_plan' using errcode = '23503';
  end if;
  if v_plan_date <> new.scheduled_date then
    raise exception 'task_date_must_match_plan' using errcode = '23514';
  end if;
  if new.original_task_id is not null then
    if new.original_task_id = new.id then
      raise exception 'invalid_original_task' using errcode = '23514';
    end if;
    if not exists (
      select 1 from public.tasks t
      where t.id = new.original_task_id and t.user_id = new.user_id
    ) then
      raise exception 'invalid_original_task' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;

-- Used by study_sessions, timer_state and revisions. It stops one user from
-- linking a row to another user's task through a plain foreign key.
create or replace function public.validate_task_reference()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.task_id is not null and not exists (
    select 1 from public.tasks t
    where t.id = new.task_id and t.user_id = new.user_id
  ) then
    raise exception 'invalid_task_reference' using errcode = '23503';
  end if;
  return new;
end;
$$;

create or replace function public.prevent_timetable_overlap()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if exists (
    select 1 from public.timetable_items i
    where i.template_id = new.template_id
      and i.id <> new.id
      and i.start_time < new.end_time
      and i.end_time > new.start_time
  ) then
    raise exception 'timetable_overlap'
      using errcode = '23514',
            hint = 'Two timetable items cannot overlap in the same template.';
  end if;
  return new;
end;
$$;
