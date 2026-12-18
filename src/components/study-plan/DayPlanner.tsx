import {usePlannerScroll} from './usePlannerScroll'
import { Picker } from '@/components/ui/Picker';
import { useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Copy,
  GripVertical,
  Pencil,
  Plus,
  Timer,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { TaskStatusPicker } from '@/components/tasks/StatusPicker';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import { durationOf, reorder, schedule, toSlot, type Slot } from '@/features/study-plan/schedule';
import { useAllPlans, useDay, useSubjectData, useTasksRange } from '@/hooks/useStudyData';
import { setDayOverride } from '@/lib/database';
import {
  addDaysKey,
  dateKeyRange,
  formatDayAndDate,
  formatDuration,
  formatLongDate,
  formatTime12h,
  getDayOfWeek,
  getMonthRange,
  getTodayKey,
  getWeekRange,
  isValidDateKey,
  minutesToTime,
  shiftMonth,
  timeToMinutes,
} from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { requireSupabase } from '@/lib/supabase';
import { cn } from '@/lib/utils';
import type { Subject, Task } from '@/types/database.types';

function MonthPicker({ date, choose }: { date: string; choose: (day: string) => void }) {
  const month = getMonthRange(date);
  const { data: days = [] } = useAllPlans();
  const planned = new Map(days.map((day) => [day.plan_date, day]));
  const range = dateKeyRange(getWeekRange(month.start).start, getWeekRange(month.end).end);
  const today = getTodayKey();
  return (
    <section className="surface-card min-w-0 p-3 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Previous month"
          onClick={() => choose(shiftMonth(date, -1))}
        >
          <ChevronLeft size={16} />
        </Button>
        <h2 className="font-semibold">
          {new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(
            new Date(month.start),
          )}
        </h2>
        <Button size="icon" variant="ghost" aria-label="Next month" onClick={() => choose(shiftMonth(date, 1))}>
          <ChevronRight size={16} />
        </Button>
      </div>
      <motion.div
        initial={{ opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
        key={month.start}
        className="grid grid-cols-7 gap-y-1 text-center text-sm"
      >
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((n, i) => (
          <span className="pb-2 text-xs font-medium text-muted" key={i}>
            {n}
          </span>
        ))}
        {range.map((key) => {
          const day = planned.get(key);
          const weekend = [0, 6].includes(getDayOfWeek(key));
          return (
            <button
              type="button"
              key={key}
              aria-pressed={key === date}
              aria-label={formatLongDate(key) + (day?.is_rest_day ? ' · Rest day' : '')}
              className={cn(
                'focus-ring relative h-10 rounded-lg font-mono text-[13px] hover:bg-surface-2 sm:h-11',
                weekend && 'text-accent',
                key === today && 'border border-accent/50',
                (key < month.start || key > month.end) && 'text-faint',
                key === date && 'bg-accent font-semibold text-[rgb(var(--on-accent))] hover:bg-accent',
              )}
              onClick={() => choose(key)}
            >
              {Number(key.slice(-2))}
              {day && (
                <i
                  className={cn(
                    'absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full',
                    day.is_rest_day ? 'bg-warning' : 'bg-success',
                  )}
                />
              )}
            </button>
          );
        })}
      </motion.div>
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-line pt-4 text-xs text-muted">
        <span className="flex items-center gap-1">
          <i className="size-1.5 rounded-full bg-success" />
          Saved plan
        </span>
        <span className="flex items-center gap-1">
          <i className="size-1.5 rounded-full bg-warning" />
          Rest day
        </span>
        <Button className="ml-auto" size="sm" variant="subtle" onClick={() => choose(today)}>
          Today
        </Button>
      </div>
    </section>
  );
}

interface Draft {
  slot: Slot;
  minutes: string;
  snapshot: Task[];
}

function SlotEditor({
  draft,
  subjects,
  date,
  saving,
  close,
  submit,
}: {
  draft: Draft;
  subjects: Subject[];
  date: string;
  saving: boolean;
  close: () => void;
  submit: (slots: Slot[], snapshot: Task[]) => Promise<void>;
}) {
  const [slot, setSlot] = useState(draft.slot);
  const [minutes, setMinutes] = useState(draft.minutes);
  const [adjust, setAdjust] = useState(false);
  const [error, setError] = useState('');
  const preview = useMemo(() => {
    try {
      const entries = schedule(draft.snapshot.map(toSlot), slot, Number(minutes), adjust);
      const shifted = entries.filter(
        (s) =>
          s.id !== slot.id &&
          draft.snapshot.find((t) => t.id === s.id)?.scheduled_start.slice(0, 5) !== s.scheduled_start,
      );
      return { entries, shifted };
    } catch (e) {
      return { error: toAppError(e).userMessage };
    }
  }, [draft.snapshot, slot, minutes, adjust]);
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{slot.id ? 'Edit activity' : 'Add activity'}</DialogTitle>
          <DialogDescription>{formatLongDate(date)} only. Weekly templates stay unchanged.</DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!preview.entries) return;
            void submit(preview.entries, draft.snapshot).catch((e) => setError(toAppError(e).userMessage));
          }}
        >
          <label>
            <span className="label">Activity name</span>
            <input
              required
              maxLength={160}
              className="field"
              value={slot.activity_name}
              onChange={(event) => setSlot({ ...slot, activity_name: event.target.value })}
            />
          </label>
          <label>
            <span className="label">Subject</span>
            <select
              className="field"
              value={slot.is_break ? 'break' : (slot.subject_id ?? '')}
              onChange={(event) =>
                setSlot({
                  ...slot,
                  is_break: event.target.value === 'break',
                  subject_id: event.target.value === 'break' ? null : event.target.value || null,
                })
              }
            >
              <option value="">General study</option>
              <option value="break">Break</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0">
              <span className="label">Start time</span>
              <Picker
                className="field min-w-0"
                type="time"
                required
                value={slot.scheduled_start}
                onChange={(event) => setSlot({ ...slot, scheduled_start: event.target.value })}
              />
            </label>
            <label>
              <span className="label">Duration (min)</span>
              <input
                className="field"
                type="number"
                min="1"
                max="1439"
                required
                inputMode="numeric"
                value={minutes}
                onChange={(event) => setMinutes(event.target.value)}
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={adjust}
              onChange={(e) => setAdjust(e.target.checked)}
            />
            Shift following activities to avoid overlap
          </label>
          {preview.error && slot.activity_name && (
            <p role="alert" className="text-sm text-warning">
              {preview.error}
            </p>
          )}
          {preview.entries && (
            <div className="space-y-1 text-xs text-muted">
              <p>Ends at {formatTime12h(minutesToTime(timeToMinutes(slot.scheduled_start) + Number(minutes)))}</p>
              {preview.shifted.map((s) => (
                <p key={s.id}>
                  {s.activity_name} moves to {formatTime12h(s.scheduled_start)}
                </p>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button disabled={saving} variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button disabled={!preview.entries} loading={saving} type="submit">
              Save activity
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DayPlanner({ calendar }: { calendar: boolean }) {
  const today = getTodayKey();
  const [date, setDate] = useState(today);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [holiday, setHoliday] = useState('');
  const [filter, setFilter] = useState('');
  const [drag, setDrag] = useState(-1);
  usePlannerScroll(drag>=0);
  const [saving, setSaving] = useState(false);
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const { prefs } = usePreferences(uid);
  const { toast } = useToast();
  const navigate = useNavigate();
  const query = useQueryClient();
  const past = date < today;
  // Reading history must never generate a missed plan in the past.
  const day = useDay(past ? '' : date);
  const history = useTasksRange(date, date, past);
  const loading = past ? history.isLoading : day.isLoading;
  const failed = past ? history.isError : day.isError;
  const tasks = (past ? history.data : day.data?.tasks) ?? [];
  const { data: subjectData } = useSubjectData();
  const subjects = subjectData?.subjects ?? [];
  const items = tasks.filter((t) => !filter || t.subject_id === filter);
  const total = items.reduce((sum, t) => sum + (t.is_break ? 0 : t.planned_minutes), 0);
  function choose(value: string) {
    if (!isValidDateKey(value) || saving) return;
    setDate(value);
    setFilter('');
    setHoliday('');
  }
  function edit(task?: Task, duplicate = false) {
    const start = tasks.at(-1)?.scheduled_end.slice(0, 5) ?? prefs.start;
    const slot =
      task && !duplicate
        ? toSlot(task)
        : {
            id: null,
            activity_name: task?.activity_name ?? '',
            scheduled_start: start,
            scheduled_end: '',
            subject_id: task?.subject_id ?? null,
            is_break: task?.is_break ?? false,
          };
    setDraft({ slot, minutes: String(task ? durationOf(toSlot(task)) : 30), snapshot: tasks });
  }
  async function refresh() {
    await Promise.all(
      ['day', 'plans', 'task-range', 'streak'].map((key) => query.invalidateQueries({ queryKey: [key, uid] })),
    );
  }
  async function commit(entries: Slot[], snapshot: Task[]) {
    if (saving) return;
    setSaving(true);
    try {
      const { error } = await requireSupabase().rpc('save_day_schedule', {
        p_date: date,
        p_entries: entries,
        p_versions: Object.fromEntries(snapshot.map((t) => [t.id, t.version])),
      });
      if (error) throw error;
      await refresh();
      setDraft(null);
      toast({ variant: 'success', title: 'Updated ' + formatDayAndDate(date) });
    } finally {
      setSaving(false);
    }
  }
  function submit(entries: Slot[]) {
    void commit(entries, tasks).catch((err) => toast({ variant: 'error', title: toAppError(err).userMessage }));
  }
  function move(a: number, b: number) {
    if (a === b || a < 0 || saving || filter) return;
    try {
      submit(reorder(tasks.map(toSlot), a, b));
    } catch (err) {
      toast({ variant: 'error', title: toAppError(err).userMessage });
    }
  }
  async function override(restore = false) {
    if (saving) return;
    const end = holiday || date;
    const message = restore
      ? 'Restore the weekly template for this date?'
      : 'Mark ' +
        formatDayAndDate(date) +
        (end === date ? '' : ' through ' + formatDayAndDate(end)) +
        ' as rest? Untouched activities on these days will be removed.';
    if (!window.confirm(message)) return;
    setSaving(true);
    try {
      if (restore) await setDayOverride({ date, isRestDay: false });
      else {
        const { error } = await requireSupabase().rpc('set_holiday_range', { p_start: date, p_end: end });
        if (error) throw error;
      }
      setHoliday('');
      await refresh();
      toast({ variant: 'success', title: restore ? 'Template restored' : 'Rest scheduled' });
    } catch (err) {
      toast({ variant: 'error', title: 'Plan unchanged', description: toAppError(err).userMessage });
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <aside
        className={cn('min-w-0 space-y-4 xl:col-start-2 xl:row-start-1', !calendar && 'order-last xl:order-none')}
      >
        {calendar && <MonthPicker date={date} choose={choose} />}
        <section className="surface-card min-w-0 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <CalendarDays size={18} className="text-accent" />
            Day settings
          </h2>
          <p className="mt-2 text-xs text-muted">
            Library hours · {formatTime12h(prefs.start)} – {formatTime12h(prefs.end)}
          </p>
          <label className="mt-4 block">
            <span className="label">Plan date</span>
            <Picker type="date" className="field min-w-0" value={date} onChange={(e) => choose(e.target.value)} />
          </label>
          {!past && (
            <div className="mt-4 border-t border-line pt-4">
              <label className="block">
                <span className="label">Holiday through (optional)</span>
                <Picker
                  type="date"
                  className="field min-w-0"
                  value={holiday}
                  min={date}
                  max={addDaysKey(date, 365)}
                  onChange={(e) => setHoliday(e.target.value)}
                />
              </label>
              <p className="my-3 text-xs leading-relaxed text-muted">
                Rest days replace only untouched schedules. Recorded progress stays protected.
              </p>
              <Button
                className="w-full"
                disabled={saving || Boolean(holiday && (holiday < date || holiday > addDaysKey(date, 365)))}
                variant="secondary"
                onClick={() => void override()}
              >
                <Coffee size={16} />
                {holiday && holiday !== date ? 'Schedule holiday' : 'Make rest day'}
              </Button>
              {day.data?.plan?.is_rest_day && (
                <Button
                  variant="subtle"
                  disabled={saving}
                  className="mt-2 w-full"
                  onClick={() => void override(true)}
                >
                  Restore weekly template
                </Button>
              )}
            </div>
          )}
        </section>
      </aside>
      <section className="surface-card min-w-0 overflow-hidden xl:col-start-1 xl:row-start-1">
        <header className="space-y-3 border-b border-line p-4 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="mr-auto flex items-center gap-1">
              <Button
                size="icon-sm"
                aria-label="Previous day"
                variant="ghost"
                onClick={() => choose(addDaysKey(date, -1))}
              >
                <ChevronLeft size={16} />
              </Button>
              <h2 className="text-base font-semibold">{formatDayAndDate(date)}</h2>
              <Button
                size="icon-sm"
                aria-label="Next day"
                variant="ghost"
                onClick={() => choose(addDaysKey(date, 1))}
              >
                <ChevronRight size={16} />
              </Button>
            </div>
            {date !== today && (
              <Button size="sm" variant="ghost" onClick={() => choose(today)}>
                Today
              </Button>
            )}
            {!past && (
              <Button disabled={saving || loading || failed} onClick={() => edit()}>
                <Plus size={16} />
                Add activity
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>
              {items.length} activities · {formatDuration(total)} study time
            </span>
            <select
              className="field field-sm max-w-full sm:w-auto"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label="Filter by subject"
            >
              <option value="">All subjects</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </header>
        {failed ? (
          <Button variant="ghost" className="m-4" onClick={() => void (past ? history : day).refetch()}>
            Retry loading this day
          </Button>
        ) : loading ? (
          <div className="m-4 h-32 animate-pulse rounded-xl bg-surface-2" />
        ) : items.length === 0 ? (
          <p className="p-5 text-sm text-muted">
            {filter
              ? 'No matching sessions.'
              : past
                ? 'No sessions recorded.'
                : day.data?.plan?.is_rest_day
                  ? 'Rest day. Add an activity or restore the weekly template.'
                  : 'Add an activity to begin.'}
          </p>
        ) : (
          <ol className="divide-y divide-line/70 px-3 sm:px-4">
            {items.map((task, index) => {
              const locked =
                past ||
                task.status !== 'not_started' ||
                Boolean(task.actual_minutes || task.measured_seconds || task.attempted_questions);
              const subject = subjects.find((s) => s.id === task.subject_id);
              const movable = !locked && !saving && !filter;
              return (
                <li
                  key={task.id}
                  draggable={movable}
                  onDragStart={(e) => {
                    setDrag(index);
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragEnd={() => setDrag(-1)}
                  onDragOver={(e) => {
                    if (movable && drag >= 0) e.preventDefault();
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (movable) move(drag, index);
                    setDrag(-1);
                  }}
                  className={cn(
                    'task-face relative flex flex-wrap items-center gap-x-2 gap-y-1 py-3',
                    drag === index && 'slot-lift',
                  )}
                >
                  <GripVertical
                    size={15}
                    className={cn('hidden text-faint sm:block', movable ? 'cursor-grab' : 'invisible')}
                  />
                  <TaskStatusPicker task={task} compact />
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="font-mono text-[11px] text-muted">
                      {formatTime12h(task.scheduled_start)} – {formatTime12h(task.scheduled_end)} ·{' '}
                      {formatDuration(task.planned_minutes)}
                    </p>
                    <p className="mt-0.5 break-words text-sm font-medium">{task.activity_name}</p>
                    {subject && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                        <i
                          className="size-1.5 rounded-full"
                          style={{ background: subject.color ?? 'currentColor' }}
                        />
                        {subject.name}
                      </p>
                    )}
                  </div>
                  {!past && (
                    <div className="ml-auto flex flex-wrap items-center">
                      {date === today && !task.is_break && task.status !== 'rescheduled' && (
                        <Button
                          title="Focus timer"
                          aria-label={'Time ' + task.activity_name}
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => navigate('/timer?task=' + task.id)}
                        >
                          <Timer size={16} />
                        </Button>
                      )}
                      {!filter && !locked && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Move up"
                            aria-label={'Move ' + task.activity_name + ' up'}
                            disabled={!movable || index === 0}
                            onClick={() => move(index, index - 1)}
                          >
                            <ArrowUp size={15} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Move down"
                            aria-label={'Move ' + task.activity_name + ' down'}
                            disabled={!movable || index === items.length - 1}
                            onClick={() => move(index, index + 1)}
                          >
                            <ArrowDown size={15} />
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        title="Duplicate"
                        aria-label={'Duplicate ' + task.activity_name}
                        disabled={saving}
                        onClick={() => edit(task, true)}
                      >
                        <Copy size={15} />
                      </Button>
                      {!locked && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Edit"
                            aria-label={'Edit ' + task.activity_name}
                            disabled={saving}
                            onClick={() => edit(task)}
                          >
                            <Pencil size={15} />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            title="Remove"
                            aria-label={'Remove ' + task.activity_name}
                            disabled={saving}
                            onClick={() => {
                              if (window.confirm('Remove “' + task.activity_name + '” from this day only?'))
                                submit(tasks.filter((t) => t.id !== task.id).map(toSlot));
                            }}
                          >
                            <Trash2 size={15} />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
      {draft && (
        <SlotEditor
          draft={draft}
          subjects={subjects}
          date={date}
          saving={saving}
          close={() => setDraft(null)}
          submit={commit}
        />
      )}
    </div>
  );
}
