import { motion, useReducedMotion } from 'motion/react';
import { TASK_STATUS_META } from '@/features/tasks/statusMeta';
import type { TaskStatus } from '@/types/database.types';
import { cn } from '@/lib/utils';

interface StatusIconProps {
  status: TaskStatus;
  completionPercentage?: number;
  className?: string;
  size?: number;
  /** Disable entrance drawing (useful in dense lists). */
  animate?: boolean;
}

/**
 * Status glyph for a task. Completed draws its checkmark, partial draws a
 * completion arc, in-progress breathes gently. Colours mirror the status menu.
 */
export function StatusIcon({
  status,
  completionPercentage = 0,
  className,
  size = 20,
  animate = true,
}: StatusIconProps) {
  const reduce = useReducedMotion();
  const meta = TASK_STATUS_META[status];
  const motionOn = animate && !reduce;

  if (status === 'completed') {
    return (
      <svg
        key="completed"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={cn('shrink-0 text-success', className)}
        aria-hidden="true"
      >
        <motion.circle
          cx="12"
          cy="12"
          r="9.2"
          fill="rgb(var(--success) / 0.12)"
          stroke="currentColor"
          strokeWidth="1.5"
          initial={motionOn ? { scale: 0.7, opacity: 0.4 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 500, damping: 26 }}
          style={{ transformOrigin: 'center' }}
        />
        <motion.path
          d="M7.8 12.3 10.7 15.1 16.3 8.9"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={motionOn ? { pathLength: 0 } : false}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1], delay: 0.03 }}
        />
      </svg>
    );
  }

  if (status === 'partial') {
    const pct = Math.max(1, Math.min(99, completionPercentage || 50));
    const circumference = 2 * Math.PI * 8;
    return (
      <svg
        key="partial"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={cn('shrink-0 -rotate-90 text-warning', className)}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2.2" />
        <motion.circle
          cx="12"
          cy="12"
          r="8"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={motionOn ? { strokeDashoffset: circumference } : false}
          animate={{ strokeDashoffset: circumference * (1 - pct / 100) }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        />
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
      </svg>
    );
  }

  const Icon = meta.icon;
  return (
    <span
      className={cn('relative inline-flex shrink-0 items-center justify-center', meta.colorClass, className)}
      aria-hidden="true"
    >
      <Icon
        width={size}
        height={size}
        strokeWidth={status === 'not_started' ? 1.7 : 2}
        className={status === 'in_progress' ? 'animate-pulse-soft' : undefined}
      />
      {status === 'in_progress' ? (
        <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-info shadow-[0_0_0_2px_rgb(var(--surface))]" />
      ) : null}
    </span>
  );
}
