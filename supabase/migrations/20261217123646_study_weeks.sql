-- Each existing timetable becomes the editable Bank exam week without changing IDs.
alter table public.timetable_templates
  add column if not exists plan_name text not null default 'Bank exam' check (char_length(btrim(plan_name)) between 1 and 60),
  add column if not exists archived boolean not null default false;
create unique index if not exists timetable_plan_days on public.timetable_templates(user_id,lower(plan_name),day_of_week);
create unique index if not exists timetable_default_days on public.timetable_templates(user_id,day_of_week) where is_active;
alter table public.timetable_templates drop constraint if exists timetable_templates_user_id_day_of_week_key;

-- Retain the exact installed seed defaults and owner validation. Abort on schema drift.
do $$
declare src text;
begin
  src:=pg_get_functiondef('public._seed_user_defaults(uuid)'::regprocedure);
  src:=replace(src,'on conflict (user_id, day_of_week) do nothing','on conflict do nothing');
  if position('on conflict (user_id, day_of_week)' in src)>0 then raise exception 'Unknown seed definition'; end if;
  execute src;
  src:=pg_get_functiondef('public.import_backup(jsonb,text)'::regprocedure);
  if position('r.plan_name' in src)=0 then
    src:=replace(src,'is_weekend, is_active, valid_from, created_at, updated_at)',
      'is_weekend, is_active, plan_name, archived, valid_from, created_at, updated_at)');
    src:=replace(src,'coalesce(r.is_weekend, false),
         coalesce(r.is_active, true), r.valid_from,',
      'coalesce(r.is_weekend, false),
         coalesce(r.is_active,true) and not coalesce(r.archived,false) and not exists
           (select 1 from public.timetable_templates t where t.user_id=v_uid and t.is_active and t.day_of_week=r.day_of_week),
         coalesce(r.plan_name,''Bank exam''), coalesce(r.archived,false), r.valid_from,');
    if position('r.plan_name' in src)=0 then raise exception 'Unknown import_backup definition'; end if;
    execute src;
  end if;
end $$;

create or replace function public.manage_study_week(p_action text,p_source text,p_name text)
returns text language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  uid uuid:=auth.uid();
  new_name text:=btrim(p_name);
  source_count int;
  active boolean;
  hidden boolean;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,42));
  select count(*),bool_or(is_active),bool_or(archived) into source_count,active,hidden
    from public.timetable_templates where user_id=uid and plan_name=p_source;
  if source_count<>7 then raise exception 'Unknown or incomplete template'; end if;
  if p_action in ('new','clone','rename') then
    if new_name is null or length(new_name) not between 1 and 60 or exists(
      select 1 from public.timetable_templates where user_id=uid and lower(plan_name)=lower(new_name)
    ) then raise exception 'Choose a different template name'; end if;
  end if;
  if p_action in ('new','clone') then
    insert into public.timetable_templates(user_id,plan_name,name,day_of_week,is_weekend,is_active)
      select uid,new_name,name,day_of_week,is_weekend,false from public.timetable_templates
       where user_id=uid and plan_name=p_source;
    if p_action='clone' then
      insert into public.timetable_items(user_id,template_id,subject_id,activity_name,start_time,end_time,planned_minutes,sort_order,is_break,topic_key,notes)
        select uid,dst.id,i.subject_id,i.activity_name,i.start_time,i.end_time,i.planned_minutes,i.sort_order,i.is_break,i.topic_key,i.notes
        from public.timetable_items i join public.timetable_templates src on i.template_id=src.id and src.user_id=uid
        join public.timetable_templates dst on dst.day_of_week=src.day_of_week and dst.user_id=uid and dst.plan_name=new_name
        where i.user_id=uid and src.plan_name=p_source;
    end if;
    return new_name;
  elsif p_action='activate' and not hidden then
    if not exists(select 1 from public.timetable_items i join public.timetable_templates t on t.id=i.template_id
        where t.user_id=uid and t.plan_name=p_source and not i.is_break) then raise exception 'Add a study activity first'; end if;
    update public.timetable_templates set is_active=false where user_id=uid and is_active;
    update public.timetable_templates set is_active=true where user_id=uid and plan_name=p_source;
  elsif p_action='rename' and p_source<>'Bank exam' then
    update public.timetable_templates set plan_name=new_name where user_id=uid and plan_name=p_source;
    return new_name;
  elsif p_action in ('archive','restore') and p_source<>'Bank exam' and not active then
    update public.timetable_templates set archived=(p_action='archive') where user_id=uid and plan_name=p_source;
  else raise exception 'Cannot change this template'; end if;
  return p_source;
end $$;
revoke execute on function public.manage_study_week(text,text,text) from public,anon;
grant execute on function public.manage_study_week(text,text,text) to authenticated;

-- Copy the chosen day's blocks to empty days in the same week, all or nothing.
create or replace function public.copy_study_day(p_source uuid,p_targets jsonb)
returns integer language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  uid uuid:=auth.uid();
  week_name text;
  destination uuid;
  copied integer:=0;
begin
  if uid is null or jsonb_typeof(p_targets) is distinct from 'array' or jsonb_array_length(p_targets) not between 1 and 6 then
    raise exception 'Choose 1 to 6 days';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text,42));
  select plan_name into strict week_name from public.timetable_templates where id=p_source and user_id=uid and not archived;
  for destination in select value::uuid from jsonb_array_elements_text(p_targets) loop
    if not exists(select 1 from public.timetable_templates where id=destination and user_id=uid and plan_name=week_name)
       or exists(select 1 from public.timetable_items where template_id=destination and user_id=uid)
       or destination=p_source then raise exception 'Choose empty days in this week'; end if;
    insert into public.timetable_items(user_id,template_id,subject_id,activity_name,start_time,end_time,planned_minutes,sort_order,is_break,topic_key,notes)
      select uid,destination,subject_id,activity_name,start_time,end_time,planned_minutes,sort_order,is_break,topic_key,notes
      from public.timetable_items where user_id=uid and template_id=p_source;
    if not found then raise exception 'The source day is empty'; end if;
    copied:=copied+1;
  end loop;
  return copied;
end $$;
revoke execute on function public.copy_study_day(uuid,jsonb) from public,anon;
grant execute on function public.copy_study_day(uuid,jsonb) to authenticated;
