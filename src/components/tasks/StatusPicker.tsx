import { Picker } from '@/components/ui/Picker';
import { useState } from 'react';
import { ArrowRight, CalendarDays, Check, LoaderCircle } from 'lucide-react';
import { AnimatedPopover } from '@/components/ui/animated-popover';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useToast } from '@/components/ui/useToast';
import { StatusIcon } from './status-icon';
import { useTaskActions } from '@/features/tasks/useTaskActions';
import {
  PARTIAL_PRESETS,
  REASON_LABELS,
  TASK_STATUS_META,
  TASK_STATUS_ORDER,
} from '@/features/tasks/statusMeta';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { addDaysKey, formatDayAndDate, formatTime12h, getTodayKey } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import type { MissedReason, Task, TaskPatch, TaskStatus } from '@/types/database.types';

interface StatusPickerProps {
  task: Task;
  compact?: boolean;
  coverRow?: boolean;
}

const EXTRA_STATUSES: TaskStatus[] = ['pending', 'not_done', 'skipped', 'slept', 'distracted'];
const REASON_VALUES = Object.keys(REASON_LABELS) as MissedReason[];

/**
 * Two-click status picker. Desktop uses a compact animated popover; mobile
 * opens a spring-animated bottom sheet. Selecting a normal status saves
 * immediately. Partial shows percentage controls. Pending and missed
 * statuses keep the panel open for optional reason or reschedule actions.
 */
export function TaskStatusPicker({ task, compact = false, coverRow = false }: StatusPickerProps) {
  const isMobile = useMediaQuery('(max-width: 767px)');
  const { updateTask, rescheduleTask, isUpdating } = useTaskActions();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [partialOpen, setPartialOpen] = useState(false);
  const [partialValue, setPartialValue] = useState(50);
  const [customDate, setCustomDate] = useState('');

  const [moving, setMoving] = useState(false);
  const [lost, setLost] = useState('');
  const meta = TASK_STATUS_META[task.status];
  const earliest = task.scheduled_date < getTodayKey() ? getTodayKey() : addDaysKey(task.scheduled_date, 1);

  const openPicker = (next: boolean) => {
    if (next) {
      setPartialOpen(task.status === 'partial');
      setPartialValue(task.status === 'partial' ? task.completion_percentage : 50);
      setCustomDate('');
      setMoving(false);
      setLost(task.lost_minutes ? String(task.lost_minutes) : '');
    }
    setOpen(next);
  };

  const saveUpdate = async (patch: TaskPatch, closeAfter: boolean, announce = true) => {
    const previous: TaskPatch = {
      status: task.status,
      completion_percentage: task.completion_percentage,
      missed_reason: task.missed_reason,
      lost_minutes: task.lost_minutes ?? 0,
    };
    try {
      const result = await updateTask({ task, patch });
      if (closeAfter) setOpen(false);
      if (!announce) return result;

      const nextStatus = patch.status ?? task.status;
      const title =
        nextStatus === 'completed'
          ? 'Great work — marked complete'
          : nextStatus === 'slept'
            ? 'Marked as slept / overslept'
            : `Marked as ${TASK_STATUS_META[nextStatus].label}`;
      toast({
        variant: 'success',
        title,
        description:
          nextStatus === 'slept'
            ? 'Reason recorded as sleep. Any earlier partial progress is kept.'
            : undefined,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              const undone = await updateTask({ task: result.task, patch: previous });
              if (!undone.queued) toast({ variant: 'success', title: 'Status restored' });
            } catch {
              // The mutation hook already shows a clear error toast.
            }
          },
        },
      });
      return result;
    } catch {
      // useTaskActions rolls back the optimistic change and shows the error.
      return null;
    }
  };

  const handleStatusClick = async (status: TaskStatus) => {
    setMoving(status === 'rescheduled');
    if (status === 'rescheduled') {
      setPartialOpen(false);
      return;
    }
    if (task.status !== status) setLost('');
    if (status === 'partial') {
      setPartialOpen(true);
      setPartialValue(task.status === 'partial' ? task.completion_percentage : 50);
      return;
    }
    setPartialOpen(false);
    await saveUpdate({ status }, !EXTRA_STATUSES.includes(status));
  };

  const savePartial = async (value: number) => {
    const percent = Math.max(1, Math.min(99, Math.round(value)));
    const result = await saveUpdate({ status: 'partial', completion_percentage: percent }, true);
    if (result && !result.queued) {
      setPartialOpen(false);
    }
  };

  const saveReason = async (reason: MissedReason) => {
    if (task.missed_reason === reason) return;
    try {
      await updateTask({ task, patch: { missed_reason: reason } });
    } catch {
      // error toast is handled by the mutation hook
    }
  };

  const moveTo = async (date: string) => {
    if (!date || date < earliest) {
      toast({ variant: 'warning', title: 'Choose a date from today onwards, after the original date.' });
      return;
    }
    try {
      const result = await rescheduleTask({ task, targetDate: date });
      setOpen(false);
      if (!result.queued) {
        toast({
          variant: 'success',
          title: `Moved to ${formatDayAndDate(date)}`,
          description: result.continuation
            ? `Scheduled at ${formatTime12h(result.continuation.scheduled_start)}. The original progress is preserved.`
            : 'Your previous progress is preserved.',
        });
      }
    } catch {
      // error toast is handled by the mutation hook; keep the panel open
    }
  };

  if (task.status === 'rescheduled') {
    return (
      <span className="grid h-9 w-9 place-items-center" title="Change the linked activity on its new date">
        <StatusIcon status={task.status} />
        <span className="sr-only">Rescheduled</span>
      </span>
    );
  }
  const trigger = (
    <button
      type="button"
      aria-label={`Change status for ${task.activity_name}. Current status: ${meta.label}`}
      title={`Status: ${meta.label}`}
      className={cn(
        'focus-ring -ml-1 grid shrink-0 place-items-center rounded-full transition-colors hover:bg-surface-3 active:scale-95',
        compact ? 'h-8 w-8' : 'h-9 w-9',
      )}
    >
      <StatusIcon
        status={task.status}
        completionPercentage={task.completion_percentage}
        size={compact ? 18 : 22}
      />
    </button>
  );

  const body = (
    <div>
      {!isMobile ? (
        <div className="px-2.5 pb-2 pt-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Task status</p>
          <p className="mt-0.5 truncate text-[13px] font-medium text-ink">{task.activity_name}</p>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1">
        {TASK_STATUS_ORDER.map((status) => {
          const item = TASK_STATUS_META[status];
          const active = moving
            ? status === 'rescheduled'
            : partialOpen
              ? status === 'partial'
              : task.status === status;
          return (
            <button
              key={status}
              type="button"
              disabled={isUpdating || (status === 'rescheduled' && task.status === 'completed')}
              title={item.description}
              onClick={() => void handleStatusClick(status)}
              className={cn(
                'focus-ring flex min-h-12 w-full items-center gap-2 rounded-xl px-2 py-2 text-left transition-colors duration-150 disabled:opacity-60',
                active ? 'bg-accent/10' : 'hover:bg-surface-3/70',
              )}
            >
              <StatusIcon
                status={status}
                completionPercentage={
                  status === 'partial' ? (partialOpen ? partialValue : task.completion_percentage || 50) : 0
                }
                size={22}
                animate={false}
              />
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    'block text-[13px] font-medium leading-4',
                    active ? 'text-ink' : 'text-ink/90',
                  )}
                >
                  {item.label}
                </span>
              </span>
              {active && !partialOpen ? <Check className="h-4 w-4 shrink-0 text-accent" /> : null}
            </button>
          );
        })}
      </div>

      {partialOpen ? (
        <div className="mt-2 rounded-xl border border-warning/25 bg-warning/[0.055] p-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-xs font-semibold text-ink">How much did you finish?</p>
            <span className="font-mono text-sm font-semibold tabular-nums text-warning">{partialValue}%</span>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {PARTIAL_PRESETS.map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant="secondary"
                disabled={isUpdating}
                onClick={() => void savePartial(preset)}
                className={cn(
                  'font-mono tabular-nums',
                  partialValue === preset && 'border-warning/40 bg-warning/10 text-warning',
                )}
              >
                {preset}%
              </Button>
            ))}
          </div>
          <div className="mt-3 px-0.5">
            <Slider
              value={partialValue}
              min={1}
              max={99}
              step={1}
              onValueChange={setPartialValue}
              ariaLabel="Custom completion percentage"
            />
            <div className="mt-1 flex justify-between text-[10px] tabular-nums text-faint">
              <span>1%</span>
              <span>Custom</span>
              <span>99%</span>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2.5 w-full border-warning/30 bg-warning/10 text-warning hover:bg-warning/20"
            disabled={isUpdating}
            onClick={() => void savePartial(partialValue)}
          >
            {isUpdating && partialOpen ? <LoaderCircle className="h-3.5 w-3.5 animate-spin" /> : null}
            Save {partialValue}% complete
          </Button>
        </div>
      ) : null}

      {!moving && !partialOpen && (task.status === 'slept' || task.status === 'distracted') ? (
        <div className="mt-2 rounded-xl border border-line p-3 text-xs">
          <p className="mb-2 text-muted">Reason saved. Lost time is excluded from study time.</p>
          <div className="flex items-end gap-2">
            <label className="flex-1">
              <span className="label">Lost minutes (optional)</span>
              <input
                className="field"
                type="number"
                min={0}
                step={1}
                max={1440}
                inputMode="numeric"
                value={lost}
                placeholder="0"
                onChange={(event) => setLost(event.target.value)}
              />
            </label>
            <Button
              variant="secondary"
              disabled={
                isUpdating || !Number.isInteger(Number(lost)) || Number(lost) < 0 || Number(lost) > 1440
              }
              onClick={() => void saveUpdate({ lost_minutes: Number(lost) }, true)}
            >
              Save
            </Button>
          </div>
        </div>
      ) : null}

      {!partialOpen && (task.status === 'pending' || moving) ? (
        <div className="mt-2 rounded-xl border border-orange/25 bg-orange/[0.055] p-3">
          <p className="text-xs font-semibold text-ink">What next?</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
            Move the remaining work to the first free block on a later date.
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <Button size="sm" variant="secondary" onClick={() => setOpen(false)}>
              Keep as is
            </Button>
            <Button size="sm" variant="secondary" disabled={isUpdating} onClick={() => void moveTo(earliest)}>
              <ArrowRight className="h-3.5 w-3.5" />
              {earliest === getTodayKey() ? 'Today' : 'Tomorrow'}
            </Button>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <label className="relative min-w-0 flex-1">
              <span className="sr-only">Choose another date</span>
              <CalendarDays className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-faint" />
              <Picker
                type="date"
                value={customDate}
                min={earliest}
                onChange={(event) => setCustomDate(event.target.value)}
                className="field field-sm w-full pl-8"
              />
            </label>
            <Button
              size="sm"
              variant="secondary"
              disabled={!customDate || isUpdating}
              onClick={() => void moveTo(customDate)}
            >
              Move
            </Button>
          </div>
        </div>
      ) : null}

      {!moving && !partialOpen && (task.status === 'not_done' || task.status === 'skipped') ? (
        <div className="mt-2 rounded-xl border border-line bg-surface/70 p-3">
          <p className="text-xs font-semibold text-ink">
            Reason <span className="font-normal text-faint">(optional)</span>
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {REASON_VALUES.map((reason) => {
              const active = task.missed_reason === reason;
              return (
                <button
                  key={reason}
                  type="button"
                  disabled={isUpdating}
                  onClick={() => void saveReason(reason)}
                  className={cn(
                    'focus-ring rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-60',
                    active
                      ? 'border-accent/35 bg-accent/12 text-accent'
                      : 'border-line bg-surface-2 text-muted hover:border-faint/40 hover:text-ink',
                  )}
                >
                  {REASON_LABELS[reason]}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
            Add a short note from the details arrow on the task row.
          </p>
        </div>
      ) : null}

      <p className="px-2 pb-1 pt-2 text-[10.5px] text-faint">Status changes save automatically.</p>
    </div>
  );

  const rowTrigger = coverRow && (
    <button
      type="button"
      className="task-hit"
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={'Choose status for ' + task.activity_name}
      disabled={isUpdating}
      onClick={() => openPicker(true)}
    />
  );
  if (isMobile) {
    return (
      <>
        {rowTrigger}
        <span onClick={() => openPicker(true)}>{trigger}</span>
        <BottomSheet
          open={open}
          onOpenChange={openPicker}
          title="Update status"
          description={task.activity_name}
        >
          {body}
        </BottomSheet>
      </>
    );
  }

  return (
    <>
      {rowTrigger}
      <AnimatedPopover
        open={open}
        onOpenChange={openPicker}
        trigger={trigger}
        align="start"
        side="bottom"
        sideOffset={6}
        className="w-[336px] max-h-[min(74dvh,620px)] overflow-y-auto p-2"
      >
        {body}
      </AnimatedPopover>
    </>
  );
}
