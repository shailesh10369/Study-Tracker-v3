-- ----------------------------------------------------------------------------
-- 9b. Study streak summary (server-side, no full-history download)
-- ----------------------------------------------------------------------------
-- Rest days and an unstudied "today" are skipped. A past non-rest day with no
-- recorded study breaks the streak. Returns {current, longest}.
create or replace function public.get_study_streak()
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_current integer := 0;
  v_longest integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  with first_day as (
    select least(
      coalesce((select min(plan_date) from public.daily_plans where user_id = v_uid), v_today),
      coalesce((select min(scheduled_date) from public.tasks where user_id = v_uid), v_today)
    ) as day
  ),
  days as (
    select generate_series(
      (select day from first_day), v_today, interval '1 day'
    )::date as day
  ),
  rest_days as (
    select p.plan_date as day
    from public.daily_plans p
    where p.user_id = v_uid and p.is_rest_day
      and not exists (
        select 1 from public.tasks t
        where t.daily_plan_id = p.id and t.user_id = v_uid and not t.is_break
      )
  ),
  studied_days as (
    select distinct t.scheduled_date as day
    from public.tasks t
    where t.user_id = v_uid and not t.is_break and t.scheduled_date <= v_today
      and (t.completion_percentage > 0 or t.actual_minutes > 0)
  ),
  filtered as (
    select d.day,
      (exists (select 1 from studied_days s where s.day = d.day)) as studied
    from days d
    where not exists (select 1 from rest_days r where r.day = d.day)
      and not (d.day = v_today and not exists (select 1 from studied_days s where s.day = d.day))
  ),
  islands as (
    select studied, day,
      row_number() over (order by day) - row_number() over (partition by studied order by day) as grp
    from filtered
  ),
  runs as (
    select studied, grp, count(*)::integer as len, max(day) as last_day
    from islands
    group by studied, grp
  )
  select
    coalesce(max(len) filter (where studied), 0),
    coalesce((
      select case when r.studied then r.len else 0 end
      from runs r order by r.last_day desc limit 1
    ), 0)
  into v_longest, v_current
  from runs;

  return jsonb_build_object('current', v_current, 'longest', v_longest);
end;
$$;
