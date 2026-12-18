import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';
import { useEffect, useState, type ReactNode } from 'react';
import { clamp } from '@/lib/calculations';
import { cn } from '@/lib/utils';

interface ProgressRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  className?: string;
  trackClassName?: string;
  indicatorClassName?: string;
  children?: ReactNode;
  ariaLabel?: string;
}

export function ProgressRing({
  value,
  size = 132,
  strokeWidth = 10,
  className,
  trackClassName = 'stroke-surface-3',
  indicatorClassName = 'stroke-accent',
  children,
  ariaLabel,
}: ProgressRingProps) {
  const reduce = useReducedMotion();
  const safe = clamp(value, 0, 100);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="img"
      aria-label={ariaLabel ?? `${Math.round(safe)}% complete`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className={trackClassName}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          className={indicatorClassName}
          strokeDasharray={circumference}
          initial={reduce ? false : { strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: circumference * (1 - safe / 100) }}
          transition={reduce ? { duration: 0 } : { duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

interface ProgressBarProps {
  value: number;
  className?: string;
  indicatorClassName?: string;
  height?: string;
}

export function ProgressBar({
  value,
  className,
  indicatorClassName = 'bg-accent',
  height = 'h-1.5',
}: ProgressBarProps) {
  const reduce = useReducedMotion();
  const safe = clamp(value, 0, 100);
  return (
    <div
      className={cn('w-full overflow-hidden rounded-full bg-surface-3', height, className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(safe)}
    >
      <motion.div
        className={cn('h-full rounded-full', indicatorClassName)}
        initial={reduce ? false : { width: 0 }}
        animate={{ width: `${safe}%` }}
        transition={reduce ? { duration: 0 } : { duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  duration?: number;
}

export function AnimatedNumber({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
  className,
  duration = 0.55,
}: AnimatedNumberProps) {
  const reduce = useReducedMotion();
  const motionValue = useMotionValue(reduce ? value : 0);
  const [display, setDisplay] = useState(reduce ? value : 0);

  useEffect(() => {
    if (reduce) {
      motionValue.set(value);
      setDisplay(value);
      return;
    }
    const controls = animate(motionValue, value, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
    });
    return () => controls.stop();
  }, [value, reduce, motionValue, duration]);

  return (
    <span className={className}>
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}
