import { BreakStrip, TaskTopic } from './TaskContext';
import { isRestSlot } from '@/features/tasks/isRestSlot';
import type { WeeklyTopics } from '@/features/study-plan/weeklyTopics';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { ChevronDown, Pencil, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { TaskStatusPicker } from './StatusPicker';
import { TaskDetails } from './TaskDetails';
import { REASON_LABELS, TASK_STATUS_META } from '@/features/tasks/statusMeta';
import { formatDuration, formatTime12h } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import type { Subject, Task, Topic } from '@/types/database.types';

interface TaskRowProps {
  task: Task;
  embedded?: boolean;
  index?: number;
  isCurrent?: boolean;
  subjects: Subject[];
  topics: Topic[];
  onFocusTimer?: (task: Task) => void;
  onEdit?: () => void;
  weeklyTopics: WeeklyTopics;
}

/**
 * One row on the study timeline. Status is always editable here. Timer and
 * optional details are one tap away. Completed rows stay readable (no heavy
 * strike-through), and break rows are smaller and muted.
 */
export function TaskRow({
  embedded = false,
  task,
  index = 0,
  isCurrent = false,
  subjects,
  topics,
  onFocusTimer,
  onEdit,
  weeklyTopics,
}: TaskRowProps) {
  const [expanded, setExpanded] = useState(false);
  const subject = task.subject_id ? subjects.find((s) => s.id === task.subject_id) : undefined;
  const reason = task.missed_reason ? REASON_LABELS[task.missed_reason] : null;
  const completed = task.status === 'completed';

  const live = isCurrent && !task.is_break && !['completed', 'skipped', 'rescheduled'].includes(task.status);
  const Row = embedded ? motion.div : motion.li;
  if (isRestSlot(task))
    return (
      <Row>
        <BreakStrip task={task} />
      </Row>
    );
  return (
    <Row
      data-live-task={live || undefined}
      layout={embedded ? false : 'position'}
      initial={embedded ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.24,
        delay: Math.min(index * 0.025, 0.22),
        ease: [0.22, 1, 0.36, 1],
      }}
      className={cn(
        'group relative overflow-hidden rounded-xl border transition-colors duration-200',
        live
          ? 'border-accent/35 bg-accent/[0.055] shadow-[inset_0_0_0_1px_rgb(var(--accent)/0.08)]'
          : 'border-line/70 bg-surface/55 hover:border-line hover:bg-surface-2/55',
        task.is_break && 'border-dashed bg-transparent hover:bg-surface-2/35',
      )}
    >
      {live ? (
        <motion.span
          layoutId="timeline-current-bar"
          className="absolute bottom-3 left-0 top-3 w-[3px] rounded-r-full bg-accent"
          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
        />
      ) : null}

      <div
        data-done={completed}
        className={cn(
          'task-face relative flex items-start gap-2.5 px-2.5 py-3 sm:gap-3 sm:px-3.5',
          task.is_break && 'py-2.5',
        )}
      >
        <div className="task-state pt-0.5">
          <TaskStatusPicker task={task} compact={task.is_break} />
        </div>

        <div className="task-main min-w-0 flex-1">
          <div className="task-time flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-mono text-[10.5px] tabular-nums tracking-[-0.01em] text-faint">
              {formatTime12h(task.scheduled_start)} – {formatTime12h(task.scheduled_end)}
            </span>
            {live ? (
              <Badge variant="accent" className="gap-1 py-0 pl-1.5 pr-2">
                <span className="live-dot h-1.5 w-1.5 rounded-full bg-accent" />
                Live
              </Badge>
            ) : null}
            {task.is_break ? <Badge variant="outline">Optional</Badge> : null}
          </div>

          <p
            className={cn(
              'mt-1 break-words text-[13.5px] font-medium leading-snug tracking-[-0.005em] sm:text-sm',
              task.is_break ? 'text-[13px] font-normal text-muted' : 'text-ink',
              completed && !task.is_break && 'text-ink/75',
            )}
          >
            {task.activity_name.replace(/ · choose your topic$/i, '')}
          </p>

          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            {subject ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                <span
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: subject.color ?? 'rgb(var(--accent))',
                  }}
                />
                {subject.short_name || subject.name}
              </span>
            ) : null}
            <TaskTopic
              dashboard={embedded}
              task={task}
              subject={subject}
              topics={topics}
              weeklyTopics={weeklyTopics}
            />
            {task.original_task_id ? <Badge variant="info">Moved</Badge> : null}
            <span className="text-[11px] text-faint">{formatDuration(task.planned_minutes)} planned</span>
            {task.status !== 'partial' && task.status !== 'not_started' && (
              <span className={cn('text-xs font-medium', TASK_STATUS_META[task.status].textClass)}>
                {TASK_STATUS_META[task.status].label}
              </span>
            )}
            {Boolean(task.lost_minutes) && (
              <span className="text-xs text-muted">{task.lost_minutes}m lost</span>
            )}
            {task.status === 'partial' ? (
              <Badge variant="warning">{task.completion_percentage}% completed</Badge>
            ) : null}
            {reason && ['pending', 'not_done', 'skipped'].includes(task.status) ? (
              <Badge
                variant={task.status === 'slept' ? 'sleepy' : task.status === 'pending' ? 'orange' : 'danger'}
              >
                {reason}
              </Badge>
            ) : null}
            {task.actual_minutes > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-success/20 bg-success/[0.07] px-2 py-0.5 text-[10.5px] font-medium leading-4 text-success">
                <Timer className="h-3 w-3" />
                {formatDuration(task.actual_minutes)}{' '}
                {task.measured_seconds && Math.round(task.measured_seconds / 60) === task.actual_minutes
                  ? 'timed'
                  : 'estimated'}
              </span>
            ) : null}
          </div>

          {task.notes && !expanded ? (
            <p className="mt-1.5 line-clamp-1 text-[11.5px] leading-relaxed text-faint">{task.notes}</p>
          ) : null}
        </div>

        <div className="task-tools relative z-10 flex shrink-0 items-center gap-0.5">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              title="Edit this day's activity"
              aria-label={'Edit activity ' + task.activity_name}
              className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-accent/10 hover:text-accent active:scale-95"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          {!task.is_break && task.status !== 'rescheduled' && onFocusTimer ? (
            <button
              type="button"
              onClick={() => onFocusTimer(task)}
              title="Open focus timer for this activity"
              aria-label={`Open focus timer for ${task.activity_name}`}
              className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
            >
              <Timer className="h-4 w-4" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            title={expanded ? 'Hide details' : 'Add details (duration, questions, notes)'}
            aria-label={
              expanded ? `Hide details for ${task.activity_name}` : `Show details for ${task.activity_name}`
            }
            aria-expanded={expanded}
            className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-3 hover:text-ink active:scale-95"
          >
            <ChevronDown
              className={cn('h-4 w-4 transition-transform duration-200', expanded && 'rotate-180')}
            />
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            key="details"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="border-t border-line/70 px-3 pb-4 pt-3 sm:px-4 sm:pl-[3.4rem]">
              <TaskDetails task={task} />
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Row>
  );
}
