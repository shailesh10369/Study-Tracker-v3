// Domain types that mirror the PostgreSQL schema in supabase/schema.sql.
// The Supabase client is intentionally untyped at the PostgREST generic level;
// these row types are used by the data layer and UI.

export type TaskStatus =
  | 'not_started'
  | 'in_progress'
  | 'completed'
  | 'partial'
  | 'pending'
  | 'not_done'
  | 'slept'
  | 'distracted'
  | 'rescheduled'
  | 'skipped';

export const TASK_STATUSES: TaskStatus[] = [
  'not_started',
  'in_progress',
  'completed',
  'partial',
  'pending',
  'not_done',
  'slept',
  'distracted',
  'rescheduled',
  'skipped',
];

export type TopicStatus = 'not_started' | 'learning' | 'practicing' | 'completed' | 'needs_revision';
export const TOPIC_STATUSES: TopicStatus[] = [
  'not_started',
  'learning',
  'practicing',
  'completed',
  'needs_revision',
];

export type MissedReason =
  | 'slept'
  | 'tired'
  | 'distracted'
  | 'personal_work'
  | 'coaching'
  | 'health'
  | 'insufficient_time'
  | 'other';

export const MISSED_REASONS: { value: MissedReason; label: string }[] = [
  { value: 'slept', label: 'Slept' },
  { value: 'tired', label: 'Tired' },
  { value: 'distracted', label: 'Distracted' },
  { value: 'personal_work', label: 'Personal work' },
  { value: 'coaching', label: 'Coaching' },
  { value: 'health', label: 'Health' },
  { value: 'insufficient_time', label: 'Insufficient time' },
  { value: 'other', label: 'Other' },
];

export type TimerMode = 'stopwatch' | 'countdown' | 'pomodoro';
export type TimerPhase = 'focus' | 'short_break' | 'long_break';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type ThemePreference = 'dark' | 'light' | 'system';
export type MockStage = 'prelims' | 'mains' | 'sectional' | 'full_length';
export type RevisionStatus = 'pending' | 'done' | 'skipped';

export interface Profile {
  id: string;
  email: string | null;
  display_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserSettings {
  user_id: string;
  theme: ThemePreference;
  timezone: string;
  week_starts_on: number;
  pomodoro_focus_minutes: number;
  pomodoro_short_break_minutes: number;
  pomodoro_long_break_minutes: number;
  default_mock_duration_minutes: number;
  default_analysis_minutes: number;
  notifications_enabled: boolean;
  notify_before_minutes: number;
  created_at: string;
  updated_at: string;
}

export interface Subject {
  id: string;
  user_id: string;
  slug: string;
  name: string;
  short_name: string | null;
  icon: string | null;
  color: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Topic {
  id: string;
  user_id: string;
  subject_id: string;
  name: string;
  status: TopicStatus;
  description: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface TimetableTemplate {
  plan_name: string;
  archived: boolean;
  id: string;
  user_id: string;
  name: string;
  day_of_week: number;
  is_weekend: boolean;
  is_active: boolean;
  valid_from: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimetableItem {
  id: string;
  user_id: string;
  template_id: string;
  subject_id: string | null;
  activity_name: string;
  start_time: string;
  end_time: string;
  planned_minutes: number;
  sort_order: number;
  is_break: boolean;
  topic_key: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface TimetableTemplateWithItems extends TimetableTemplate {
  items: TimetableItem[];
}

export interface DayOverride {
  id: string;
  user_id: string;
  override_date: string;
  is_rest_day: boolean;
  template_id: string | null;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export interface DailyPlan {
  id: string;
  user_id: string;
  plan_date: string;
  template_id: string | null;
  is_rest_day: boolean;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  daily_plan_id: string;
  subject_id: string | null;
  topic_id: string | null;
  activity_name: string;
  scheduled_date: string;
  scheduled_start: string;
  scheduled_end: string;
  planned_minutes: number;
  actual_minutes: number;
  /** Added by migration 0002. May be absent in v2 device caches. */
  measured_seconds?: number;
  lost_minutes?: number;
  status: TaskStatus;
  completion_percentage: number;
  missed_reason: MissedReason | null;
  notes: string | null;
  attempted_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  original_task_id: string | null;
  topic_key: string | null;
  is_break: boolean;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface TaskStatusHistory {
  id: string;
  user_id: string;
  task_id: string;
  from_status: TaskStatus | null;
  to_status: TaskStatus;
  completion_percentage: number | null;
  missed_reason: string | null;
  note: string | null;
  operation_id: string | null;
  created_at: string;
}

export interface StudySession {
  id: string;
  user_id: string;
  task_id: string | null;
  mode: TimerMode;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  operation_id: string | null;
  note: string | null;
  created_at: string;
}

export interface TimerState {
  user_id: string;
  mode: TimerMode;
  phase: TimerPhase;
  status: TimerStatus;
  task_id: string | null;
  started_at: string | null;
  segment_started_at: string | null;
  accumulated_seconds: number;
  target_seconds: number;
  cycle_count: number;
  created_at: string;
  updated_at: string;
}

export interface MockTest {
  id: string;
  user_id: string;
  test_date: string;
  name: string;
  exam_type: string;
  stage: MockStage;
  platform: string;
  total_score: number;
  max_marks: number;
  duration_minutes: number;
  percentile: number | null;
  rank: number | null;
  cutoff: number | null;
  analysis_checklist: Record<string, boolean>;
  mistake_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MockSection {
  id: string;
  user_id: string;
  mock_test_id: string;
  name: string;
  sort_order: number;
  max_marks: number | null;
  score: number | null;
  total_questions: number;
  attempted_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  unattempted_questions: number;
  time_minutes: number | null;
  marks_per_correct: number;
  negative_marking: number;
  created_at: string;
  updated_at: string;
}

export interface MockTestWithSections extends MockTest {
  sections: MockSection[];
}

export interface Revision {
  id: string;
  user_id: string;
  task_id: string | null;
  subject_id: string | null;
  topic_id: string | null;
  title: string;
  revision_date: string;
  status: RevisionStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface DayData {
  plan: DailyPlan | null;
  tasks: Task[];
}

export interface BackupPayload {
  app: string;
  version: number;
  exportedAt: string;
  data: Record<string, unknown>;
}

export interface MockSectionInput {
  id?: string;
  name: string;
  max_marks?: number | null;
  score?: number | null;
  total_questions: number;
  attempted_questions: number;
  correct_answers: number;
  incorrect_answers: number;
  time_minutes?: number | null;
  marks_per_correct: number;
  negative_marking: number;
}

export interface MockTestInput {
  test_date: string;
  name: string;
  exam_type: string;
  stage: MockStage;
  platform: string;
  total_score: number;
  max_marks: number;
  duration_minutes: number;
  percentile?: number | null;
  rank?: number | null;
  cutoff?: number | null;
  analysis_checklist?: Record<string, boolean>;
  mistake_notes?: string | null;
  sections: MockSectionInput[];
}

export interface TaskPatch {
  status?: TaskStatus;
  completion_percentage?: number;
  missed_reason?: MissedReason | null;
  notes?: string | null;
  actual_minutes?: number;
  lost_minutes?: number;
  attempted_questions?: number;
  correct_answers?: number;
  incorrect_answers?: number;
  topic_id?: string | null;
}
