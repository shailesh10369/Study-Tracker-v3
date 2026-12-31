-- Install a separate, editable plan for the current account and keep the old week.
-- Run once as the owner. No past days or custom date overrides are changed.
do $week$
declare
  owner_id uuid := auth.uid();
  week_name constant text := 'Bank prep · 5 PM weekends';
  today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  plan public.daily_plans%rowtype;
  replacement uuid;
begin
  if owner_id is null then raise exception 'Choose the account first'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner_id::text,42));
  if exists(select 1 from public.timetable_templates where user_id=owner_id and plan_name=week_name) then return; end if;
  if (select count(*) from public.timetable_templates where user_id=owner_id and is_active and plan_name='Bank exam')<>7 then
    raise exception 'Expected a complete active bank exam week';
  end if;

  insert into public.timetable_templates(user_id,plan_name,name,day_of_week,is_weekend,is_active)
  select owner_id,week_name,name,day_of_week,is_weekend,false from public.timetable_templates
  where user_id=owner_id and plan_name='Bank exam';

  with slots(weekend,slug,title,starts,ends,rest,focus) as (values
    (false,'calculation','Calculation Practice','12:30','12:50',false,null),
    (false,'calculation','Simplification · 20–25 questions','12:50','13:15',false,null),
    (false,'maths','Maths Concept Learning','13:15','14:00',false,'maths_focus'),
    (false,'maths','Practice questions · same topic','14:00','14:30',false,'maths_focus'),
    (false,null,'Break','14:30','14:45',true,null),
    (false,'english','English Learning · choose your topic','14:45','15:45',false,null),
    (false,'english','Vocabulary + Reading','15:45','16:15',false,null),
    (false,null,'Break','16:15','16:30',true,null),
    (false,'english','English Revision','16:30','17:00',false,null),
    (false,null,'Walk','17:00','17:30',true,null),
    (false,'reasoning','Reasoning Practice','17:30','18:30',false,'reasoning_focus'),
    (false,null,'Break','18:30','18:45',true,null),
    (false,'general_awareness','General Awareness + Banking Awareness · choose your topic','18:45','19:45',false,null),
    (false,null,'Break','19:45','20:00',true,null),
    (false,null,'Daily Revision','20:00','20:30',false,null),
    (true,'calculation','Calculation Revision · tables, squares, cubes, fractions and percentages','12:30','12:50',false,null),
    (true,'calculation','Simplification · 20–25 questions','12:50','13:15',false,null),
    (true,'reasoning','Reasoning Practice · puzzles, seating, mixed reasoning and speed','13:15','14:15',false,'reasoning_focus'),
    (true,null,'Full-Length Mock Test · English + Quant + Reasoning','14:15','15:15',false,null),
    (true,null,'Mock Analysis · weak topics first','15:15','17:00',false,null)
  )
  insert into public.timetable_items (user_id,template_id,subject_id,activity_name,start_time,end_time,planned_minutes,sort_order,is_break,topic_key)
  select owner_id,t.id,s.id,b.title || case when b.starts='15:15' then
    case when t.day_of_week=6 then ' · Time and Work' else ' · Speed, Time and Distance' end else '' end,
    b.starts::time,b.ends::time,extract(epoch from b.ends::time-b.starts::time)/60,
    row_number() over(partition by t.id order by b.starts),b.rest,b.focus
  from public.timetable_templates t join slots b on b.weekend=(t.day_of_week in (0,6))
  left join public.subjects s on s.user_id=owner_id and s.slug=b.slug
  where t.user_id=owner_id and t.plan_name=week_name;
  if (select count(*) from public.timetable_items i join public.timetable_templates t on t.id=i.template_id
      where t.user_id=owner_id and t.plan_name=week_name and i.subject_id is not null)<>51 then
    raise exception 'Check bank subjects';
  end if;
  update public.timetable_templates set is_active=false where user_id=owner_id and is_active;
  update public.timetable_templates set is_active=true where user_id=owner_id and plan_name=week_name;

  -- Only refresh an untouched auto-generated day. Preserve all manual edits,
  -- timer references, custom plans, rescheduled work and historical records.
  select * into plan from public.daily_plans where user_id=owner_id and plan_date=today_ist for update;
  if not found or plan.is_rest_day or exists (
    select 1 from public.day_overrides where user_id=owner_id and override_date=today_ist
  ) then return; end if;
  perform 1 from public.tasks where user_id=owner_id and daily_plan_id=plan.id for update;
  if exists (
    select 1 from public.tasks q where q.user_id=owner_id and q.daily_plan_id=plan.id and (
      q.status<>'not_started' or q.actual_minutes<>0 or q.measured_seconds<>0 or q.completion_percentage<>0
      or q.missed_reason is not null or q.notes is not null or q.topic_id is not null or q.version>1
      or q.attempted_questions>0 or q.correct_answers>0 or q.incorrect_answers>0 or q.original_task_id is not null
      or exists (select 1 from public.timer_state ts where ts.task_id=q.id)
      or exists (select 1 from public.tasks r where r.original_task_id=q.id)
      or not exists (select 1 from public.timetable_items i where i.template_id=plan.template_id
        and i.activity_name=q.activity_name and i.start_time=q.scheduled_start and i.end_time=q.scheduled_end
        and i.subject_id is not distinct from q.subject_id and i.is_break=q.is_break)
    )
  ) or (select count(*) from public.tasks where daily_plan_id=plan.id) <>
       (select count(*) from public.timetable_items where template_id=plan.template_id) then return; end if;
  select id into strict replacement from public.timetable_templates where user_id=owner_id and plan_name=week_name
    and day_of_week=extract(dow from today_ist);
  delete from public.tasks where user_id=owner_id and daily_plan_id=plan.id;
  update public.daily_plans set template_id=replacement where id=plan.id and user_id=owner_id;
  insert into public.tasks(user_id,daily_plan_id,subject_id,activity_name,scheduled_date,
    scheduled_start,scheduled_end,planned_minutes,is_break,topic_key)
  select owner_id,plan.id,subject_id,activity_name,today_ist,start_time,end_time,planned_minutes,is_break,topic_key
  from public.timetable_items where template_id=replacement and user_id=owner_id order by sort_order;
end $week$;
