import { touchLayout } from '@/components/ui/touchFocus';
import { Picker } from '@/components/ui/Picker';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Check, ListChecks, Plus, SkipForward, Trash2, Undo2, X } from 'lucide-react';
import { TaskStatusPicker } from '@/components/tasks/StatusPicker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { TASK_STATUS_META } from '@/features/tasks/statusMeta';
import { useRevisions, useSubjectData, useTasksRange } from '@/hooks/useStudyData';
import { deleteRevision, queryKeys, saveRevision, updateRevisionStatus } from '@/lib/database';
import {
  addDaysKey,
  formatDayAndDate,
  formatShortDate,
  formatTime12h,
  getTodayKey,
  relativeDayLabel,
} from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import type { Revision, RevisionStatus, Task } from '@/types/database.types';

const UNFINISHED_STATUSES = new Set(['in_progress', 'partial', 'pending', 'slept', 'distracted', 'not_done']);
const QUICK_REVISION_DAYS = [
  { label: 'Tomorrow', days: 1 },
  { label: 'After 3 days', days: 3 },
  { label: 'After 7 days', days: 7 },
];

export function PendingRevisionPanel() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const todayKey = getTodayKey();
  const rangeStart = addDaysKey(todayKey, -30);
  const { data: tasks = [], isLoading: tasksLoading } = useTasksRange(rangeStart, todayKey);
  const { data: revisions = [], isLoading: revisionsLoading } = useRevisions();
  const { data: subjectData } = useSubjectData();
  const subjects = subjectData?.subjects ?? [];
  const topics = subjectData?.topics ?? [];

  const titleInputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(() => addDaysKey(todayKey, 1));
  const [subjectId, setSubjectId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const unfinished = useMemo(
    () =>
      tasks
        .filter((t) => !t.is_break && UNFINISHED_STATUSES.has(t.status))
        .sort(
          (a, b) =>
            b.scheduled_date.localeCompare(a.scheduled_date) ||
            b.scheduled_start.localeCompare(a.scheduled_start),
        ),
    [tasks],
  );
  const shownUnfinished = unfinished;

  const pendingRevisions = useMemo(
    () =>
      revisions
        .filter((r) => r.status === 'pending')
        .sort(
          (a, b) =>
            a.revision_date.localeCompare(b.revision_date) || a.created_at.localeCompare(b.created_at),
        ),
    [revisions],
  );
  const closedRevisions = useMemo(
    () =>
      revisions
        .filter((r) => r.status !== 'pending')
        .sort((a, b) => b.revision_date.localeCompare(a.revision_date)),
    [revisions],
  );

  const subjectName = (id: string | null) =>
    subjects.find((s) => s.id === id)?.short_name || subjects.find((s) => s.id === id)?.name || null;
  const topicName = (id: string | null) => topics.find((t) => t.id === id)?.name || null;
  const subjectTopics = topics.filter((t) => (subjectId ? t.subject_id === subjectId : false));

  const refreshRevisions = async () => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.revisions(userId),
    });
  };

  const prefillFromTask = (task: Task) => {
    const suggested = `Revise: ${task.activity_name}`;
    setTitle(suggested.length > 78 ? `${suggested.slice(0, 75)}…` : suggested);
    setDate(addDaysKey(todayKey, 1));
    setSubjectId(task.subject_id ?? '');
    setTopicId(task.topic_id ?? '');
    setLinkedTaskId(task.id);
    window.setTimeout(() => {
      titleInputRef.current?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      if (!touchLayout()) titleInputRef.current?.focus({ preventScroll: true });
    }, 50);
  };

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 2) {
      toast({ variant: 'warning', title: 'Add a short revision title first.' });
      return;
    }
    if (!date) {
      toast({ variant: 'warning', title: 'Choose a revision date.' });
      return;
    }
    setSaving(true);
    try {
      await saveRevision(userId, {
        title,
        revision_date: date,
        subject_id: subjectId || null,
        topic_id: topicId || null,
        task_id: linkedTaskId,
      });
      await refreshRevisions();
      setTitle('');
      setTopicId('');
      setLinkedTaskId(null);
      setDate(addDaysKey(todayKey, 1));
      toast({
        variant: 'success',
        title: 'Revision scheduled',
        description: `${formatDayAndDate(date)}. You can mark it done from the list below.`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not schedule the revision',
        description: toAppError(error).userMessage,
      });
    } finally {
      setSaving(false);
    }
  };

  const changeRevisionStatus = async (revision: Revision, status: RevisionStatus) => {
    setBusyId(revision.id);
    try {
      await updateRevisionStatus(userId, revision.id, status);
      await refreshRevisions();
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not update the revision',
        description: toAppError(error).userMessage,
      });
    } finally {
      setBusyId(null);
    }
  };

  const removeRevision = async (revisionId: string) => {
    setBusyId(revisionId);
    try {
      await deleteRevision(userId, revisionId);
      await refreshRevisions();
      setConfirmDeleteId(null);
      toast({ variant: 'info', title: 'Revision removed' });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not remove the revision',
        description: toAppError(error).userMessage,
      });
    } finally {
      setBusyId(null);
    }
  };

  const relative = (revision: Revision): { label: string; className: string } => {
    if (revision.status !== 'pending')
      return {
        label: revision.status === 'done' ? 'Done' : 'Skipped',
        className: 'text-faint',
      };
    if (revision.revision_date < todayKey) return { label: 'Overdue', className: 'text-danger' };
    const rel = relativeDayLabel(revision.revision_date, todayKey);
    if (rel === 'Today') return { label: 'Today', className: 'text-accent' };
    if (rel === 'Tomorrow') return { label: 'Tomorrow', className: 'text-info' };
    return {
      label: formatShortDate(revision.revision_date),
      className: 'text-faint',
    };
  };

  return (
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <section className="surface-card min-w-0 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-4 sm:px-5">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">
              <ListChecks className="h-4 w-4 text-orange" /> Unfinished activities
            </h2>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Pending, partial or missed sessions from the last 30 days.
            </p>
          </div>
          <Badge variant="default">{unfinished.length}</Badge>
        </div>

        <div className="p-3 sm:p-4">
          {tasksLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <div key={i} className="h-[62px] animate-pulse-soft rounded-xl bg-surface-2" />
              ))}
            </div>
          ) : shownUnfinished.length === 0 ? (
            <EmptyState
              compact
              icon={Check}
              title="Nothing unfinished in the last 30 days"
              description="Pending, partial and missed sessions will appear here. You can schedule a revision from any of them."
            />
          ) : (
            <ul className="task-scroll space-y-2">
              {shownUnfinished.map((task) => {
                const meta = TASK_STATUS_META[task.status];
                return (
                  <li
                    key={task.id}
                    className="task-face relative flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-line/70 bg-surface-2/35 px-3 py-2.5"
                  >
                    <TaskStatusPicker task={task} compact />
                    <div className="min-w-0 flex-1 basis-[200px]">
                      <p className="font-mono text-[10.5px] tabular-nums text-faint">
                        {formatDayAndDate(task.scheduled_date)} · {formatTime12h(task.scheduled_start)}
                      </p>
                      <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{task.activity_name}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2 py-0.5 text-[10.5px] font-medium',
                            meta.bgClass,
                            meta.textClass,
                          )}
                        >
                          {meta.label}
                          {task.status === 'partial' ? ` · ${task.completion_percentage}%` : ''}
                        </span>
                        {subjectName(task.subject_id) ? (
                          <span className="text-[10.5px] text-faint">{subjectName(task.subject_id)}</span>
                        ) : null}
                      </div>
                    </div>
                    <Button size="sm" variant="secondary" onClick={() => prefillFromTask(task)}>
                      <CalendarClock className="h-3.5 w-3.5" /> Revise
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      <section className="surface-card min-w-0 overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-4 sm:px-5">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">
              <CalendarClock className="h-4 w-4 text-accent" /> Revisions
            </h2>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Only revisions you add explicitly. Nothing is scheduled automatically.
            </p>
          </div>
          <Badge variant="default">{pendingRevisions.length} pending</Badge>
        </div>

        <div className="p-3 sm:p-4">
          <form onSubmit={handleCreate} className="rounded-xl border border-line bg-surface-2/40 p-3.5">
            {linkedTaskId ? (
              <div className="mb-2.5 flex items-center justify-between gap-2 rounded-lg border border-accent/20 bg-accent/[0.07] px-2.5 py-1.5 text-[11px] text-accent">
                <span>Linked to an unfinished activity</span>
                <button
                  type="button"
                  onClick={() => setLinkedTaskId(null)}
                  aria-label="Remove task link"
                  className="rounded p-0.5 hover:bg-accent/15"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}

            <label className="block">
              <span className="label">What will you revise?</span>
              <input
                ref={titleInputRef}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Percentage concepts and 20 questions"
                maxLength={140}
                className="field"
              />
            </label>

            <div className="mt-3">
              <span className="label">When?</span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_REVISION_DAYS.map((option) => {
                  const target = addDaysKey(todayKey, option.days);
                  const active = date === target;
                  return (
                    <button
                      key={option.days}
                      type="button"
                      onClick={() => setDate(target)}
                      className={cn(
                        'focus-ring rounded-full border px-3 py-1.5 text-[11.5px] font-medium transition-colors',
                        active
                          ? 'border-accent/40 bg-accent/12 text-accent'
                          : 'border-line bg-surface text-muted hover:border-faint/40 hover:text-ink',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
              <label className="mt-2 block">
                <span className="sr-only">Custom revision date</span>
                <Picker
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                  className="field h-9 font-mono text-[12.5px]"
                />
              </label>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="label">Subject (optional)</span>
                <select
                  value={subjectId}
                  onChange={(event) => {
                    setSubjectId(event.target.value);
                    setTopicId('');
                  }}
                  className="field h-9 text-[12.5px]"
                >
                  <option value="">No subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="label">Topic (optional)</span>
                <select
                  value={topicId}
                  onChange={(event) => setTopicId(event.target.value)}
                  className="field h-9 text-[12.5px]"
                  disabled={subjectTopics.length === 0}
                >
                  <option value="">
                    {subjectTopics.length === 0 ? 'Pick a subject first' : 'No specific topic'}
                  </option>
                  {subjectTopics.map((topic) => (
                    <option key={topic.id} value={topic.id}>
                      {topic.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <Button type="submit" className="mt-3 w-full" loading={saving}>
              {!saving ? <Plus className="h-4 w-4" /> : null}
              Schedule revision
            </Button>
          </form>

          <div className="mt-4">
            {revisionsLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 2 }).map((_, i) => (
                  <div key={i} className="h-[58px] animate-pulse-soft rounded-xl bg-surface-2" />
                ))}
              </div>
            ) : pendingRevisions.length === 0 && closedRevisions.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarClock}
                title="No revisions scheduled"
                description="Use a quick date or pick a custom one above. Tap Revise on an unfinished activity to prefill it."
              />
            ) : (
              <div className="space-y-3">
                {pendingRevisions.length > 0 ? (
                  <ul className="task-scroll space-y-2">
                    {pendingRevisions.map((revision) => {
                      const rel = relative(revision);
                      const confirming = confirmDeleteId === revision.id;
                      return (
                        <li
                          key={revision.id}
                          className="flex items-start gap-2.5 rounded-xl border border-line/70 bg-surface-2/35 px-3 py-2.5"
                        >
                          <div className="mt-0.5 w-[52px] shrink-0 rounded-lg border border-line bg-surface px-1.5 py-1 text-center">
                            <p className="font-mono text-[10px] tabular-nums leading-none text-faint">
                              {formatShortDate(revision.revision_date).split(' ')[1]}
                            </p>
                            <p className="mt-1 font-mono text-[15px] font-semibold leading-none tabular-nums text-ink">
                              {formatShortDate(revision.revision_date).split(' ')[0]}
                            </p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-medium leading-snug text-ink">{revision.title}</p>
                            <p className="mt-0.5 text-[10.5px] text-faint">
                              <span className={rel.className}>{rel.label}</span>
                              {subjectName(revision.subject_id)
                                ? ` · ${subjectName(revision.subject_id)}`
                                : ''}
                              {topicName(revision.topic_id) ? ` · ${topicName(revision.topic_id)}` : ''}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            {confirming ? (
                              <>
                                <button
                                  type="button"
                                  aria-label="Confirm delete revision"
                                  title="Confirm remove"
                                  disabled={busyId === revision.id}
                                  onClick={() => void removeRevision(revision.id)}
                                  className="focus-ring grid h-8 w-8 place-items-center rounded-lg bg-danger/12 text-danger hover:bg-danger/20"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Cancel delete"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-surface-3 hover:text-ink"
                                >
                                  <X className="h-4 w-4" />
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  title="Mark revision done"
                                  aria-label={`Mark ${revision.title} done`}
                                  disabled={busyId === revision.id}
                                  onClick={() => void changeRevisionStatus(revision, 'done')}
                                  className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-success transition-colors hover:bg-success/10 disabled:opacity-50"
                                >
                                  <Check className="h-4 w-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Skip this revision"
                                  aria-label={`Skip ${revision.title}`}
                                  disabled={busyId === revision.id}
                                  onClick={() => void changeRevisionStatus(revision, 'skipped')}
                                  className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                                >
                                  <SkipForward className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title="Delete revision"
                                  aria-label={`Delete ${revision.title}`}
                                  onClick={() => setConfirmDeleteId(revision.id)}
                                  className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-danger/10 hover:text-danger"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rounded-xl border border-dashed border-line px-3 py-4 text-center text-xs text-faint">
                    No pending revisions. Add one above, or reopen a closed revision.
                  </p>
                )}

                {closedRevisions.length > 0 ? (
                  <details className="rounded-xl border border-line/70 bg-surface-2/25">
                    <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2 text-[11.5px] font-medium text-muted marker:hidden [&::-webkit-details-marker]:hidden">
                      Done & skipped ({closedRevisions.length})<span className="text-faint">show</span>
                    </summary>
                    <ul className="space-y-1 border-t border-line/60 p-2">
                      {closedRevisions.map((revision) => (
                        <li key={revision.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5">
                          <span className="min-w-0 flex-1">
                            <span
                              className={cn(
                                'block truncate text-[12px]',
                                revision.status === 'done' ? 'text-muted' : 'text-faint line-through',
                              )}
                            >
                              {revision.title}
                            </span>
                            <span className="text-[10.5px] text-faint">
                              {formatShortDate(revision.revision_date)} ·{' '}
                              {revision.status === 'done' ? 'Done' : 'Skipped'}
                            </span>
                          </span>
                          <button
                            type="button"
                            title="Reopen revision"
                            aria-label={`Reopen ${revision.title}`}
                            disabled={busyId === revision.id}
                            onClick={() => void changeRevisionStatus(revision, 'pending')}
                            className="focus-ring grid h-7 w-7 place-items-center rounded-lg text-faint hover:bg-surface-3 hover:text-ink"
                          >
                            <Undo2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Delete revision"
                            aria-label={`Delete ${revision.title}`}
                            onClick={() => setConfirmDeleteId(revision.id)}
                            className="focus-ring grid h-7 w-7 place-items-center rounded-lg text-faint hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                          {confirmDeleteId === revision.id ? (
                            <span className="flex items-center gap-0.5">
                              <button
                                type="button"
                                aria-label="Confirm delete revision"
                                onClick={() => void removeRevision(revision.id)}
                                className="focus-ring grid h-7 w-7 place-items-center rounded-md bg-danger/12 text-danger"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label="Cancel delete"
                                onClick={() => setConfirmDeleteId(null)}
                                className="focus-ring grid h-7 w-7 place-items-center rounded-md text-faint"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
