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
