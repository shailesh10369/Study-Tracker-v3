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
        select 1 from public.tasks t where t.id = p_task_id and t.user_id = v_uid
      ) then
        raise exception 'timer_task_required' using errcode = '22023';
      end if;
      v_task_id := p_task_id;
    else
      v_task_id := null;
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

    if p_action = 'finish' and v_state.phase = 'focus' and v_total > 0 then
      if v_state.task_id is not null then
        begin
          insert into public.study_sessions (
            user_id, task_id, mode, started_at, ended_at, duration_seconds, operation_id
          )
          values (
            v_uid, v_state.task_id, v_state.mode,
            v_end - make_interval(secs => v_total), v_end, v_total, p_operation_id
          )
          returning * into v_session;
          v_session_id := v_session.id;

          -- Add rounded timer minutes to the task. This is real timer time,
          -- never the scheduled duration.
          update public.tasks
          set actual_minutes = least(1440, actual_minutes + round(v_total::numeric / 60.0)::integer),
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
          when p_action = 'finish' and v_prev_phase = 'focus' and v_total > 0 then 1 else 0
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
