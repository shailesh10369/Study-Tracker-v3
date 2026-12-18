-- ----------------------------------------------------------------------------
-- 6b. Timetable reorder (swap two adjacent slots without creating overlap)
-- ----------------------------------------------------------------------------
-- Time slots stay fixed and the activity content swaps between adjacent rows.
-- This keeps every row valid (end > start, duration matches) and avoids the
-- transient overlap that two separate time updates would create.
create or replace function public.reorder_timetable_item(
  p_item_id uuid,
  p_direction text
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_cur public.timetable_items%rowtype;
  v_other public.timetable_items%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_direction not in ('up', 'down') then
    raise exception 'invalid_direction' using errcode = '22023';
  end if;

  select * into v_cur
  from public.timetable_items
  where id = p_item_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'timetable_item_not_found' using errcode = 'P0002';
  end if;

  -- Lock the whole template so two reorder taps cannot interleave.
  perform 1 from public.timetable_items
  where template_id = v_cur.template_id and user_id = v_uid
  order by start_time
  for update;

  if p_direction = 'up' then
    select * into v_other from public.timetable_items
    where template_id = v_cur.template_id and user_id = v_uid and start_time < v_cur.start_time
    order by start_time desc limit 1;
  else
    select * into v_other from public.timetable_items
    where template_id = v_cur.template_id and user_id = v_uid and start_time > v_cur.start_time
    order by start_time asc limit 1;
  end if;

  if not found then
    return jsonb_build_object('moved', false);
  end if;

  update public.timetable_items
  set activity_name = v_other.activity_name, subject_id = v_other.subject_id,
      is_break = v_other.is_break, topic_key = v_other.topic_key, notes = v_other.notes,
      sort_order = v_other.sort_order, updated_at = now()
  where id = v_cur.id and user_id = v_uid;

  update public.timetable_items
  set activity_name = v_cur.activity_name, subject_id = v_cur.subject_id,
      is_break = v_cur.is_break, topic_key = v_cur.topic_key, notes = v_cur.notes,
      sort_order = v_cur.sort_order, updated_at = now()
  where id = v_other.id and user_id = v_uid;

  return jsonb_build_object('moved', true, 'swapped_with', v_other.id);
end;
$$;
