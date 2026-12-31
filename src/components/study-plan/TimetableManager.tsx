import '@/pages/study-week.css';
import { usePlannerScroll } from './usePlannerScroll';
import { Picker } from '@/components/ui/Picker';
import { WeeklyTopicEditor } from './WeeklyTopicEditor';
import { weeklyTopicFor } from '@/features/study-plan/weeklyTopics';
import { usePreferences } from '@/features/records/usePreferences';
import { CopyDay } from './CopyDay';
import { WeekPicker } from './WeekPicker';
import { addCustomSubject } from '@/lib/database';
import { useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Copy,
  GripVertical,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useSubjectData, useTemplates } from '@/hooks/useStudyData';
import {
  deleteTimetableItem,
  queryKeys,
  reorderTimetableItem,
  saveTimetableItem,
  setDayOverride,
} from '@/lib/database';
import {
  formatDuration,
  formatTime12h,
  getDayOfWeek,
  getTodayKey,
  minutesToTime,
  timeToMinutes,
} from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import type { TimetableItem, TimetableTemplateWithItems } from '@/types/database.types';

const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const itemSchema = z
  .object({
    activity_name: z
      .string()
      .trim()
      .min(2, 'Enter an activity name.')
      .max(80, 'Keep the name under 80 characters.'),
    subject_id: z.string(),
    start_time: z.string().regex(/^\d{2}:\d{2}$/, 'Choose a start time.'),
    end_time: z.string().regex(/^\d{2}:\d{2}$/, 'Choose an end time.'),
    is_break: z.boolean(),
    notes: z.string().max(300, 'Keep notes under 300 characters.').optional(),
  })
  .refine((data) => timeToMinutes(data.end_time) > timeToMinutes(data.start_time), {
    message: 'End time must be after start time.',
    path: ['end_time'],
  });

type ItemForm = z.infer<typeof itemSchema>;

function timeOverlaps(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return timeToMinutes(aStart) < timeToMinutes(bEnd) && timeToMinutes(aEnd) > timeToMinutes(bStart);
}

export function TimetableManager({ initialDate }: { initialDate?: string }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const { prefs } = usePreferences(userId);
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: all = [], isLoading, isError, refetch } = useTemplates();
  const [view, setView] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [adding, addingSubject] = useState(false);
  const name =
    all.find((t) => !t.archived && t.plan_name === view)?.plan_name ??
    all.find((t) => t.is_active)?.plan_name ??
    'Bank exam';
  const templates = useMemo(
    () => all.filter((t) => !t.archived && (t.plan_name ?? 'Bank exam') === name),
    [all, name],
  );
  const { data: subjectData } = useSubjectData();
  const subjects = subjectData?.subjects ?? [];

  const [selectedDay, setSelectedDay] = useState(() => getDayOfWeek(initialDate ?? getTodayKey()));
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<TimetableItem | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  usePlannerScroll(!!draggedId);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [overrideDate, setOverrideDate] = useState(getTodayKey());
  const [overrideRest, setOverrideRest] = useState(false);
  const [overrideTemplateId, setOverrideTemplateId] = useState('');
  const [applyingOverride, setApplyingOverride] = useState(false);

  const orderedDays = useMemo(
    () =>
      DAY_ORDER.map((day) => templates.find((t) => t.day_of_week === day)).filter(
        Boolean,
      ) as TimetableTemplateWithItems[],
    [templates],
  );
  const dayMinutes = orderedDays.map((day) =>
    day.items.reduce((sum, slot) => sum + (slot.is_break ? 0 : slot.planned_minutes), 0),
  );
  const longestDay = Math.max(1, ...dayMinutes);
  const template = templates.find((t) => t.day_of_week === selectedDay) ?? null;
  const items = template?.items ?? [];
  const breakMinutes = items.filter((i) => i.is_break).reduce((sum, i) => sum + i.planned_minutes, 0);
  const academicMinutes = items.filter((i) => !i.is_break).reduce((sum, i) => sum + i.planned_minutes, 0);

  // Keep the override template aligned with the chosen date unless the user picks one.
  useEffect(() => {
    if (overrideRest || !overrideDate) return;
    if (overrideTemplateId && templates.some((t) => t.id === overrideTemplateId)) return;
    const match = templates.find((t) => t.day_of_week === getDayOfWeek(overrideDate));
    if (match) setOverrideTemplateId(match.id);
  }, [overrideDate, overrideRest, overrideTemplateId, templates]);

  const refreshTemplates = async () => {
    await queryClient.invalidateQueries({
      queryKey: queryKeys.templates(userId),
    });
  };

  // --- Add / edit dialog --------------------------------------------------
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<ItemForm>({
    resolver: zodResolver(itemSchema),
    defaultValues: {
      activity_name: '',
      subject_id: '',
      start_time: '12:30',
      end_time: '13:30',
      is_break: false,
      notes: '',
    },
  });

  const isBreakValue = watch('is_break');
  const startValue = watch('start_time');
  const endValue = watch('end_time');
  const formDuration =
    /^\d{2}:\d{2}$/.test(startValue) && /^\d{2}:\d{2}$/.test(endValue)
      ? timeToMinutes(endValue) - timeToMinutes(startValue)
      : 0;

  async function createSubject() {
    const label = newSubject.trim();
    if (!label || adding) return;
    addingSubject(true);
    try {
      const existing = subjects.find((s) => s.name.toLowerCase() === label.toLowerCase());
      const row = existing ?? (await addCustomSubject(userId, label));
      await queryClient.invalidateQueries({
        queryKey: queryKeys.subjects(userId),
      });
      setValue('subject_id', row.id, { shouldDirty: true });
      setNewSubject('');
    } catch {
      toast({ title: 'Could not add subject', variant: 'error' });
    } finally {
      addingSubject(false);
    }
  }
  const openNew = (copy?: TimetableItem) => {
    setNewSubject('');
    const last = items[items.length - 1];
    const start = last ? last.end_time.slice(0, 5) : '12:30';
    const startMin = Math.min(timeToMinutes(start), 22 * 60);
    const end = minutesToTime(Math.min(startMin + (copy?.planned_minutes ?? 60), 23 * 59));
    reset({
      activity_name: copy?.activity_name ?? '',
      subject_id: copy?.subject_id ?? '',
      start_time: minutesToTime(startMin),
      end_time: end,
      is_break: copy?.is_break ?? false,
      notes: copy?.notes ?? '',
    });
    setEditingItem(null);
    setDialogOpen(true);
  };

  const openEdit = (item: TimetableItem) => {
    setNewSubject('');
    reset({
      activity_name: item.activity_name,
      subject_id: item.subject_id ?? '',
      start_time: item.start_time.slice(0, 5),
      end_time: item.end_time.slice(0, 5),
      is_break: item.is_break,
      notes: item.notes ?? '',
    });
    setEditingItem(item);
    setDialogOpen(true);
  };

  const onSubmit = async (values: ItemForm) => {
    if (!template) return;
    clearErrors('start_time');
    const clash = items.find(
      (item) =>
        item.id !== editingItem?.id &&
        timeOverlaps(values.start_time, values.end_time, item.start_time, item.end_time),
    );
    if (clash) {
      setError('start_time', {
        type: 'manual',
        message: `This overlaps “${clash.activity_name}” (${formatTime12h(clash.start_time)} – ${formatTime12h(clash.end_time)}).`,
      });
      return;
    }
    const subjectId = values.is_break ? null : values.subject_id || null;
    const subjectSlug = subjects.find((s) => s.id === subjectId)?.slug;
    const inferredTopicKey =
      (editingItem?.subject_id === subjectId ? editingItem?.topic_key : null) ??
      (subjectSlug === 'maths' && /concept|question practice/i.test(values.activity_name)
        ? 'maths_focus'
        : null);
    try {
      await saveTimetableItem(userId, {
        id: editingItem?.id,
        template_id: template.id,
        subject_id: subjectId,
        activity_name: values.activity_name,
        start_time: values.start_time,
        end_time: values.end_time,
        is_break: values.is_break,
        topic_key: values.is_break ? null : inferredTopicKey,
        notes: values.notes?.trim() || null,
      });
      await refreshTemplates();
      setDialogOpen(false);
      toast({
        variant: 'success',
        title: editingItem ? 'Activity updated' : 'Activity added',
        description: 'Saved to ' + name + '. Existing daily plans stay intact.',
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not save the activity',
        description: toAppError(error).userMessage,
      });
    }
  };

  // --- Reorder and drag / drop ------------------------------------------
  const moveContent = async (fromIndex: number, toIndex: number) => {
    if (reordering || fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || toIndex >= items.length)
      return;
    setReordering(true);
    try {
      const direction = toIndex > fromIndex ? 'down' : 'up';
      const steps = Math.abs(toIndex - fromIndex);
      // Time slots stay fixed. Activity content swaps one adjacent slot at a time.
      const slotIds = [items[fromIndex].id];
      for (let step = 1; step < steps; step += 1) {
        slotIds.push(items[fromIndex + (direction === 'down' ? step : -step)].id);
      }
      for (const slotId of slotIds) {
        await reorderTimetableItem(slotId, direction);
      }
      await refreshTemplates();
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not reorder activities',
        description: toAppError(error).userMessage,
      });
    } finally {
      setReordering(false);
    }
  };

  // --- Delete ------------------------------------------------------------
  const handleDelete = async (itemId: string) => {
    try {
      await deleteTimetableItem(userId, itemId);
      await refreshTemplates();
      setConfirmingId(null);
      toast({
        variant: 'success',
        title: 'Activity removed from this template',
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not remove the activity',
        description: toAppError(error).userMessage,
      });
    }
  };

  // --- Day override ------------------------------------------------------
  const applyOverride = async () => {
    if (!overrideDate || overrideDate < getTodayKey()) {
      toast({ variant: 'warning', title: 'Choose a date for the override.' });
      return;
    }
    if (!overrideRest && !overrideTemplateId) {
      toast({
        variant: 'warning',
        title: 'Choose a template or mark the day as rest.',
      });
      return;
    }
    if (
      !window.confirm(
        'Replace the untouched schedule for ' + overrideDate + '? This leaves the weekly template unchanged.',
      )
    )
      return;
    setApplyingOverride(true);
    try {
      await setDayOverride({
        date: overrideDate,
        isRestDay: overrideRest,
        templateId: overrideRest ? null : overrideTemplateId,
      });
      await queryClient.invalidateQueries({ queryKey: ['day', userId] });
      await queryClient.invalidateQueries({ queryKey: ['task-range', userId] });
      toast({
        variant: 'success',
        title: overrideRest ? 'Rest day applied' : 'Temporary timetable applied',
        description: 'Only this date changed. Templates and other days stay the same.',
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Override not applied',
        description: toAppError(error).userMessage,
      });
    } finally {
      setApplyingOverride(false);
    }
  };

  if (isError) return <Button onClick={() => void refetch()}>Retry loading templates</Button>;
  if (isLoading) {
    return (
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="surface-card h-[420px] animate-pulse-soft" />
        <div className="surface-card h-[280px] animate-pulse-soft" />
      </div>
    );
  }

  return (
    <>
      <WeekPicker
        all={all}
        name={name}
        select={(s) => {
          setView(s);
          setOverrideTemplateId('');
          setConfirmingId(null);
        }}
        refresh={refreshTemplates}
      />
      <div className="week-handoff grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="surface-card min-w-0 overflow-hidden">
          <div className="border-b border-line/70 p-3 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
                  Weekly templates
                </p>
                <h2 className="mt-1 text-[17px] font-semibold tracking-[-0.02em] text-ink">
                  {template?.name ?? 'Timetable'}
                </h2>
                <p className="mt-0.5 text-[11.5px] text-faint">
                  {items.length} {items.length === 1 ? 'item' : 'items'} · {formatDuration(academicMinutes)}{' '}
                  academic
                  {breakMinutes > 0 ? ` · ${formatDuration(breakMinutes)} breaks` : ''}
                </p>
              </div>
              <div className="template-actions flex flex-wrap gap-2">
                <WeeklyTopicEditor />
                {template && !!items.length && (
                  <CopyDay source={template} days={orderedDays} refresh={refreshTemplates} />
                )}
                <Button size="sm" onClick={() => openNew()} disabled={!template}>
                  <Plus className="h-4 w-4" /> Add activity
                </Button>
              </div>
            </div>

            <div
              className="week-switcher no-scrollbar -mx-1 mt-4 flex gap-1.5 overflow-x-auto px-1 pb-0.5"
              role="tablist"
              aria-label="Templates by weekday"
            >
              {orderedDays.map((dayTemplate, index) => {
                const active = dayTemplate.day_of_week === selectedDay;
                const weekend = dayTemplate.is_weekend;
                return (
                  <button
                    key={dayTemplate.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    title={
                      DAY_SHORT[dayTemplate.day_of_week] +
                      ' · ' +
                      formatDuration(dayMinutes[index]) +
                      ' study'
                    }
                    onClick={() => setSelectedDay(dayTemplate.day_of_week)}
                    className={cn(
                      'study-week-day focus-ring relative flex h-[62px] w-[72px] shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl border text-center transition-colors',
                      active
                        ? 'border-accent/35 bg-accent/10 text-ink'
                        : 'border-line/80 bg-surface-2/40 text-muted hover:border-line hover:bg-surface-2 hover:text-ink',
                    )}
                  >
                    <span className="day-load" aria-hidden="true">
                      <span
                        style={{
                          height: (dayMinutes[index] * 100) / longestDay + '%',
                        }}
                      />
                    </span>
                    <span className={cn('font-semibold text-xs', weekend && 'text-orange')}>
                      {DAY_SHORT[dayTemplate.day_of_week]}
                    </span>
                    <span className="day-hours">
                      {dayMinutes[index] ? formatDuration(dayMinutes[index]) : 'Open'}
                    </span>
                    {active ? (
                      <motion.span
                        layoutId="template-day-dot"
                        className="absolute -bottom-[1px] h-[2px] w-6 rounded-full bg-accent"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 sm:p-4">
            {items.length === 0 ? (
              <div className="rounded-xl border border-dashed border-line px-4 py-10 text-center">
                <p className="text-sm font-medium text-ink">No activities in this template</p>
                <p className="mt-1 text-xs text-muted">
                  Add an activity here, or open a scheduled day and choose Copy day.
                </p>
              </div>
            ) : (
              <ol className="task-scroll space-y-2">
                {items.map((item, index) => {
                  const subject = item.subject_id
                    ? subjects.find((s) => s.id === item.subject_id)
                    : undefined;
                  const focus = weeklyTopicFor(subject, selectedDay, prefs.weeklyTopics, item.topic_key);
                  const confirming = confirmingId === item.id;
                  return (
                    <li
                      key={item.id}
                      draggable={!reordering}
                      onDragStart={(event) => {
                        setDraggedId(item.id);
                        event.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(event) => {
                        if (!draggedId || draggedId === item.id) return;
                        event.preventDefault();
                        setDragOverId(item.id);
                      }}
                      onDragLeave={() => {
                        if (dragOverId === item.id) setDragOverId(null);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        const from = items.findIndex((i) => i.id === draggedId);
                        const to = items.findIndex((i) => i.id === item.id);
                        setDraggedId(null);
                        setDragOverId(null);
                        if (from >= 0 && to >= 0 && from !== to) void moveContent(from, to);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      className={cn(
                        'lift-slot',
                        'flex flex-wrap items-center gap-2 rounded-xl border border-line/75 bg-surface-2/35 px-2.5 py-2.5 transition-colors sm:gap-3 sm:px-3',
                        draggedId === item.id && 'slot-lift',
                        dragOverId === item.id && 'slot-target',
                        item.is_break && 'border-dashed bg-transparent',
                      )}
                    >
                      <span
                        className="hidden cursor-grab text-faint active:cursor-grabbing sm:block"
                        title="Drag to reorder"
                      >
                        <GripVertical className="h-4 w-4" />
                      </span>

                      <div className="hidden w-[148px] shrink-0 sm:block">
                        <p className="whitespace-nowrap font-mono text-[11px] tabular-nums text-muted">
                          {formatTime12h(item.start_time)} – {formatTime12h(item.end_time)}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-faint">
                          {formatDuration(item.planned_minutes)}
                        </p>
                      </div>

                      <div className="min-w-0 flex-1 basis-32">
                        <div className="flex items-center gap-2 sm:hidden">
                          <span className="font-mono text-[10.5px] tabular-nums text-faint">
                            {formatTime12h(item.start_time)} – {formatTime12h(item.end_time)}
                          </span>
                          <span className="text-[10.5px] text-faint">
                            · {formatDuration(item.planned_minutes)}
                          </span>
                        </div>
                        <p
                          title={item.activity_name}
                          className={cn(
                            'mt-0.5 break-words text-[13.5px] font-medium leading-snug sm:mt-0',
                            item.is_break ? 'text-muted' : 'text-ink',
                          )}
                        >
                          {item.activity_name}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {item.is_break ? (
                            <Badge variant="outline" className="gap-1">
                              <Coffee className="h-3 w-3" /> Break
                            </Badge>
                          ) : subject ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{
                                  backgroundColor: subject.color ?? 'rgb(var(--accent))',
                                }}
                              />
                              {subject.short_name || subject.name}
                            </span>
                          ) : (
                            <span className="text-[11px] text-faint">General</span>
                          )}
                          {focus && !item.is_break && (
                            <span className="min-w-0 break-words text-xs text-accent">
                              Weekly focus · {focus}
                            </span>
                          )}
                          {item.topic_key === 'maths_focus' ? (
                            <Badge
                              variant="accent"
                              title="Concept learning and question practice share one Maths topic each day"
                            >
                              Shared Maths topic
                            </Badge>
                          ) : null}
                        </div>
                      </div>

                      <div className="ml-auto flex flex-wrap items-center gap-0.5">
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          title="Duplicate"
                          aria-label={`Duplicate ${item.activity_name}`}
                          onClick={() => openNew(item)}
                        >
                          <Copy size={15} />
                        </Button>
                        <button
                          type="button"
                          aria-label={`Move ${item.activity_name} up`}
                          title="Move up"
                          disabled={index === 0 || reordering}
                          onClick={() => void moveContent(index, index - 1)}
                          className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                        >
                          <ChevronUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${item.activity_name} down`}
                          title="Move down"
                          disabled={index === items.length - 1 || reordering}
                          onClick={() => void moveContent(index, index + 1)}
                          className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink disabled:pointer-events-none disabled:opacity-30"
                        >
                          <ChevronDown className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Edit ${item.activity_name}`}
                          title="Edit activity"
                          onClick={() => openEdit(item)}
                          className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        {confirming ? (
                          <>
                            <button
                              type="button"
                              aria-label="Confirm delete"
                              title="Confirm remove"
                              onClick={() => void handleDelete(item.id)}
                              className="focus-ring grid h-8 w-8 place-items-center rounded-lg bg-danger/12 text-danger transition-colors hover:bg-danger/20"
                            >
                              <Check className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              aria-label="Cancel delete"
                              title="Cancel"
                              onClick={() => setConfirmingId(null)}
                              className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint hover:bg-surface-3 hover:text-ink"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Remove ${item.activity_name}`}
                            title="Remove activity"
                            onClick={() => setConfirmingId(item.id)}
                            className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            <p className="mt-3 flex items-start gap-1.5 px-1 text-[11px] leading-relaxed text-faint">
              <RefreshCw className="mt-0.5 h-3 w-3 shrink-0" />
              Drag rows on desktop or use the arrows on any device. Reordering swaps activity content between
              time slots. Template changes apply to future generated days and never rewrite completed history.
            </p>
          </div>
        </section>

        <aside className="surface-card p-5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">One-day override</p>
          <h3 className="mt-1 text-[15px] font-semibold tracking-[-0.01em] text-ink">
            Rest day or borrowed template
          </h3>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Change one date only. If that day already has recorded progress, it will stay untouched and you
            will see a message.
          </p>

          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="label">Date</span>
              <Picker
                type="date"
                value={overrideDate}
                onChange={(event) => {
                  const nextDate = event.target.value;
                  setOverrideDate(nextDate);
                  if (!overrideRest) {
                    const match = templates.find((t) => t.day_of_week === getDayOfWeek(nextDate));
                    if (match) setOverrideTemplateId(match.id);
                  }
                }}
                className="field"
              />
            </label>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/45 px-3 py-2.5">
              <div>
                <p className="text-[13px] font-medium text-ink">Mark as rest day</p>
                <p className="text-[11px] text-faint">No academic sessions required.</p>
              </div>
              <Switch
                checked={overrideRest}
                onCheckedChange={setOverrideRest}
                ariaLabel="Mark this date as a rest day"
              />
            </div>

            {!overrideRest ? (
              <label className="block">
                <span className="label">Use template</span>
                <select
                  value={overrideTemplateId}
                  onChange={(event) => setOverrideTemplateId(event.target.value)}
                  className="field"
                >
                  <option value="">Choose a template</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} · {t.is_weekend ? 'weekend' : 'weekday'} · {t.items.length} items
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            <Button className="w-full" onClick={() => void applyOverride()} loading={applyingOverride}>
              {overrideRest ? 'Apply rest day' : 'Apply template to this date'}
            </Button>
          </div>

          <div className="mt-4 rounded-xl border border-line/70 bg-surface-2/35 p-3">
            <p className="text-[11px] font-semibold text-muted">How generation works</p>
            <ul className="mt-1.5 space-y-1 text-[11px] leading-relaxed text-faint">
              <li>• Each weekday has its own editable template.</li>
              <li>• Use Make default to schedule a saved week for new dates.</li>
              <li>• A day&apos;s plan is created once and never duplicated.</li>
              <li>• An existing day with progress is never regenerated.</li>
            </ul>
          </div>
        </aside>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingItem ? 'Edit activity' : 'Add activity'}</DialogTitle>
            <DialogDescription>
              {template?.name} template ·{' '}
              {editingItem ? 'Updates apply to future days.' : 'Choose a time slot and activity.'}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-3.5" noValidate>
            <label className="block">
              <span className="label">Activity name</span>
              <input
                {...register('activity_name')}
                placeholder="e.g. Maths concept learning"
                className="field"
                autoComplete="off"
              />
              {errors.activity_name ? (
                <p className="mt-1 text-[11px] text-danger">{errors.activity_name.message}</p>
              ) : null}
            </label>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/45 px-3 py-2.5">
              <div>
                <p className="text-[13px] font-medium text-ink">This is a break</p>
                <p className="text-[11px] text-faint">
                  Breaks are shown on the timeline but excluded from completion.
                </p>
              </div>
              <Switch
                checked={isBreakValue}
                onCheckedChange={(checked) => setValue('is_break', checked, { shouldDirty: true })}
                ariaLabel="Mark activity as a break"
              />
            </div>

            <label className="block">
              <span className="label">Subject</span>
              <select
                {...register('subject_id')}
                value={watch('subject_id') ?? ''}
                className="field"
                disabled={isBreakValue}
              >
                <option value="">No subject / general</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </label>

            {!isBreakValue && (
              <div className="flex items-center gap-2">
                <input
                  className="field min-w-0"
                  aria-label="New subject name"
                  placeholder="New subject, e.g. Physics"
                  maxLength={60}
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void createSubject();
                    }
                  }}
                />
                <Button
                  type="button"
                  variant="secondary"
                  loading={adding}
                  disabled={!newSubject.trim()}
                  onClick={() => void createSubject()}
                >
                  Add subject
                </Button>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="label">Start time</span>
                <Picker
                  type="time"
                  {...register('start_time')}
                  value={startValue}
                  className="field font-mono"
                />
                {errors.start_time ? (
                  <p className="mt-1 text-[11px] text-danger">{errors.start_time.message}</p>
                ) : null}
              </label>
              <label className="block">
                <span className="label">End time</span>
                <Picker type="time" {...register('end_time')} value={endValue} className="field font-mono" />
                {errors.end_time ? (
                  <p className="mt-1 text-[11px] text-danger">{errors.end_time.message}</p>
                ) : null}
              </label>
            </div>
            <p className="-mt-1.5 text-[11px] text-faint">
              {formDuration > 0
                ? `Duration: ${formatDuration(formDuration)}`
                : 'End time must be after start time.'}
            </p>

            <label className="block">
              <span className="label">Notes (optional)</span>
              <input
                {...register('notes')}
                placeholder="e.g. focus on Percentage and Ratio"
                className="field"
              />
              {errors.notes ? <p className="mt-1 text-[11px] text-danger">{errors.notes.message}</p> : null}
            </label>

            <DialogFooter>
              <Button variant="ghost" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={adding} loading={isSubmitting}>
                {editingItem ? 'Save changes' : 'Add activity'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
