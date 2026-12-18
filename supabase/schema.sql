-- ============================================================================
-- BankPrep 2.0 - complete PostgreSQL schema for Supabase
-- ============================================================================
-- Run this file once in Supabase Dashboard -> SQL Editor on a new project.
-- It is idempotent where practical and contains no destructive DROP TABLE.
-- All personal rows are protected by Row Level Security (auth.uid() = user_id).
-- Times are stored as timestamptz; study dates are local dates in Asia/Kolkata.
-- ============================================================================

-- gen_random_uuid() is built into PostgreSQL 13+; no extension is required.

-- ----------------------------------------------------------------------------
-- 1. Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.task_status as enum (
    'not_started', 'in_progress', 'completed', 'partial',
    'pending', 'not_done', 'slept', 'skipped'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.topic_status as enum (
    'not_started', 'learning', 'practicing', 'completed', 'needs_revision'
  );
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.timer_mode as enum ('stopwatch', 'countdown', 'pomodoro');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.timer_status as enum ('idle', 'running', 'paused');
exception when duplicate_object then null;
end $$;

-- ----------------------------------------------------------------------------
-- 2. Tables
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  timezone text not null default 'Asia/Kolkata',
  week_starts_on smallint not null default 1 check (week_starts_on between 0 and 6),
  pomodoro_focus_minutes integer not null default 25 check (pomodoro_focus_minutes between 1 and 180),
  pomodoro_short_break_minutes integer not null default 5 check (pomodoro_short_break_minutes between 1 and 60),
  pomodoro_long_break_minutes integer not null default 15 check (pomodoro_long_break_minutes between 1 and 120),
  default_mock_duration_minutes integer not null default 60 check (default_mock_duration_minutes between 10 and 240),
  default_analysis_minutes integer not null default 90 check (default_analysis_minutes between 5 and 240),
  notifications_enabled boolean not null default false,
  notify_before_minutes integer not null default 10 check (notify_before_minutes between 0 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null,
  name text not null,
  short_name text,
  icon text,
  color text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, slug),
  unique (id, user_id)
);

create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  subject_id uuid not null,
  name text not null,
  status public.topic_status not null default 'not_started',
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_id, name),
  unique (id, user_id),
  constraint topics_subject_owner_fk foreign key (subject_id, user_id)
    references public.subjects(id, user_id) on delete cascade
);

create table if not exists public.timetable_templates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  is_weekend boolean not null default false,
  is_active boolean not null default true,
  valid_from date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, day_of_week),
  unique (id, user_id)
);

create table if not exists public.timetable_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  template_id uuid not null,
  subject_id uuid,
  activity_name text not null check (length(btrim(activity_name)) > 0),
  start_time time not null,
  end_time time not null,
  planned_minutes integer not null check (planned_minutes between 1 and 1440),
  sort_order integer not null default 0,
  is_break boolean not null default false,
  topic_key text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint timetable_items_time_check check (end_time > start_time),
  constraint timetable_items_duration_check check (
    planned_minutes = (extract(epoch from (end_time - start_time)) / 60)::integer
  ),
  constraint timetable_items_template_owner_fk foreign key (template_id, user_id)
    references public.timetable_templates(id, user_id) on delete cascade,
  constraint timetable_items_subject_owner_fk foreign key (subject_id, user_id)
    references public.subjects(id, user_id)
);

create table if not exists public.day_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  override_date date not null,
  is_rest_day boolean not null default false,
  template_id uuid,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, override_date),
  unique (id, user_id),
  constraint day_overrides_template_owner_fk foreign key (template_id, user_id)
    references public.timetable_templates(id, user_id)
);

create table if not exists public.daily_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_date date not null,
  template_id uuid,
  is_rest_day boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, plan_date),
  unique (id, user_id),
  constraint daily_plans_template_owner_fk foreign key (template_id, user_id)
    references public.timetable_templates(id, user_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  daily_plan_id uuid not null,
  subject_id uuid,
  topic_id uuid,
  activity_name text not null check (length(btrim(activity_name)) > 0),
  scheduled_date date not null,
  scheduled_start time not null,
  scheduled_end time not null,
  planned_minutes integer not null check (planned_minutes between 1 and 1440),
  actual_minutes integer not null default 0 check (actual_minutes between 0 and 1440),
  status public.task_status not null default 'not_started',
  completion_percentage smallint not null default 0 check (completion_percentage between 0 and 100),
  missed_reason text check (
    missed_reason is null or missed_reason in (
      'slept', 'tired', 'distracted', 'personal_work',
      'coaching', 'health', 'insufficient_time', 'other'
    )
  ),
  notes text,
  attempted_questions integer not null default 0 check (attempted_questions >= 0),
  correct_answers integer not null default 0 check (correct_answers >= 0),
  incorrect_answers integer not null default 0 check (incorrect_answers >= 0),
  original_task_id uuid references public.tasks(id) on delete set null,
  topic_key text,
  is_break boolean not null default false,
  version integer not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint tasks_time_check check (scheduled_end > scheduled_start),
  constraint tasks_completion_check check (
    (status = 'completed' and completion_percentage = 100)
    or (status <> 'completed' and completion_percentage between 0 and 99)
  ),
  constraint tasks_plan_owner_fk foreign key (daily_plan_id, user_id)
    references public.daily_plans(id, user_id) on delete cascade,
  constraint tasks_subject_owner_fk foreign key (subject_id, user_id)
    references public.subjects(id, user_id),
  constraint tasks_topic_owner_fk foreign key (topic_id, user_id)
    references public.topics(id, user_id)
);

-- One continuation of a root task per target date. This prevents duplicates
-- when the same pending task is moved twice or retried from two devices.
create unique index if not exists tasks_one_continuation_per_root_date
  on public.tasks (original_task_id, scheduled_date)
  where original_task_id is not null;

create table if not exists public.task_status_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid not null,
  from_status public.task_status,
  to_status public.task_status not null,
  completion_percentage smallint check (completion_percentage between 0 and 100),
  missed_reason text,
  note text,
  operation_id uuid,
  created_at timestamptz not null default now(),
  constraint task_history_task_owner_fk foreign key (task_id, user_id)
    references public.tasks(id, user_id) on delete cascade
);

create unique index if not exists task_history_operation_unique
  on public.task_status_history (user_id, operation_id)
  where operation_id is not null;

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  mode public.timer_mode not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null check (duration_seconds between 1 and 86400),
  operation_id uuid,
  note text,
  created_at timestamptz not null default now(),
  constraint study_sessions_time_check check (ended_at >= started_at)
);

create unique index if not exists study_sessions_operation_unique
  on public.study_sessions (user_id, operation_id)
  where operation_id is not null;

create table if not exists public.timer_state (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  mode public.timer_mode not null default 'stopwatch',
  phase text not null default 'focus' check (phase in ('focus', 'short_break', 'long_break')),
  status public.timer_status not null default 'idle',
  task_id uuid references public.tasks(id) on delete set null,
  started_at timestamptz,
  segment_started_at timestamptz,
  accumulated_seconds integer not null default 0 check (accumulated_seconds between 0 and 86400),
  target_seconds integer not null default 0 check (target_seconds between 0 and 86400),
  cycle_count integer not null default 0 check (cycle_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.mock_tests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  test_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  name text not null check (length(btrim(name)) > 0),
  exam_type text not null,
  stage text not null check (stage in ('prelims', 'mains')),
  platform text not null default 'Guidely',
  total_score numeric(8, 2) not null,
  max_marks numeric(8, 2) not null check (max_marks > 0),
  duration_minutes integer not null check (duration_minutes between 1 and 600),
  percentile numeric(5, 2) check (percentile is null or percentile between 0 and 100),
  rank integer check (rank is null or rank > 0),
  cutoff numeric(8, 2),
  analysis_checklist jsonb not null default '{}'::jsonb,
  mistake_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, test_date, name),
  unique (id, user_id)
);

create table if not exists public.mock_sections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mock_test_id uuid not null,
  name text not null check (length(btrim(name)) > 0),
  sort_order integer not null default 0,
  max_marks numeric(8, 2) check (max_marks is null or max_marks >= 0),
  score numeric(8, 2),
  total_questions integer not null default 0 check (total_questions >= 0),
  attempted_questions integer not null default 0 check (attempted_questions >= 0),
  correct_answers integer not null default 0 check (correct_answers >= 0),
  incorrect_answers integer not null default 0 check (incorrect_answers >= 0),
  unattempted_questions integer generated always as (total_questions - attempted_questions) stored,
  time_minutes numeric(6, 1) check (time_minutes is null or time_minutes >= 0),
  marks_per_correct numeric(5, 2) not null default 1 check (marks_per_correct >= 0),
  negative_marking numeric(5, 2) not null default 0.25 check (negative_marking >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint mock_sections_counts_check check (
    attempted_questions <= total_questions
    and correct_answers + incorrect_answers = attempted_questions
  ),
  constraint mock_sections_mock_owner_fk foreign key (mock_test_id, user_id)
    references public.mock_tests(id, user_id) on delete cascade
);

create table if not exists public.revisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  subject_id uuid,
  topic_id uuid,
  title text not null check (length(btrim(title)) > 0),
  revision_date date not null,
  status text not null default 'pending' check (status in ('pending', 'done', 'skipped')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  constraint revisions_subject_owner_fk foreign key (subject_id, user_id)
    references public.subjects(id, user_id),
  constraint revisions_topic_owner_fk foreign key (topic_id, user_id)
    references public.topics(id, user_id)
);

-- ----------------------------------------------------------------------------
-- 3. Indexes
-- ----------------------------------------------------------------------------
create index if not exists subjects_user_idx on public.subjects (user_id, sort_order);
create index if not exists topics_user_subject_idx on public.topics (user_id, subject_id, sort_order);
create index if not exists timetable_templates_user_day_idx on public.timetable_templates (user_id, day_of_week);
create index if not exists timetable_items_template_order_idx on public.timetable_items (template_id, sort_order, start_time);
create index if not exists day_overrides_user_date_idx on public.day_overrides (user_id, override_date);
create index if not exists daily_plans_user_date_idx on public.daily_plans (user_id, plan_date);
create index if not exists tasks_user_date_idx on public.tasks (user_id, scheduled_date, scheduled_start);
create index if not exists tasks_plan_idx on public.tasks (daily_plan_id, scheduled_start);
create index if not exists tasks_user_status_idx on public.tasks (user_id, status);
create index if not exists tasks_user_topic_idx on public.tasks (user_id, topic_id);
create index if not exists task_history_task_created_idx on public.task_status_history (task_id, created_at desc);
create index if not exists task_history_user_created_idx on public.task_status_history (user_id, created_at desc);
create index if not exists study_sessions_user_ended_idx on public.study_sessions (user_id, ended_at desc);
create index if not exists study_sessions_task_idx on public.study_sessions (task_id);
create index if not exists mock_tests_user_date_idx on public.mock_tests (user_id, test_date desc);
create index if not exists mock_sections_mock_idx on public.mock_sections (mock_test_id, sort_order);
create index if not exists revisions_user_date_idx on public.revisions (user_id, revision_date, status);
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
-- ----------------------------------------------------------------------------
-- 5. Default data and first-run initialization
-- ----------------------------------------------------------------------------
-- Internal function. It is NOT executable by API roles. It never overwrites
-- existing rows: every insert is ON CONFLICT DO NOTHING or runs only when a
-- template has no items yet.
create or replace function public._seed_user_defaults(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_day integer;
  v_template_id uuid;
  v_mock integer;
  v_analysis integer;
begin
  if p_user_id is null then
    raise exception 'user_id_required' using errcode = '22004';
  end if;

  select coalesce(default_mock_duration_minutes, 60), coalesce(default_analysis_minutes, 90)
    into v_mock, v_analysis
  from public.user_settings where user_id = p_user_id;
  if v_mock is null then
    v_mock := 60;
    v_analysis := 90;
  end if;

  -- Subjects
  insert into public.subjects (user_id, slug, name, short_name, color, sort_order) values
    (p_user_id, 'maths', 'Quantitative Aptitude', 'Maths', '#8B7CF6', 1),
    (p_user_id, 'calculation', 'Calculation', 'Calc', '#38BDF8', 2),
    (p_user_id, 'data_interpretation', 'Data Interpretation', 'DI', '#2DD4BF', 3),
    (p_user_id, 'reasoning', 'Reasoning', 'Reasoning', '#FBBF24', 4),
    (p_user_id, 'english', 'English', 'English', '#FB7185', 5),
    (p_user_id, 'general_awareness', 'General Awareness', 'GA', '#A78BFA', 6)
  on conflict (user_id, slug) do nothing;

  -- Topics. Reasoning is marked completed and English as learning to match the
  -- stated starting point. Maths, Calculation, DI and GA start fresh.
  insert into public.topics (user_id, subject_id, name, status, sort_order)
  select p_user_id, s.id, d.name, d.status::public.topic_status, d.ord
  from (values
    ('maths', 'Number System', 'not_started', 1),
    ('maths', 'Percentage', 'not_started', 2),
    ('maths', 'Ratio and Proportion', 'not_started', 3),
    ('maths', 'Average', 'not_started', 4),
    ('maths', 'Profit and Loss', 'not_started', 5),
    ('maths', 'Discount', 'not_started', 6),
    ('maths', 'Simple Interest', 'not_started', 7),
    ('maths', 'Compound Interest', 'not_started', 8),
    ('maths', 'Time and Work', 'not_started', 9),
    ('maths', 'Pipes and Cisterns', 'not_started', 10),
    ('maths', 'Time, Speed and Distance', 'not_started', 11),
    ('maths', 'Trains', 'not_started', 12),
    ('maths', 'Boats and Streams', 'not_started', 13),
    ('maths', 'Partnership', 'not_started', 14),
    ('maths', 'Ages', 'not_started', 15),
    ('maths', 'Mixture and Alligation', 'not_started', 16),
    ('maths', 'Mensuration', 'not_started', 17),
    ('maths', 'Probability', 'not_started', 18),
    ('maths', 'Permutation and Combination', 'not_started', 19),
    ('maths', 'Quadratic Equations', 'not_started', 20),
    ('maths', 'Number Series', 'not_started', 21),
    ('maths', 'Quantity Comparison', 'not_started', 22),
    ('reasoning', 'Puzzles', 'completed', 1),
    ('reasoning', 'Seating Arrangement', 'completed', 2),
    ('reasoning', 'Syllogism', 'completed', 3),
    ('reasoning', 'Inequality', 'completed', 4),
    ('reasoning', 'Blood Relations', 'completed', 5),
    ('reasoning', 'Direction and Distance', 'completed', 6),
    ('reasoning', 'Coding-Decoding', 'completed', 7),
    ('reasoning', 'Order and Ranking', 'completed', 8),
    ('reasoning', 'Alphanumeric Series', 'completed', 9),
    ('reasoning', 'Input-Output', 'completed', 10),
    ('reasoning', 'Data Sufficiency', 'completed', 11),
    ('reasoning', 'Logical Reasoning', 'completed', 12),
    ('english', 'Grammar', 'learning', 1),
    ('english', 'Vocabulary', 'learning', 2),
    ('english', 'Reading', 'learning', 3),
    ('english', 'Reading Comprehension Concepts', 'learning', 4),
    ('english', 'Error Detection Concepts', 'learning', 5),
    ('english', 'Sentence Improvement', 'learning', 6),
    ('english', 'Editorial Reading', 'learning', 7),
    ('english', 'Revision', 'learning', 8),
    ('data_interpretation', 'Table DI', 'not_started', 1),
    ('data_interpretation', 'Bar Graph DI', 'not_started', 2),
    ('data_interpretation', 'Line Graph DI', 'not_started', 3),
    ('data_interpretation', 'Pie Chart DI', 'not_started', 4),
    ('data_interpretation', 'Caselet DI', 'not_started', 5),
    ('data_interpretation', 'Mixed DI', 'not_started', 6),
    ('data_interpretation', 'Missing DI', 'not_started', 7),
    ('data_interpretation', 'Arithmetic DI', 'not_started', 8),
    ('calculation', 'Multiplication Tables 1-20', 'not_started', 1),
    ('calculation', 'Squares 1-40', 'not_started', 2),
    ('calculation', 'Cubes 1-30', 'not_started', 3),
    ('calculation', 'Square Roots', 'not_started', 4),
    ('calculation', 'Cube Roots', 'not_started', 5),
    ('calculation', 'Fraction to Percentage', 'not_started', 6),
    ('calculation', 'Percentage to Fraction', 'not_started', 7),
    ('calculation', 'Mental Multiplication', 'not_started', 8),
    ('calculation', 'Mental Division', 'not_started', 9),
    ('calculation', 'Addition and Subtraction', 'not_started', 10),
    ('calculation', 'Important Formulas', 'not_started', 11),
    ('calculation', 'Speed Mathematics', 'not_started', 12),
    ('general_awareness', 'Daily Current Affairs', 'not_started', 1),
    ('general_awareness', 'Banking Awareness', 'not_started', 2),
    ('general_awareness', 'Financial Awareness', 'not_started', 3),
    ('general_awareness', 'Economic Awareness', 'not_started', 4),
    ('general_awareness', 'RBI and Banking Updates', 'not_started', 5),
    ('general_awareness', 'Government Schemes', 'not_started', 6),
    ('general_awareness', 'Static GK', 'not_started', 7)
  ) as d(slug, name, status, ord)
  join public.subjects s on s.user_id = p_user_id and s.slug = d.slug
  on conflict (subject_id, name) do nothing;

  -- One editable template for each day of the week (0 = Sunday, 6 = Saturday).
  for v_day in 0..6 loop
    insert into public.timetable_templates (user_id, name, day_of_week, is_weekend, is_active)
    values (
      p_user_id,
      case v_day
        when 0 then 'Sunday' when 1 then 'Monday' when 2 then 'Tuesday'
        when 3 then 'Wednesday' when 4 then 'Thursday' when 5 then 'Friday'
        else 'Saturday'
      end,
      v_day,
      v_day in (0, 6),
      true
    )
    on conflict (user_id, day_of_week) do nothing;

    select id into v_template_id
    from public.timetable_templates
    where user_id = p_user_id and day_of_week = v_day;

    if not exists (
      select 1 from public.timetable_items where template_id = v_template_id
    ) then
      if v_day between 1 and 5 then
        insert into public.timetable_items
          (user_id, template_id, subject_id, activity_name, start_time, end_time, planned_minutes, sort_order, is_break, topic_key)
        values
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Calculation and formula practice', time '12:30', time '12:50', 20, 1, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Simplification and approximation', time '12:50', time '13:15', 25, 2, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Maths concept learning', time '13:15', time '14:15', 60, 3, false, 'maths_focus'),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'maths'), 'Maths question practice', time '14:15', time '15:15', 60, 4, false, 'maths_focus'),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'data_interpretation'), 'Data Interpretation', time '15:15', time '16:00', 45, 5, false, null),
          (p_user_id, v_template_id, null, 'Walking break', time '16:00', time '16:30', 30, 6, true, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'reasoning'), 'Reasoning practice', time '16:30', time '17:30', 60, 7, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'english'), 'English learning', time '17:30', time '18:30', 60, 8, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'english'), 'Vocabulary and English revision', time '18:30', time '19:00', 30, 9, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'general_awareness'), 'General and Banking Awareness', time '19:00', time '20:00', 60, 10, false, null),
          (p_user_id, v_template_id, null, 'Daily revision', time '20:00', time '20:30', 30, 11, false, null);
      else
        -- Weekend: no weekday-only Maths, DI, English or GA sessions.
        insert into public.timetable_items
          (user_id, template_id, subject_id, activity_name, start_time, end_time, planned_minutes, sort_order, is_break, topic_key)
        values
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Calculation practice', time '12:30', time '12:50', 20, 1, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'calculation'), 'Simplification practice', time '12:50', time '13:15', 25, 2, false, null),
          (p_user_id, v_template_id, (select id from public.subjects where user_id = p_user_id and slug = 'reasoning'), 'Reasoning practice', time '13:15', time '14:15', 60, 3, false, null),
          (p_user_id, v_template_id, null, 'Full-length Guidely mock test', time '14:15', (time '14:15' + make_interval(mins => v_mock))::time, v_mock, 4, false, null),
          (p_user_id, v_template_id, null, 'Walking break (optional)', (time '14:15' + make_interval(mins => v_mock))::time, (time '14:15' + make_interval(mins => v_mock + 30))::time, 30, 5, true, null),
          (p_user_id, v_template_id, null, 'Detailed mock test analysis', (time '14:15' + make_interval(mins => v_mock + 30))::time, (time '14:15' + make_interval(mins => v_mock + 30 + v_analysis))::time, v_analysis, 6, false, null),
          (p_user_id, v_template_id, null, 'Wrong-question revision', (time '14:15' + make_interval(mins => v_mock + 30 + v_analysis))::time, (time '14:15' + make_interval(mins => v_mock + 90 + v_analysis))::time, 60, 7, false, null);
      end if;
    end if;
  end loop;
end;
$$;

-- Public RPC called after login (and on first load). Safe to call many times.
create or replace function public.initialize_user()
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  select email into v_email from auth.users where id = v_uid;

  insert into public.profiles (id, email)
  values (v_uid, v_email)
  on conflict (id) do update
    set email = coalesce(public.profiles.email, excluded.email);

  insert into public.user_settings (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  perform public._seed_user_defaults(v_uid);

  return jsonb_build_object('ok', true, 'user_id', v_uid);
end;
$$;

-- Auth trigger. Creates the profile, settings and first-run study data once.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))
  )
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  perform public._seed_user_defaults(new.id);
  return new;
end;
$$;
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
-- ----------------------------------------------------------------------------
-- 7. Task status updates and pending-task rescheduling
-- ----------------------------------------------------------------------------
-- Applies a partial update with optimistic concurrency and idempotency.
-- p_patch may contain: status, completion_percentage, missed_reason, notes,
-- actual_minutes, attempted_questions, correct_answers, incorrect_answers,
-- topic_id. Returns the updated task as JSON.
create or replace function public.apply_task_update(
  p_task_id uuid,
  p_patch jsonb,
  p_expected_version integer default null,
  p_operation_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_task public.tasks%rowtype;
  v_status public.task_status;
  v_from_status public.task_status;
  v_completion integer;
  v_reason text;
  v_notes text;
  v_actual integer;
  v_attempted integer;
  v_correct integer;
  v_incorrect integer;
  v_topic_id uuid;
  v_patch jsonb := coalesce(p_patch, '{}'::jsonb);
  v_reason_values text[] := array[
    'slept', 'tired', 'distracted', 'personal_work',
    'coaching', 'health', 'insufficient_time', 'other'
  ];
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  if p_operation_id is not null then
    select t.* into v_task
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      return to_jsonb(v_task);
    end if;
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;

  -- Check again after the row lock: a retry may have completed while waiting.
  if p_operation_id is not null then
    select t.* into v_task
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      return to_jsonb(v_task);
    end if;
  end if;

  select * into v_task
  from public.tasks
  where id = p_task_id and user_id = v_uid;
  if p_expected_version is not null and v_task.version <> p_expected_version then
    raise exception 'version_conflict' using errcode = '40001';
  end if;

  v_from_status := v_task.status;
  v_status := coalesce(nullif(v_patch ->> 'status', '')::public.task_status, v_task.status);

  -- Completion rules: completed is always 100%. Partial needs 1-99%. Other
  -- statuses keep previously recorded partial credit. not_started resets to 0.
  if v_status = 'completed' then
    v_completion := 100;
  elsif v_patch ? 'completion_percentage' and nullif(v_patch ->> 'completion_percentage', '') is not null then
    v_completion := (v_patch ->> 'completion_percentage')::integer;
    if v_completion < 0 or v_completion > 100 then
      raise exception 'invalid_completion_percentage' using errcode = '22003';
    end if;
    if v_completion = 100 then
      raise exception 'completion_requires_completed_status' using errcode = '23514';
    end if;
  elsif v_status = 'not_started' then
    v_completion := 0;
  else
    v_completion := v_task.completion_percentage;
  end if;

  if v_status = 'partial' and v_completion < 1 then
    raise exception 'partial_requires_percentage' using errcode = '23514';
  end if;

  v_actual := coalesce(nullif(v_patch ->> 'actual_minutes', '')::integer, v_task.actual_minutes);
  if v_actual < 0 or v_actual > 1440 then
    raise exception 'invalid_actual_minutes' using errcode = '22003';
  end if;

  v_attempted := coalesce(nullif(v_patch ->> 'attempted_questions', '')::integer, v_task.attempted_questions);
  v_correct := coalesce(nullif(v_patch ->> 'correct_answers', '')::integer, v_task.correct_answers);
  v_incorrect := coalesce(nullif(v_patch ->> 'incorrect_answers', '')::integer, v_task.incorrect_answers);
  if v_attempted < 0 or v_correct < 0 or v_incorrect < 0 then
    raise exception 'invalid_question_counts' using errcode = '22003';
  end if;

  v_notes := case when v_patch ? 'notes' then nullif(btrim(coalesce(v_patch ->> 'notes', '')), '') else v_task.notes end;

  -- Missed reason. Slept / Overslept always records the reason as slept.
  if v_status = 'slept' then
    v_reason := 'slept';
  elsif v_status in ('pending', 'not_done', 'skipped') then
    if v_patch ? 'missed_reason' then
      v_reason := nullif(btrim(coalesce(v_patch ->> 'missed_reason', '')), '');
    else
      v_reason := v_task.missed_reason;
    end if;
  else
    v_reason := null;
  end if;
  if v_reason is not null and not (v_reason = any(v_reason_values)) then
    raise exception 'invalid_missed_reason' using errcode = '22023';
  end if;

  if v_patch ? 'topic_id' then
    v_topic_id := nullif(v_patch ->> 'topic_id', '')::uuid;
    if v_topic_id is not null and not exists (
      select 1 from public.topics tp
      where tp.id = v_topic_id and tp.user_id = v_uid
        and (v_task.subject_id is null or tp.subject_id = v_task.subject_id)
    ) then
      raise exception 'topic_not_found' using errcode = 'P0002';
    end if;
  else
    v_topic_id := v_task.topic_id;
  end if;

  update public.tasks
  set status = v_status,
      completion_percentage = v_completion,
      missed_reason = v_reason,
      notes = v_notes,
      actual_minutes = v_actual,
      attempted_questions = v_attempted,
      correct_answers = v_correct,
      incorrect_answers = v_incorrect,
      topic_id = v_topic_id,
      version = version + 1,
      updated_at = now()
  where id = v_task.id and user_id = v_uid
  returning * into v_task;

  -- Maths concept learning and question practice share one topic per day.
  if v_patch ? 'topic_id' and v_task.topic_key is not null then
    update public.tasks
    set topic_id = v_task.topic_id, updated_at = now(), version = version + 1
    where user_id = v_uid
      and daily_plan_id = v_task.daily_plan_id
      and topic_key = v_task.topic_key
      and id <> v_task.id;
  end if;

  insert into public.task_status_history (
    user_id, task_id, from_status, to_status, completion_percentage,
    missed_reason, note, operation_id
  )
  values (
    v_uid, v_task.id, v_from_status, v_status, v_completion,
    v_reason, v_notes, p_operation_id
  )
  on conflict (user_id, operation_id) where operation_id is not null do nothing;

  return to_jsonb(v_task);
end;
$$;

-- Moves a pending/not-done task to a later date as a linked continuation.
-- The original task stays in history with any partial credit it already had.
-- The continuation starts at 0%, so completed work is never counted twice.
create or replace function public.reschedule_task(
  p_task_id uuid,
  p_target_date date,
  p_operation_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_orig public.tasks%rowtype;
  v_updated public.tasks%rowtype;
  v_cont public.tasks%rowtype;
  v_root uuid;
  v_plan_id uuid;
  v_plan public.daily_plans%rowtype;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_target_date is null then
    raise exception 'target_date_required' using errcode = '22004';
  end if;

  if p_operation_id is not null then
    select t.* into v_orig
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      v_root := coalesce(v_orig.original_task_id, v_orig.id);
      select * into v_cont from public.tasks
      where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
      select * into v_updated from public.tasks where id = v_orig.id and user_id = v_uid;
      return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
    end if;
  end if;

  select * into v_orig
  from public.tasks
  where id = p_task_id and user_id = v_uid
  for update;
  if not found then
    raise exception 'task_not_found' using errcode = 'P0002';
  end if;
  if v_orig.status = 'completed' then
    raise exception 'task_already_completed' using errcode = 'P0001';
  end if;
  if p_target_date <= v_orig.scheduled_date then
    raise exception 'target_date_must_be_later' using errcode = '22023';
  end if;

  v_root := coalesce(v_orig.original_task_id, v_orig.id);

  -- Re-check idempotency after the row lock.
  if p_operation_id is not null then
    select t.* into v_updated
    from public.task_status_history h
    join public.tasks t on t.id = h.task_id and t.user_id = h.user_id
    where h.user_id = v_uid and h.operation_id = p_operation_id
    limit 1;
    if found then
      select * into v_cont from public.tasks
      where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
      return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
    end if;
  end if;

  v_plan_id := public.ensure_daily_plan(p_target_date);
  select * into v_plan from public.daily_plans where id = v_plan_id and user_id = v_uid;
  if v_plan.is_rest_day then
    raise exception 'target_is_rest_day' using errcode = 'P0001';
  end if;

  select * into v_cont from public.tasks
  where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
  if not found then
    begin
      insert into public.tasks (
        user_id, daily_plan_id, subject_id, topic_id, activity_name, scheduled_date,
        scheduled_start, scheduled_end, planned_minutes, status, completion_percentage,
        is_break, topic_key, original_task_id
      )
      values (
        v_uid, v_plan_id, v_orig.subject_id, v_orig.topic_id, v_orig.activity_name, p_target_date,
        v_orig.scheduled_start, v_orig.scheduled_end, v_orig.planned_minutes, 'not_started', 0,
        v_orig.is_break, v_orig.topic_key, v_root
      )
      returning * into v_cont;
    exception when unique_violation then
      select * into v_cont from public.tasks
      where user_id = v_uid and original_task_id = v_root and scheduled_date = p_target_date;
    end;
  end if;

  -- Keep partial credit and any missed reason on the original row. Never mark it
  -- completed. The continuation starts fresh at 0%.
  update public.tasks
  set status = 'pending', version = version + 1, updated_at = now()
  where id = v_orig.id and user_id = v_uid
  returning * into v_updated;

  insert into public.task_status_history (
    user_id, task_id, from_status, to_status, completion_percentage,
    missed_reason, note, operation_id
  )
  values (
    v_uid, v_updated.id, v_orig.status, 'pending', v_updated.completion_percentage,
    v_updated.missed_reason, 'Moved to ' || p_target_date::text, p_operation_id
  )
  on conflict (user_id, operation_id) where operation_id is not null do nothing;

  return jsonb_build_object('original', to_jsonb(v_updated), 'continuation', to_jsonb(v_cont));
end;
$$;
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
-- ----------------------------------------------------------------------------
-- 9. Mock tests (atomic save of a test and all of its sections)
-- ----------------------------------------------------------------------------
create or replace function public.save_mock_test(
  p_mock jsonb,
  p_sections jsonb,
  p_mock_id uuid default null
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_mock public.mock_tests%rowtype;
  v_section jsonb;
  v_ord integer := 0;
  v_score numeric;
  v_mpc numeric;
  v_neg numeric;
  v_attempted integer;
  v_correct integer;
  v_incorrect integer;
  v_total integer;
  v_time numeric;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_mock is null or jsonb_typeof(p_mock) <> 'object' then
    raise exception 'mock_payload_required' using errcode = '22004';
  end if;

  if nullif(btrim(coalesce(p_mock ->> 'name', '')), '') is null then
    raise exception 'mock_name_required' using errcode = '22004';
  end if;
  if nullif(btrim(coalesce(p_mock ->> 'exam_type', '')), '') is null then
    raise exception 'exam_type_required' using errcode = '22004';
  end if;
  if coalesce(p_mock ->> 'stage', '') not in ('prelims', 'mains') then
    raise exception 'invalid_stage' using errcode = '22023';
  end if;
  if (p_mock ->> 'max_marks')::numeric <= 0 then
    raise exception 'max_marks_must_be_positive' using errcode = '22023';
  end if;
  if p_mock ->> 'total_score' is null or p_mock ->> 'total_score' = '' then
    raise exception 'total_score_required' using errcode = '22004';
  end if;

  begin
    if p_mock_id is null then
      insert into public.mock_tests (
        user_id, test_date, name, exam_type, stage, platform, total_score, max_marks,
        duration_minutes, percentile, rank, cutoff, analysis_checklist, mistake_notes
      )
      values (
        v_uid,
        coalesce(nullif(p_mock ->> 'test_date', '')::date, (now() at time zone 'Asia/Kolkata')::date),
        btrim(p_mock ->> 'name'),
        btrim(p_mock ->> 'exam_type'),
        p_mock ->> 'stage',
        coalesce(nullif(btrim(coalesce(p_mock ->> 'platform', '')), ''), 'Guidely'),
        (p_mock ->> 'total_score')::numeric,
        (p_mock ->> 'max_marks')::numeric,
        (p_mock ->> 'duration_minutes')::integer,
        nullif(p_mock ->> 'percentile', '')::numeric,
        nullif(p_mock ->> 'rank', '')::integer,
        nullif(p_mock ->> 'cutoff', '')::numeric,
        coalesce(p_mock -> 'analysis_checklist', '{}'::jsonb),
        nullif(btrim(coalesce(p_mock ->> 'mistake_notes', '')), '')
      )
      returning * into v_mock;
    else
      update public.mock_tests
      set test_date = coalesce(nullif(p_mock ->> 'test_date', '')::date, test_date),
          name = btrim(p_mock ->> 'name'),
          exam_type = btrim(p_mock ->> 'exam_type'),
          stage = p_mock ->> 'stage',
          platform = coalesce(nullif(btrim(coalesce(p_mock ->> 'platform', '')), ''), 'Guidely'),
          total_score = (p_mock ->> 'total_score')::numeric,
          max_marks = (p_mock ->> 'max_marks')::numeric,
          duration_minutes = (p_mock ->> 'duration_minutes')::integer,
          percentile = nullif(p_mock ->> 'percentile', '')::numeric,
          rank = nullif(p_mock ->> 'rank', '')::integer,
          cutoff = nullif(p_mock ->> 'cutoff', '')::numeric,
          analysis_checklist = coalesce(p_mock -> 'analysis_checklist', '{}'::jsonb),
          mistake_notes = nullif(btrim(coalesce(p_mock ->> 'mistake_notes', '')), ''),
          updated_at = now()
      where id = p_mock_id and user_id = v_uid
      returning * into v_mock;
      if not found then
        raise exception 'mock_not_found' using errcode = 'P0002';
      end if;
    end if;
  exception when unique_violation then
    raise exception 'duplicate_mock'
      using errcode = '23505',
            hint = 'A mock with the same name and date already exists.';
  end;

  delete from public.mock_sections
  where mock_test_id = v_mock.id and user_id = v_uid;

  for v_section in
    select value from jsonb_array_elements(coalesce(p_sections, '[]'::jsonb))
  loop
    v_ord := v_ord + 1;
    if nullif(btrim(coalesce(v_section ->> 'name', '')), '') is null then
      raise exception 'section_name_required' using errcode = '22004';
    end if;

    v_total := coalesce(nullif(v_section ->> 'total_questions', '')::integer, 0);
    v_attempted := coalesce(nullif(v_section ->> 'attempted_questions', '')::integer, 0);
    v_correct := coalesce(nullif(v_section ->> 'correct_answers', '')::integer, 0);
    v_incorrect := coalesce(nullif(v_section ->> 'incorrect_answers', '')::integer, 0);
    v_mpc := coalesce(nullif(v_section ->> 'marks_per_correct', '')::numeric, 1);
    v_neg := coalesce(nullif(v_section ->> 'negative_marking', '')::numeric, 0.25);
    v_time := nullif(v_section ->> 'time_minutes', '')::numeric;

    if v_total < 0 or v_attempted < 0 or v_correct < 0 or v_incorrect < 0 then
      raise exception 'section_counts_negative' using errcode = '22003';
    end if;
    if v_attempted > v_total then
      raise exception 'attempted_exceeds_total' using errcode = '23514';
    end if;
    if v_correct + v_incorrect <> v_attempted then
      raise exception 'correct_plus_incorrect_must_equal_attempted' using errcode = '23514';
    end if;

    v_score := nullif(v_section ->> 'score', '')::numeric;
    if v_score is null then
      v_score := round(v_correct * v_mpc - v_incorrect * v_neg, 2);
    end if;

    insert into public.mock_sections (
      user_id, mock_test_id, name, sort_order, max_marks, score,
      total_questions, attempted_questions, correct_answers, incorrect_answers,
      time_minutes, marks_per_correct, negative_marking
    )
    values (
      v_uid, v_mock.id, btrim(v_section ->> 'name'), v_ord,
      nullif(v_section ->> 'max_marks', '')::numeric, v_score,
      v_total, v_attempted, v_correct, v_incorrect,
      v_time, v_mpc, v_neg
    );
  end loop;

  return jsonb_build_object('id', v_mock.id);
end;
$$;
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
-- ----------------------------------------------------------------------------
-- 10. Backup export
-- ----------------------------------------------------------------------------
create or replace function public.export_backup()
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_data jsonb;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;

  v_data := jsonb_build_object(
    'user_settings', (select to_jsonb(x) from public.user_settings x where x.user_id = v_uid),
    'subjects', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.subjects x where x.user_id = v_uid), '[]'::jsonb),
    'topics', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.topics x where x.user_id = v_uid), '[]'::jsonb),
    'timetable_templates', coalesce((select jsonb_agg(to_jsonb(x) order by x.day_of_week, x.id) from public.timetable_templates x where x.user_id = v_uid), '[]'::jsonb),
    'timetable_items', coalesce((select jsonb_agg(to_jsonb(x) order by x.template_id, x.sort_order, x.id) from public.timetable_items x where x.user_id = v_uid), '[]'::jsonb),
    'day_overrides', coalesce((select jsonb_agg(to_jsonb(x) order by x.override_date, x.id) from public.day_overrides x where x.user_id = v_uid), '[]'::jsonb),
    'daily_plans', coalesce((select jsonb_agg(to_jsonb(x) order by x.plan_date, x.id) from public.daily_plans x where x.user_id = v_uid), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(to_jsonb(x) order by x.scheduled_date, x.scheduled_start, x.id) from public.tasks x where x.user_id = v_uid), '[]'::jsonb),
    'task_status_history', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at, x.id) from public.task_status_history x where x.user_id = v_uid), '[]'::jsonb),
    'study_sessions', coalesce((select jsonb_agg(to_jsonb(x) order by x.started_at, x.id) from public.study_sessions x where x.user_id = v_uid), '[]'::jsonb),
    'mock_tests', coalesce((select jsonb_agg(to_jsonb(x) order by x.test_date, x.id) from public.mock_tests x where x.user_id = v_uid), '[]'::jsonb),
    'mock_sections', coalesce((select jsonb_agg(to_jsonb(x) order by x.mock_test_id, x.sort_order, x.id) from public.mock_sections x where x.user_id = v_uid), '[]'::jsonb),
    'revisions', coalesce((select jsonb_agg(to_jsonb(x) order by x.revision_date, x.id) from public.revisions x where x.user_id = v_uid), '[]'::jsonb)
  );

  return jsonb_build_object(
    'app', 'BankPrep 2.0',
    'version', 1,
    'exportedAt', now(),
    'data', v_data
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 11. Backup import (merge or replace, never silent overwrite)
-- ----------------------------------------------------------------------------
-- p_data is the "data" object from export_backup(). Rows are imported only for
-- the signed-in user. user_id values from another account are rejected.
create or replace function public.import_backup(
  p_data jsonb,
  p_mode text default 'merge'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_table text;
  v_bad boolean;
  v_total integer := 0;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated' using errcode = '28000';
  end if;
  if p_mode not in ('merge', 'replace') then
    raise exception 'invalid_import_mode' using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' then
    raise exception 'invalid_backup_data' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text));

  -- Validate shape and ownership before any write.
  foreach v_table in array array[
    'subjects', 'topics', 'timetable_templates', 'timetable_items', 'day_overrides',
    'daily_plans', 'tasks', 'task_status_history', 'study_sessions',
    'mock_tests', 'mock_sections', 'revisions'
  ] loop
    if p_data ? v_table and jsonb_typeof(p_data -> v_table) <> 'array' then
      raise exception 'invalid_backup_table' using errcode = '22023', hint = v_table;
    end if;
    execute 'select exists (
      select 1 from jsonb_array_elements(coalesce($1, ''[]''::jsonb)) e
      where e ? ''user_id'' and nullif(e ->> ''user_id'', '''') is not null
        and e ->> ''user_id'' <> $2
    )' into v_bad using p_data -> v_table, v_uid::text;
    if v_bad then
      raise exception 'backup_owner_mismatch'
        using errcode = '42501',
              hint = 'The backup contains records that belong to a different account.';
    end if;
  end loop;

  if p_data ? 'user_settings' and p_data -> 'user_settings' is not null then
    if jsonb_typeof(p_data -> 'user_settings') <> 'object' then
      raise exception 'invalid_backup_table' using errcode = '22023', hint = 'user_settings';
    end if;
    if nullif(p_data -> 'user_settings' ->> 'user_id', '') is not null
       and p_data -> 'user_settings' ->> 'user_id' <> v_uid::text then
      raise exception 'backup_owner_mismatch' using errcode = '42501';
    end if;
  end if;

  if p_mode = 'replace' then
    delete from public.revisions where user_id = v_uid;
    delete from public.mock_sections where user_id = v_uid;
    delete from public.mock_tests where user_id = v_uid;
    delete from public.study_sessions where user_id = v_uid;
    delete from public.task_status_history where user_id = v_uid;
    delete from public.tasks where user_id = v_uid;
    delete from public.daily_plans where user_id = v_uid;
    delete from public.day_overrides where user_id = v_uid;
    delete from public.timetable_items where user_id = v_uid;
    delete from public.timetable_templates where user_id = v_uid;
    delete from public.topics where user_id = v_uid;
    delete from public.subjects where user_id = v_uid;
    update public.timer_state
    set status = 'idle', task_id = null, phase = 'focus', started_at = null,
        segment_started_at = null, accumulated_seconds = 0, target_seconds = 0,
        updated_at = now()
    where user_id = v_uid;
  end if;

  insert into public.subjects
    (id, user_id, slug, name, short_name, icon, color, sort_order, is_active, created_at, updated_at)
  select r.id, v_uid, r.slug, r.name, r.short_name, r.icon, r.color,
         coalesce(r.sort_order, 0), coalesce(r.is_active, true),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.subjects, coalesce(p_data -> 'subjects', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.topics
    (id, user_id, subject_id, name, status, description, sort_order, created_at, updated_at)
  select r.id, v_uid, r.subject_id, r.name, coalesce(r.status, 'not_started'::public.topic_status),
         r.description, coalesce(r.sort_order, 0),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.topics, coalesce(p_data -> 'topics', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.timetable_templates
    (id, user_id, name, day_of_week, is_weekend, is_active, valid_from, created_at, updated_at)
  select r.id, v_uid, r.name, r.day_of_week, coalesce(r.is_weekend, false),
         coalesce(r.is_active, true), r.valid_from,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.timetable_templates, coalesce(p_data -> 'timetable_templates', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.timetable_items
    (id, user_id, template_id, subject_id, activity_name, start_time, end_time,
     planned_minutes, sort_order, is_break, topic_key, notes, created_at, updated_at)
  select r.id, v_uid, r.template_id, r.subject_id, r.activity_name, r.start_time, r.end_time,
         r.planned_minutes, coalesce(r.sort_order, 0), coalesce(r.is_break, false),
         r.topic_key, r.notes, coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.timetable_items, coalesce(p_data -> 'timetable_items', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.day_overrides
    (id, user_id, override_date, is_rest_day, template_id, note, created_at, updated_at)
  select r.id, v_uid, r.override_date, coalesce(r.is_rest_day, false), r.template_id, r.note,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.day_overrides, coalesce(p_data -> 'day_overrides', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.daily_plans
    (id, user_id, plan_date, template_id, is_rest_day, created_at, updated_at)
  select r.id, v_uid, r.plan_date, r.template_id, coalesce(r.is_rest_day, false),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.daily_plans, coalesce(p_data -> 'daily_plans', '[]'::jsonb)) r
  on conflict do nothing;

  -- original_task_id is restored after all tasks exist (self-reference order).
  insert into public.tasks
    (id, user_id, daily_plan_id, subject_id, topic_id, activity_name, scheduled_date,
     scheduled_start, scheduled_end, planned_minutes, actual_minutes, status,
     completion_percentage, missed_reason, notes, attempted_questions, correct_answers,
     incorrect_answers, original_task_id, topic_key, is_break, version, created_at, updated_at)
  select r.id, v_uid, r.daily_plan_id, r.subject_id, r.topic_id, r.activity_name, r.scheduled_date,
         r.scheduled_start, r.scheduled_end, r.planned_minutes, coalesce(r.actual_minutes, 0),
         coalesce(r.status, 'not_started'::public.task_status), coalesce(r.completion_percentage, 0),
         r.missed_reason, r.notes, coalesce(r.attempted_questions, 0), coalesce(r.correct_answers, 0),
         coalesce(r.incorrect_answers, 0), null::uuid, r.topic_key, coalesce(r.is_break, false),
         coalesce(r.version, 1), coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.tasks, coalesce(p_data -> 'tasks', '[]'::jsonb)) r
  on conflict do nothing;
  get diagnostics v_count = row_count;
  v_total := v_total + v_count;

  update public.tasks t
  set original_task_id = (e ->> 'original_task_id')::uuid
  from jsonb_array_elements(coalesce(p_data -> 'tasks', '[]'::jsonb)) e
  where t.user_id = v_uid
    and t.id = (e ->> 'id')::uuid
    and nullif(e ->> 'original_task_id', '') is not null
    and t.original_task_id is null
    and exists (
      select 1 from public.tasks parent
      where parent.id = (e ->> 'original_task_id')::uuid and parent.user_id = v_uid
    );

  insert into public.task_status_history
    (id, user_id, task_id, from_status, to_status, completion_percentage, missed_reason, note, operation_id, created_at)
  select r.id, v_uid, r.task_id, r.from_status, r.to_status, r.completion_percentage,
         r.missed_reason, r.note, r.operation_id, coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.task_status_history, coalesce(p_data -> 'task_status_history', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.study_sessions
    (id, user_id, task_id, mode, started_at, ended_at, duration_seconds, operation_id, note, created_at)
  select r.id, v_uid, r.task_id, r.mode, r.started_at, r.ended_at, r.duration_seconds,
         r.operation_id, r.note, coalesce(r.created_at, now())
  from jsonb_populate_recordset(null::public.study_sessions, coalesce(p_data -> 'study_sessions', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.mock_tests
    (id, user_id, test_date, name, exam_type, stage, platform, total_score, max_marks,
     duration_minutes, percentile, rank, cutoff, analysis_checklist, mistake_notes, created_at, updated_at)
  select r.id, v_uid, r.test_date, r.name, r.exam_type, r.stage, coalesce(r.platform, 'Guidely'),
         r.total_score, r.max_marks, r.duration_minutes, r.percentile, r.rank, r.cutoff,
         coalesce(r.analysis_checklist, '{}'::jsonb), r.mistake_notes,
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.mock_tests, coalesce(p_data -> 'mock_tests', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.mock_sections
    (id, user_id, mock_test_id, name, sort_order, max_marks, score, total_questions,
     attempted_questions, correct_answers, incorrect_answers, time_minutes,
     marks_per_correct, negative_marking, created_at, updated_at)
  select r.id, v_uid, r.mock_test_id, r.name, coalesce(r.sort_order, 0), r.max_marks, r.score,
         coalesce(r.total_questions, 0), coalesce(r.attempted_questions, 0),
         coalesce(r.correct_answers, 0), coalesce(r.incorrect_answers, 0), r.time_minutes,
         coalesce(r.marks_per_correct, 1), coalesce(r.negative_marking, 0.25),
         coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.mock_sections, coalesce(p_data -> 'mock_sections', '[]'::jsonb)) r
  on conflict do nothing;

  insert into public.revisions
    (id, user_id, task_id, subject_id, topic_id, title, revision_date, status, notes, created_at, updated_at)
  select r.id, v_uid, r.task_id, r.subject_id, r.topic_id, r.title, r.revision_date,
         coalesce(r.status, 'pending'), r.notes, coalesce(r.created_at, now()), coalesce(r.updated_at, now())
  from jsonb_populate_recordset(null::public.revisions, coalesce(p_data -> 'revisions', '[]'::jsonb)) r
  on conflict do nothing;

  -- Fill any missing defaults without touching imported rows.
  perform public._seed_user_defaults(v_uid);

  return jsonb_build_object('ok', true, 'mode', p_mode, 'tasks_inserted', v_total);
end;
$$;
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
