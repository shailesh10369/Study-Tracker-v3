import { readEntries, saveEntry, type Entry } from '@/features/records/store';
import { LOCAL_ID } from './localId';
import type {
  BackupPayload,
  DailyPlan,
  DayData,
  MockSection,
  MockSectionInput,
  MockTest,
  MockTestInput,
  MockTestWithSections,
  Profile,
  Revision,
  RevisionStatus,
  StudySession,
  Subject,
  Task,
  TaskPatch,
  TimetableItem,
  TimetableTemplate,
  TimetableTemplateWithItems,
  TimerMode,
  TimerPhase,
  TimerState,
  Topic,
  TopicStatus,
  UserSettings,
} from '@/types/database.types';
import { timeToMinutes } from './date-utils';
import { AppError, isNetworkError, toAppError } from './errors';
import { cacheGet, cacheSet, type CacheRecord } from './offline';
import { requireSupabase, supabaseConfig } from './supabase';

// ---------------------------------------------------------------------------
// Query keys
// ---------------------------------------------------------------------------
export const queryKeys = {
  profile: (userId: string) => ['profile', userId] as const,
  settings: (userId: string) => ['settings', userId] as const,
  subjects: (userId: string) => ['subjects', userId] as const,
  templates: (userId: string) => ['templates', userId] as const,
  day: (userId: string, date: string) => ['day', userId, date] as const,
  timer: (userId: string) => ['timer', userId] as const,
  mocks: (userId: string) => ['mocks', userId] as const,
  revisions: (userId: string) => ['revisions', userId] as const,
  plans: (userId: string) => ['plans', userId] as const,
  taskRange: (userId: string, start: string, end: string) => ['task-range', userId, start, end] as const,
  streak: (userId: string) => ['streak', userId] as const,
};

// ---------------------------------------------------------------------------
// Low-level helpers
// ---------------------------------------------------------------------------
async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await requireSupabase().rpc(fn, args);
  if (error) throw error;
  return data as T;
}

async function fetchAllRows<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>,
): Promise<T[]> {
  const rows: T[] = [];
  let from = 0;
  // Supabase caps each response at 1000 rows by default. Paginate until a short
  // page arrives. A hard guard keeps a malformed query from looping forever.
  while (from < 100000) {
    const { data, error } = await buildQuery(from, from + 999);
    if (error) throw error;
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < 1000) break;
    from += 1000;
  }
  return rows;
}

/**
 * Network-first read with a user-scoped IndexedDB fallback. Only the most
 * recent screens are cached; Supabase is always the source of truth online.
 */
async function cached<T>(userId: string, key: string, fetcher: () => Promise<T>): Promise<T> {
  if (!supabaseConfig.configured) return fetcher();
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (offlineNow) {
    const record: CacheRecord<T> | null = await cacheGet<T>(userId, key);
    if (record) return record.value;
  }
  try {
    const value = await fetcher();
    await cacheSet(userId, key, value);
    return value;
  } catch (error) {
    if (isNetworkError(error)) {
      const record: CacheRecord<T> | null = await cacheGet<T>(userId, key);
      if (record) return record.value;
    }
    throw toAppError(error);
  }
}

function dayCacheKey(date: string): string {
  return `day:${date}`;
}

// ---------------------------------------------------------------------------
// Profile, settings, subjects, topics, templates
// ---------------------------------------------------------------------------
export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await requireSupabase().from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw toAppError(error);
  return (data as Profile | null) ?? null;
}

export async function updateDisplayName(userId: string, displayName: string): Promise<Profile> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .update({ display_name: displayName.trim() || null })
    .eq('id', userId)
    .select('*')
    .single();
  if (error) throw toAppError(error);
  return data as Profile;
}

export async function fetchSettings(userId: string): Promise<UserSettings> {
  return cached(userId, 'settings', async () => {
    const { data, error } = await requireSupabase()
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .single();
    if (error) throw error;
    return data as UserSettings;
  });
}

export async function updateSettings(userId: string, patch: Partial<UserSettings>): Promise<UserSettings> {
  const { data, error } = await requireSupabase()
    .from('user_settings')
    .update(patch)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw toAppError(error);
  return data as UserSettings;
}

export interface SubjectData {
  subjects: Subject[];
  topics: Topic[];
}

export async function fetchSubjectData(userId: string): Promise<SubjectData> {
  return cached(userId, 'subjects', async () => {
    const client = requireSupabase();
    const [subjectsRes, topicsRes] = await Promise.all([
      client.from('subjects').select('*').eq('user_id', userId).order('sort_order'),
      client.from('topics').select('*').eq('user_id', userId).order('sort_order'),
    ]);
    if (subjectsRes.error) throw subjectsRes.error;
    if (topicsRes.error) throw topicsRes.error;
    const subjects = (subjectsRes.data ?? []) as Subject[];
    const topics = ((topicsRes.data ?? []) as Topic[]).sort((a, b) => {
      const subjectA = subjects.findIndex((s) => s.id === a.subject_id);
      const subjectB = subjects.findIndex((s) => s.id === b.subject_id);
      return subjectA - subjectB || a.sort_order - b.sort_order;
    });
    return { subjects, topics };
  });
}

export async function createTopic(
  userId: string,
  subjectId: string,
  name: string,
  status: TopicStatus = 'not_started',
): Promise<Topic> {
  const client = requireSupabase();
  const { count } = await client
    .from('topics')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('subject_id', subjectId);
  const { data, error } = await client
    .from('topics')
    .insert({
      user_id: userId,
      subject_id: subjectId,
      name: name.trim(),
      status,
      sort_order: (count ?? 0) + 1,
    })
    .select('*')
    .single();
  if (error) throw toAppError(error);
  return data as Topic;
}

export async function updateTopic(
  userId: string,
  topicId: string,
  patch: Partial<Pick<Topic, 'name' | 'status' | 'description'>>,
): Promise<Topic> {
  const clean: Record<string, unknown> = {};
  if (patch.name !== undefined) clean.name = patch.name.trim();
  if (patch.status !== undefined) clean.status = patch.status;
  if (patch.description !== undefined) clean.description = patch.description;
  const { data, error } = await requireSupabase()
    .from('topics')
    .update(clean)
    .eq('id', topicId)
    .eq('user_id', userId)
    .select('*')
    .single();
  if (error) throw toAppError(error);
  return data as Topic;
}

export type WeekAction = 'new' | 'clone' | 'rename' | 'activate' | 'archive' | 'restore';
export function copyStudyDay(source: string, targets: string[]) {
  return rpc<number>('copy_study_day', { p_source: source, p_targets: targets });
}
export function manageWeek(action: WeekAction, source: string, name: string) {
  return rpc<string>('manage_study_week', { p_action: action, p_source: source, p_name: name });
}
export async function addCustomSubject(userId: string, name: string) {
  const { data, error } = await requireSupabase()
    .from('subjects')
    .insert({
      user_id: userId,
      name,
      short_name: name.slice(0, 28),
      slug: 'custom-' + crypto.randomUUID(),
      sort_order: 99,
      color: '#14b8a6',
      is_active: true,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as Subject;
}

export async function fetchTemplates(userId: string): Promise<TimetableTemplateWithItems[]> {
  return cached(userId, 'templates', async () => {
    const client = requireSupabase();
    const [templates, items] = await Promise.all([
      fetchAllRows<TimetableTemplate>((a, b) =>
        client
          .from('timetable_templates')
          .select('*')
          .eq('user_id', userId)
          .order('day_of_week')
          .order('id')
          .range(a, b),
      ),
      fetchAllRows<TimetableItem>((a, b) =>
        client
          .from('timetable_items')
          .select('*')
          .eq('user_id', userId)
          .order('start_time')
          .order('id')
          .range(a, b),
      ),
    ]);
    return templates.map((template) => ({
      ...template,
      items: items
        .filter((item) => item.template_id === template.id)
        .sort((a, b) => a.start_time.localeCompare(b.start_time) || a.sort_order - b.sort_order),
    }));
  });
}

// ---------------------------------------------------------------------------
// Daily plan + tasks
// ---------------------------------------------------------------------------
export async function fetchDay(userId: string, date: string): Promise<DayData> {
  return cached(userId, dayCacheKey(date), async () => {
    const client = requireSupabase();
    const planId = await rpc<string>('ensure_daily_plan', { p_date: date });
    if (!planId) throw new AppError('The daily plan could not be created.');
    const [planRes, tasksRes] = await Promise.all([
      client.from('daily_plans').select('*').eq('id', planId).eq('user_id', userId).maybeSingle(),
      client.from('tasks').select('*').eq('daily_plan_id', planId).eq('user_id', userId).order('scheduled_start'),
    ]);
    if (planRes.error) throw planRes.error;
    if (tasksRes.error) throw tasksRes.error;
    return {
      plan: (planRes.data as DailyPlan | null) ?? null,
      tasks: ((tasksRes.data ?? []) as Task[]).sort(
        (a, b) => a.scheduled_start.localeCompare(b.scheduled_start) || a.created_at.localeCompare(b.created_at),
      ),
    };
  });
}

export async function setDayOverride(input: {
  date: string;
  isRestDay: boolean;
  templateId?: string | null;
  note?: string | null;
}): Promise<{ plan_id: string; regenerated: boolean }> {
  return rpc('set_day_override', {
    p_date: input.date,
    p_is_rest_day: input.isRestDay,
    p_template_id: input.templateId ?? null,
    p_note: input.note ?? null,
  });
}

export interface TimetableItemDraft {
  id?: string;
  template_id: string;
  subject_id: string | null;
  activity_name: string;
  start_time: string;
  end_time: string;
  is_break: boolean;
  topic_key?: string | null;
  notes?: string | null;
  sort_order?: number;
}

export async function saveTimetableItem(userId: string, item: TimetableItemDraft): Promise<TimetableItem> {
  const start = timeToMinutes(item.start_time);
  const end = timeToMinutes(item.end_time);
  if (end <= start) {
    throw new AppError('End time must be after start time.');
  }
  const planned = end - start;
  const client = requireSupabase();
  if (item.id) {
    const { data, error } = await client
      .from('timetable_items')
      .update({
        subject_id: item.subject_id,
        activity_name: item.activity_name.trim(),
        start_time: item.start_time,
        end_time: item.end_time,
        planned_minutes: planned,
        is_break: item.is_break,
        topic_key: item.topic_key ?? null,
        notes: item.notes ?? null,
      })
      .eq('id', item.id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw toAppError(error);
    return data as TimetableItem;
  }

  let sortOrder = item.sort_order;
  if (sortOrder === undefined) {
    const { data: last } = await client
      .from('timetable_items')
      .select('sort_order')
      .eq('template_id', item.template_id)
      .eq('user_id', userId)
      .order('sort_order', { ascending: false })
      .limit(1)
      .maybeSingle();
    sortOrder = ((last as { sort_order?: number } | null)?.sort_order ?? 0) + 1;
  }

  const { data, error } = await client
    .from('timetable_items')
    .insert({
      user_id: userId,
      template_id: item.template_id,
      subject_id: item.subject_id,
      activity_name: item.activity_name.trim(),
      start_time: item.start_time,
      end_time: item.end_time,
      planned_minutes: planned,
      sort_order: sortOrder,
      is_break: item.is_break,
      topic_key: item.topic_key ?? null,
      notes: item.notes ?? null,
    })
    .select('*')
    .single();
  if (error) throw toAppError(error);
  return data as TimetableItem;
}

export async function deleteTimetableItem(userId: string, itemId: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('timetable_items')
    .delete()
    .eq('id', itemId)
    .eq('user_id', userId);
  if (error) throw toAppError(error);
}

export async function reorderTimetableItem(
  itemId: string,
  direction: 'up' | 'down',
): Promise<{ moved: boolean; swapped_with?: string }> {
  return rpc('reorder_timetable_item', { p_item_id: itemId, p_direction: direction });
}

// ---------------------------------------------------------------------------
// Tasks: status, details, reschedule
// ---------------------------------------------------------------------------
export async function applyTaskUpdate(
  taskId: string,
  patch: TaskPatch,
  expectedVersion: number,
  operationId: string,
): Promise<Task> {
  return rpc<Task>('apply_task_update', {
    p_task_id: taskId,
    p_patch: patch,
    p_expected_version: expectedVersion,
    p_operation_id: operationId,
  });
}

export interface RescheduleResult {
  original: Task;
  continuation: Task | null;
}

export async function rescheduleTask(
  taskId: string,
  targetDate: string,
  operationId: string,
): Promise<RescheduleResult> {
  return rpc<RescheduleResult>('reschedule_task', {
    p_task_id: taskId,
    p_target_date: targetDate,
    p_operation_id: operationId,
  });
}

export interface StudyStreak {
  current: number;
  longest: number;
}

export async function fetchStudyStreak(): Promise<StudyStreak> {
  const data = await rpc<StudyStreak>('get_study_streak');
  return { current: Number(data?.current ?? 0), longest: Number(data?.longest ?? 0) };
}

export async function fetchTasksRange(userId: string, start: string, end: string): Promise<Task[]> {
  const client = requireSupabase();
  const rows = await fetchAllRows<Task>((from, to) =>
    client
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .gte('scheduled_date', start)
      .lte('scheduled_date', end)
      .order('scheduled_date', { ascending: true })
      .order('scheduled_start', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  );
  return rows;
}

export interface PlanDay {
  id: string;
  plan_date: string;
  is_rest_day: boolean;
  template_id: string | null;
}

export async function fetchAllPlans(userId: string): Promise<PlanDay[]> {
  const client = requireSupabase();
  return fetchAllRows<PlanDay>((from, to) =>
    client
      .from('daily_plans')
      .select('id, plan_date, is_rest_day, template_id')
      .eq('user_id', userId)
      .order('plan_date', { ascending: true })
      .order('id', { ascending: true })
      .range(from, to),
  );
}

// ---------------------------------------------------------------------------
// Focus timer and study sessions
// ---------------------------------------------------------------------------
export async function fetchTimerState(userId: string): Promise<TimerState | null> {
  return cached(userId, 'timer', async () => {
    const { data, error } = await requireSupabase()
      .from('timer_state')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (error) throw error;
    return (data as TimerState | null) ?? null;
  });
}

export interface TimerEventArgs {
  action: 'start' | 'pause' | 'resume' | 'finish' | 'reset';
  mode?: TimerMode;
  phase?: TimerPhase;
  taskId?: string | null;
  targetSeconds?: number | null;
  operationId?: string | null;
  at?: string | null;
}

export interface TimerEventResponse {
  state: TimerState;
  seconds?: number;
  session_id?: string | null;
  finished_phase?: TimerPhase | null;
  already_applied?: boolean;
}

export async function callTimerEvent(args: TimerEventArgs): Promise<TimerEventResponse> {
  const data = await rpc<TimerEventResponse>('timer_event', {
    p_action: args.action,
    p_mode: args.mode ?? null,
    p_phase: args.phase ?? null,
    p_task_id: args.taskId ?? null,
    p_target_seconds: args.targetSeconds ?? null,
    p_operation_id: args.operationId ?? null,
    p_at: args.at ?? null,
  });
  if (!data?.state) throw new AppError('The timer did not return a valid state.');
  return data;
}

export async function fetchStudySessions(userId: string, startIso: string): Promise<StudySession[]> {
  const client = requireSupabase();
  return fetchAllRows<StudySession>((from, to) =>
    client
      .from('study_sessions')
      .select('*')
      .eq('user_id', userId)
      .gte('ended_at', startIso)
      .order('ended_at', { ascending: false })
      .order('id', { ascending: true })
      .range(from, to),
  );
}

// ---------------------------------------------------------------------------
// Mock tests
// ---------------------------------------------------------------------------
export async function fetchMocks(userId: string): Promise<MockTestWithSections[]> {
  const client = requireSupabase();
  const [testsRes, sectionsRes] = await Promise.all([
    client.from('mock_tests').select('*').eq('user_id', userId).order('test_date', { ascending: false }),
    client.from('mock_sections').select('*').eq('user_id', userId).order('sort_order'),
  ]);
  if (testsRes.error) throw toAppError(testsRes.error);
  if (sectionsRes.error) throw toAppError(sectionsRes.error);
  const tests = (testsRes.data ?? []) as MockTest[];
  const sections = (sectionsRes.data ?? []) as MockSection[];
  return tests.map((test) => ({
    ...test,
    total_score: Number(test.total_score),
    max_marks: Number(test.max_marks),
    percentile: test.percentile == null ? null : Number(test.percentile),
    cutoff: test.cutoff == null ? null : Number(test.cutoff),
    analysis_checklist: test.analysis_checklist ?? {},
    sections: sections
      .filter((s) => s.mock_test_id === test.id)
      .map((s) => ({
        ...s,
        max_marks: s.max_marks == null ? null : Number(s.max_marks),
        score: s.score == null ? null : Number(s.score),
        time_minutes: s.time_minutes == null ? null : Number(s.time_minutes),
        marks_per_correct: Number(s.marks_per_correct),
        negative_marking: Number(s.negative_marking),
      }))
      .sort((a, b) => a.sort_order - b.sort_order),
  }));
}

export async function saveMockTest(input: MockTestInput, mockId?: string | null): Promise<{ id: string }> {
  const { sections, ...mock } = input;
  const cleanSections: MockSectionInput[] = sections.map((s) => ({
    ...s,
    score: s.score === undefined || s.score === null || Number.isNaN(Number(s.score)) ? null : Number(s.score),
    max_marks:
      s.max_marks === undefined || s.max_marks === null || Number.isNaN(Number(s.max_marks))
        ? null
        : Number(s.max_marks),
    time_minutes:
      s.time_minutes === undefined || s.time_minutes === null || Number.isNaN(Number(s.time_minutes))
        ? null
        : Number(s.time_minutes),
  }));
  return rpc<{ id: string }>('save_mock_test', {
    p_mock: mock,
    p_sections: cleanSections,
    p_mock_id: mockId ?? null,
  });
}

export async function updateMockChecklist(
  userId: string,
  mockId: string,
  checklist: Record<string, boolean>,
  mistakeNotes?: string | null,
): Promise<void> {
  const patch: Record<string, unknown> = { analysis_checklist: checklist };
  if (mistakeNotes !== undefined) patch.mistake_notes = mistakeNotes?.trim() ? mistakeNotes.trim() : null;
  const { error } = await requireSupabase()
    .from('mock_tests')
    .update(patch)
    .eq('id', mockId)
    .eq('user_id', userId);
  if (error) throw toAppError(error);
}

export async function deleteMockTest(userId: string, mockId: string): Promise<void> {
  const { error } = await requireSupabase().from('mock_tests').delete().eq('id', mockId).eq('user_id', userId);
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Revisions
// ---------------------------------------------------------------------------
export async function fetchRevisions(userId: string): Promise<Revision[]> {
  return cached(userId, 'revisions', async () => {
    const { data, error } = await requireSupabase()
      .from('revisions')
      .select('*')
      .eq('user_id', userId)
      .order('revision_date', { ascending: true });
    if (error) throw error;
    return (data ?? []) as Revision[];
  });
}

export interface RevisionDraft {
  id?: string;
  title: string;
  revision_date: string;
  subject_id?: string | null;
  topic_id?: string | null;
  task_id?: string | null;
  notes?: string | null;
  status?: RevisionStatus;
}

export async function saveRevision(userId: string, draft: RevisionDraft): Promise<Revision> {
  const client = requireSupabase();
  const payload = {
    title: draft.title.trim(),
    revision_date: draft.revision_date,
    subject_id: draft.subject_id ?? null,
    topic_id: draft.topic_id ?? null,
    task_id: draft.task_id ?? null,
    notes: draft.notes?.trim() || null,
    status: draft.status ?? 'pending',
  };
  if (draft.id) {
    const { data, error } = await client
      .from('revisions')
      .update(payload)
      .eq('id', draft.id)
      .eq('user_id', userId)
      .select('*')
      .single();
    if (error) throw toAppError(error);
    return data as Revision;
  }
  const { data, error } = await client
    .from('revisions')
    .insert({ ...payload, user_id: userId })
    .select('*')
    .single();
  if (error) throw toAppError(error);
  return data as Revision;
}

export async function updateRevisionStatus(
  userId: string,
  revisionId: string,
  status: RevisionStatus,
): Promise<void> {
  const { error } = await requireSupabase()
    .from('revisions')
    .update({ status })
    .eq('id', revisionId)
    .eq('user_id', userId);
  if (error) throw toAppError(error);
}

export async function deleteRevision(userId: string, revisionId: string): Promise<void> {
  const { error } = await requireSupabase().from('revisions').delete().eq('id', revisionId).eq('user_id', userId);
  if (error) throw toAppError(error);
}

// ---------------------------------------------------------------------------
// Backup, import and legacy migration
// ---------------------------------------------------------------------------
export async function exportBackup(): Promise<BackupPayload> {
  const data = await rpc<BackupPayload>('export_backup');
  if (!data || data.app !== 'BankPrep 2.0' || !data.data) {
    throw new AppError('The cloud backup could not be created.');
  }
  const owner = supabaseConfig.configured
    ? (await requireSupabase().auth.getSession()).data.session?.user.id
    : LOCAL_ID;
  if (!owner) throw new AppError('Sign in to export.');
  data.data.study_records = (await readEntries(owner))
    .filter((e) => e.payload)
    .map(({ kind, key, payload }) => ({ user_id: owner, kind, key, payload }));
  return data;
}

export async function importBackup(data: Record<string, unknown>, mode: 'merge' | 'replace'): Promise<void> {
  const owner = supabaseConfig.configured
    ? (await requireSupabase().auth.getSession()).data.session?.user.id
    : LOCAL_ID;
  if (!owner) throw new AppError('Sign in to restore.');
  const { study_records: entries = [], ...base } = data;
  const { validEntry } = await import('@/features/records/validate');
  if (!Array.isArray(entries) || entries.some((r) => !validEntry(r, owner)))
    throw new AppError('Invalid study records in backup.');
  await rpc('import_backup', { p_data: base, p_mode: mode });
  const current = await readEntries(owner);
  for (const r of entries as Entry[]) {
    if (mode === 'replace' || !current.some((e) => e.kind === r.kind && e.key === r.key && e.payload))
      await saveEntry(owner, r.kind, r.key, r.payload);
  }
}

export interface LegacyTaskRecord {
  scheduled_date: string;
  activity_name: string;
  scheduled_start?: string;
  planned_minutes?: number;
  actual_minutes?: number;
  status?: string;
  completion_percentage?: number;
  missed_reason?: string | null;
  notes?: string | null;
  subject_slug?: string | null;
  is_break?: boolean;
  original_task_id?: string | null;
}

export async function importLegacyRecords(
  records: LegacyTaskRecord[],
): Promise<{ imported: number; duplicates: number; invalid: number }> {
  return rpc('import_legacy_records', { p_records: records });
}
