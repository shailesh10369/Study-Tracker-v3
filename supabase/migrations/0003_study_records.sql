-- One row per practice log, note, drill or set of preferences.
-- Optimistic concurrency and tombstones work even across long offline periods.
create table if not exists public.study_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('practice','vocabulary','awareness','grammar','round','stars','preferences','math','recent')),
  record_key text not null check(length(record_key) between 1 and 120),
  payload jsonb check (jsonb_typeof(payload)='object' and octet_length(payload::text)<=4000000),
  operation_id uuid not null,
  version bigint not null default 1 check(version>0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id,kind,record_key)
);
create index if not exists study_records_owner_idx on public.study_records(user_id,updated_at);
alter table public.study_records enable row level security;
revoke all on public.study_records from anon, authenticated;
grant select on public.study_records to authenticated;
do $$ begin
  if not exists(select from pg_policies where schemaname='public' and tablename='study_records' and policyname='study_records_owner') then
    create policy study_records_owner on public.study_records for select to authenticated using (user_id=auth.uid());
  end if;
end $$;

create or replace function public.sync_study_record(p_kind text,p_key text,p_payload jsonb,p_version bigint,p_operation uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=auth.uid(); rec public.study_records;
begin
  if uid is null then raise exception 'Sign in required'; end if;
  if p_version=0 then
    insert into public.study_records(user_id,kind,record_key,payload,operation_id) values(uid,p_kind,p_key,p_payload,p_operation)
    on conflict (user_id,kind,record_key) do nothing returning * into rec;
  else
    update public.study_records set payload=p_payload, operation_id=p_operation, updated_at=now(),version=version+1
      where user_id=uid and kind=p_kind and record_key=p_key and version=p_version and operation_id<>p_operation returning * into rec;
  end if;
  if rec.id is null then
    select * into rec from public.study_records where user_id=uid and kind=p_kind and record_key=p_key;
  end if;
  return to_jsonb(rec);
end $$;
revoke all on function public.sync_study_record(text,text,jsonb,bigint,uuid) from public,anon;
grant execute on function public.sync_study_record(text,text,jsonb,bigint,uuid) to authenticated;

-- Keep existing stage values and extend validation in the existing atomic mock RPC.
alter table public.mock_tests drop constraint if exists mock_tests_stage_check;
alter table public.mock_tests add constraint mock_tests_stage_check check(stage in ('prelims','mains','sectional','full_length'));
do $$ declare definition text;
begin
  select pg_get_functiondef(p.oid) into strict definition from pg_proc p where pronamespace='public'::regnamespace and proname='save_mock_test';
  execute replace(definition, '(''prelims'', ''mains'')','(''prelims'', ''mains'', ''sectional'', ''full_length'')');
end $$;
