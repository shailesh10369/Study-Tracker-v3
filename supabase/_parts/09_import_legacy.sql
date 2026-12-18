-- ----------------------------------------------------------------------------
-- 12. Legacy study-record import (from old BankPrep localStorage / IndexedDB /
-- JSON / SQLite data that the browser migration tool has normalized)
-- ----------------------------------------------------------------------------
-- Each record: { scheduled_date, activity_name, scheduled_start?, planned_minutes?,
--   actual_minutes?, status?, completion_percentage?, missed_reason?, notes?,
--   subject_slug?, is_break? }
create or replace function public.import_legacy_records(p_records jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_item jsonb;
  v_rec jsonb;
  v_date date;
  v_name text;
  v_start time;
  v_planned integer;
  v_actual integer;
  v_status_text text;
  v_status public.task_status;
  v_completion integer;
  v_reason text;
  v_subject_id uuid;
  v_plan_id uuid;
  v_task_id uuid;
  v_root uuid;
  v_parent uuid;
  v_imported integer := 0;
  v_duplicates integer := 0;
  v_invalid integer := 0;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_records is null or jsonb_typeof(p_records) <> 'array' then
    raise exception 'records_array_required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  for v_item in select value from jsonb_array_elements(p_records) loop
    begin
      v_rec := v_item;
      v_date := nullif(v_rec ->> 'scheduled_date', '')::date;
      v_name := nullif(btrim(coalesce(v_rec ->> 'activity_name', '')), '');
      if v_date is null or v_name is null then
        raise exception 'record_requires_date_and_name';
      end if;

      v_start := coalesce(nullif(v_rec ->> 'scheduled_start', '')::time, time '12:30');
      v_planned := greatest(1, least(1440, coalesce(nullif(v_rec ->> 'planned_minutes', '')::integer, 60)));
      -- Keep imported times inside one calendar day.
      if (v_start + make_interval(mins => v_planned))::time <= v_start then
        v_start := time '12:30';
      end if;

      if exists (
        select 1 from public.tasks t
        where t.user_id = v_uid
          and t.scheduled_date = v_date
          and lower(t.activity_name) = lower(v_name)
          and t.scheduled_start = v_start
      ) then
        v_duplicates := v_duplicates + 1;
        continue;
      end if;

      v_status_text := coalesce(nullif(v_rec ->> 'status', ''), '');
      if v_status_text = '' then
        v_completion := coalesce(nullif(v_rec ->> 'completion_percentage', '')::integer, 100);
        if v_completion >= 100 then
          v_status_text := 'completed';
        elsif v_completion > 0 then
          v_status_text := 'partial';
        else
          v_status_text := 'not_started';
        end if;
      end if;
      if not (v_status_text = any(array[
        'not_started', 'in_progress', 'completed', 'partial',
        'pending', 'not_done', 'slept', 'skipped'
      ])) then
        raise exception 'invalid_status';
      end if;
      v_status := v_status_text::public.task_status;

      if v_status = 'completed' then
        v_completion := 100;
      else
        v_completion := greatest(0, least(99, coalesce(nullif(v_rec ->> 'completion_percentage', '')::integer, 0)));
        if v_status = 'partial' and v_completion < 1 then
          v_completion := 50;
        end if;
      end if;

      if v_status = 'slept' then
        v_reason := 'slept';
      elsif v_status in ('pending', 'not_done', 'skipped') then
        v_reason := nullif(v_rec ->> 'missed_reason', '');
        if v_reason is not null and v_reason not in (
          'slept', 'tired', 'distracted', 'personal_work', 'coaching', 'health',
          'insufficient_time', 'other'
        ) then
          v_reason := 'other';
        end if;
      else
        v_reason := null;
      end if;

      v_actual := greatest(0, least(1440, coalesce(nullif(v_rec ->> 'actual_minutes', '')::integer, 0)));
      select id into v_subject_id from public.subjects
      where user_id = v_uid and slug = nullif(v_rec ->> 'subject_slug', '');

      -- Build a plan directly instead of calling ensure_daily_plan(): the legacy
      -- records replace that day's default generated tasks.
      select id into v_plan_id from public.daily_plans
      where user_id = v_uid and plan_date = v_date;
      if v_plan_id is null then
        insert into public.daily_plans (user_id, plan_date, template_id, is_rest_day)
        values (v_uid, v_date, null, false)
        on conflict (user_id, plan_date) do nothing
        returning id into v_plan_id;
        if v_plan_id is null then
          select id into v_plan_id from public.daily_plans
          where user_id = v_uid and plan_date = v_date;
        end if;
      end if;

      update public.daily_plans
      set is_rest_day = false, updated_at = now()
      where id = v_plan_id and user_id = v_uid and is_rest_day = true
        and not exists (select 1 from public.tasks t where t.daily_plan_id = v_plan_id);

      v_parent := nullif(v_rec ->> 'original_task_id', '')::uuid;
      if v_parent is not null and not exists (
        select 1 from public.tasks t where t.id = v_parent and t.user_id = v_uid
      ) then
        v_parent := null;
      end if;

      insert into public.tasks (
        user_id, daily_plan_id, subject_id, activity_name, scheduled_date,
        scheduled_start, scheduled_end, planned_minutes, actual_minutes, status,
        completion_percentage, missed_reason, notes, original_task_id, is_break
      )
      values (
        v_uid, v_plan_id, v_subject_id, v_name, v_date,
        v_start, (v_start + make_interval(mins => v_planned))::time, v_planned, v_actual, v_status,
        v_completion, v_reason, nullif(btrim(coalesce(v_rec ->> 'notes', '')), ''), v_parent,
        coalesce((v_rec ->> 'is_break')::boolean, false)
      )
      returning id into v_task_id;

      insert into public.task_status_history (
        user_id, task_id, from_status, to_status, completion_percentage, missed_reason, note
      )
      values (
        v_uid, v_task_id, null, v_status, v_completion, v_reason, 'Imported from legacy BankPrep'
      );

      v_imported := v_imported + 1;
    exception when others then
      v_invalid := v_invalid + 1;
    end;
  end loop;

  return jsonb_build_object(
    'imported', v_imported,
    'duplicates', v_duplicates,
    'invalid', v_invalid
  );
end;
$$;
