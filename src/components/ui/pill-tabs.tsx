import { motion } from 'motion/react';
import { cn } from '@/lib/utils';

export interface PillTabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

interface PillTabsProps<T extends string> {
  options: PillTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
  size?: 'sm' | 'md';
  ariaLabel?: string;
}

/** Segmented control with a shared layout animation for the active pill. */
export function PillTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  className,
  size = 'md',
  ariaLabel = 'Tabs',
}: PillTabsProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={cn(
        'no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto rounded-xl border border-line bg-surface-2/70 p-1',
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onKeyDown={(event) => {
              const i = options.findIndex((o) => o.value === option.value);
              const n = options.length;
              const next = (
                { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 } as Record<
                  string,
                  number
                >
              )[event.key];
              if (next === undefined) return;
              event.preventDefault();
              onChange(options[next].value);
              const target = event.currentTarget.parentElement?.children[next] as HTMLButtonElement;
              target?.focus();
            }}
            data-glide="pill"
            onClick={() => onChange(option.value)}
            className={cn(
              'focus-ring relative inline-flex shrink-0 items-center gap-1.5 rounded-lg font-medium transition-colors duration-200',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3.5 text-[13px]',
              active ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {active ? (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-lg border border-line bg-surface shadow-sm"
                transition={{ type: 'spring', stiffness: 330, damping: 24, mass: 0.8 }}
              />
            ) : null}
            <span className="relative z-10">{option.label}</span>
            {option.count !== undefined ? (
              <span
                className={cn(
                  'relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                  active ? 'bg-accent/15 text-accent' : 'bg-surface-3 text-faint',
                )}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
