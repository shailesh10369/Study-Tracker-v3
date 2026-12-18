import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  CalendarClock,
  Smartphone,
  Check,
  Circle,
  CircleDot,
  Clock3,
  MoonStar,
  SkipForward,
  XCircle,
} from 'lucide-react';
import type { MissedReason, TaskStatus, TopicStatus } from '@/types/database.types';

export interface TaskStatusMeta {
  value: TaskStatus;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Solid colour for icons and rings. */
  colorClass: string;
  /** Soft tinted background chip. */
  bgClass: string;
  textClass: string;
  hex: string;
}

export const TASK_STATUS_META: Record<TaskStatus, TaskStatusMeta> = {
  not_started: {
    value: 'not_started',
    label: 'Not started',
    description: 'Default state',
    icon: Circle,
    colorClass: 'text-faint',
    bgClass: 'bg-surface-2',
    textClass: 'text-muted',
    hex: 'rgb(var(--faint))',
  },
  in_progress: {
    value: 'in_progress',
    label: 'In progress',
    description: 'Studying now',
    icon: Activity,
    colorClass: 'text-info',
    bgClass: 'bg-info/10',
    textClass: 'text-info',
    hex: 'rgb(var(--info))',
  },
  completed: {
    value: 'completed',
    label: 'Completed',
    description: 'Finished completely',
    icon: Check,
    colorClass: 'text-success',
    bgClass: 'bg-success/10',
    textClass: 'text-success',
    hex: 'rgb(var(--success))',
  },
  partial: {
    value: 'partial',
    label: 'Partially completed',
    description: 'Finished some portion',
    icon: CircleDot,
    colorClass: 'text-warning',
    bgClass: 'bg-warning/10',
    textClass: 'text-warning',
    hex: 'rgb(var(--warning))',
  },
  pending: {
    value: 'pending',
    label: 'Pending',
    description: 'Will complete later',
    icon: Clock3,
    colorClass: 'text-orange',
    bgClass: 'bg-orange/10',
    textClass: 'text-orange',
    hex: 'rgb(var(--orange))',
  },
  not_done: {
    value: 'not_done',
    label: 'Not done',
    description: 'Failed to complete',
    icon: XCircle,
    colorClass: 'text-danger',
    bgClass: 'bg-danger/10',
    textClass: 'text-danger',
    hex: 'rgb(var(--danger))',
  },
  slept: {
    value: 'slept',
    label: 'Slept',
    description: 'Missed because I slept',
    icon: MoonStar,
    colorClass: 'text-sleepy',
    bgClass: 'bg-sleepy/10',
    textClass: 'text-sleepy',
    hex: 'rgb(var(--sleepy))',
  },
  distracted: {
    value: 'distracted',
    label: 'Distracted',
    description: 'Lost focus',
    icon: Smartphone,
    colorClass: 'text-orange',
    bgClass: 'bg-orange/10',
    textClass: 'text-orange',
    hex: 'rgb(var(--orange))',
  },
  rescheduled: {
    value: 'rescheduled',
    label: 'Rescheduled',
    description: 'Move remaining work',
    icon: CalendarClock,
    colorClass: 'text-accent',
    bgClass: 'bg-accent/10',
    textClass: 'text-accent',
    hex: 'rgb(var(--accent))',
  },
  skipped: {
    value: 'skipped',
    label: 'Skipped',
    description: 'Intentionally skipped',
    icon: SkipForward,
    colorClass: 'text-muted',
    bgClass: 'bg-surface-3',
    textClass: 'text-muted',
    hex: 'rgb(var(--muted))',
  },
};

export const TASK_STATUS_ORDER: TaskStatus[] = [
  'completed',
  'partial',
  'pending',
  'skipped',
  'slept',
  'distracted',
  'not_started',
  'rescheduled',
  'in_progress',
  'not_done',
];

export const REASON_LABELS: Record<MissedReason, string> = {
  slept: 'Slept',
  tired: 'Tired',
  distracted: 'Distracted',
  personal_work: 'Personal work',
  coaching: 'Coaching',
  health: 'Health',
  insufficient_time: 'Insufficient time',
  other: 'Other',
};

export const TOPIC_STATUS_META: Record<TopicStatus, { label: string; className: string }> = {
  not_started: { label: 'Not started', className: 'border-line bg-surface-2 text-faint' },
  learning: { label: 'Learning', className: 'border-info/25 bg-info/10 text-info' },
  practicing: { label: 'Practicing', className: 'border-accent/25 bg-accent/10 text-accent' },
  completed: { label: 'Completed', className: 'border-success/25 bg-success/10 text-success' },
  needs_revision: { label: 'Needs revision', className: 'border-warning/25 bg-warning/10 text-warning' },
};

export const PARTIAL_PRESETS = [25, 50, 75] as const;
