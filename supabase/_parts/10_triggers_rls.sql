-- ----------------------------------------------------------------------------
-- 13. Triggers
-- ----------------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

drop trigger if exists tasks_validate_links on public.tasks;
create trigger tasks_validate_links
  before insert or update of daily_plan_id, user_id, scheduled_date, original_task_id on public.tasks
  for each row execute function public.validate_task_links();

drop trigger if exists timetable_items_prevent_overlap on public.timetable_items;
create trigger timetable_items_prevent_overlap
  before insert or update of template_id, start_time, end_time on public.timetable_items
  for each row execute function public.prevent_timetable_overlap();

drop trigger if exists study_sessions_validate_task on public.study_sessions;
create trigger study_sessions_validate_task
  before insert or update of task_id, user_id on public.study_sessions
  for each row execute function public.validate_task_reference();

drop trigger if exists timer_state_validate_task on public.timer_state;
create trigger timer_state_validate_task
  before insert or update of task_id, user_id on public.timer_state
  for each row execute function public.validate_task_reference();

drop trigger if exists revisions_validate_task on public.revisions;
create trigger revisions_validate_task
  before insert or update of task_id, user_id on public.revisions
  for each row execute function public.validate_task_reference();

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'user_settings', 'subjects', 'topics', 'timetable_templates',
    'timetable_items', 'day_overrides', 'daily_plans', 'tasks', 'timer_state',
    'mock_tests', 'mock_sections', 'revisions'
  ] loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function public.set_updated_at()',
      t
    );
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 14. Row Level Security
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated using (auth.uid() = id);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated with check (auth.uid() = id);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);

do $$
declare
  t text;
begin
  foreach t in array array[
    'user_settings', 'subjects', 'topics', 'timetable_templates', 'timetable_items',
    'day_overrides', 'daily_plans', 'tasks', 'task_status_history', 'study_sessions',
    'timer_state', 'mock_tests', 'mock_sections', 'revisions'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)',
      t || '_select_own', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
    execute format(
      'create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)',
      t || '_insert_own', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
    execute format(
      'create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
      t || '_update_own', t
    );
    execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
    execute format(
      'create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)',
      t || '_delete_own', t
    );
  end loop;
end $$;

-- ----------------------------------------------------------------------------
-- 15. API privileges
-- ----------------------------------------------------------------------------
revoke all on table
  public.profiles, public.user_settings, public.subjects, public.topics,
  public.timetable_templates, public.timetable_items, public.day_overrides,
  public.daily_plans, public.tasks, public.task_status_history,
  public.study_sessions, public.timer_state, public.mock_tests,
  public.mock_sections, public.revisions
from anon;

grant select, insert, update, delete on table
  public.profiles, public.user_settings, public.subjects, public.topics,
  public.timetable_templates, public.timetable_items, public.day_overrides,
  public.daily_plans, public.tasks, public.task_status_history,
  public.study_sessions, public.timer_state, public.mock_tests,
  public.mock_sections, public.revisions
to authenticated;

-- Internal and trigger functions are not callable by API roles.
revoke all on function public._seed_user_defaults(uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.validate_task_links() from public, anon, authenticated;
revoke all on function public.validate_task_reference() from public, anon, authenticated;
revoke all on function public.prevent_timetable_overlap() from public, anon, authenticated;

-- RPCs available to signed-in users only.
revoke all on function public.initialize_user() from public, anon;
revoke all on function public.ensure_daily_plan(date) from public, anon;
revoke all on function public.set_day_override(date, boolean, uuid, text) from public, anon;
revoke all on function public.apply_task_update(uuid, jsonb, integer, uuid) from public, anon;
revoke all on function public.reschedule_task(uuid, date, uuid) from public, anon;
revoke all on function public.reorder_timetable_item(uuid, text) from public, anon;
revoke all on function public.timer_event(text, text, text, uuid, integer, uuid, timestamptz) from public, anon;
revoke all on function public.save_mock_test(jsonb, jsonb, uuid) from public, anon;
revoke all on function public.export_backup() from public, anon;
revoke all on function public.import_backup(jsonb, text) from public, anon;
revoke all on function public.import_legacy_records(jsonb) from public, anon;
revoke all on function public.get_study_streak() from public, anon;

grant execute on function public.initialize_user() to authenticated;
grant execute on function public.ensure_daily_plan(date) to authenticated;
grant execute on function public.set_day_override(date, boolean, uuid, text) to authenticated;
grant execute on function public.apply_task_update(uuid, jsonb, integer, uuid) to authenticated;
grant execute on function public.reschedule_task(uuid, date, uuid) to authenticated;
grant execute on function public.reorder_timetable_item(uuid, text) to authenticated;
grant execute on function public.timer_event(text, text, text, uuid, integer, uuid, timestamptz) to authenticated;
grant execute on function public.save_mock_test(jsonb, jsonb, uuid) to authenticated;
grant execute on function public.export_backup() to authenticated;
grant execute on function public.import_backup(jsonb, text) to authenticated;
grant execute on function public.import_legacy_records(jsonb) to authenticated;
grant execute on function public.get_study_streak() to authenticated;

-- ----------------------------------------------------------------------------
-- 16. Realtime (selective: current tasks, timer state and recent mocks only)
-- ----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['tasks', 'timer_state', 'mock_tests'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

alter table public.tasks replica identity full;
alter table public.timer_state replica identity full;
alter table public.mock_tests replica identity full;
