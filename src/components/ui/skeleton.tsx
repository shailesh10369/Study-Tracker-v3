import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-lg bg-surface-2 before:absolute before:inset-0 before:-translate-x-full before:animate-shimmer before:bg-gradient-to-r before:from-transparent before:via-white/[0.045] before:to-transparent',
        className,
      )}
      aria-hidden="true"
    />
  );
}

export function PageSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading">
      <div className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-7 w-52" />
        </div>
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-12">
        <Skeleton className="h-36 sm:col-span-2 xl:col-span-5 xl:h-40" />
        <Skeleton className="h-36 xl:col-span-3 xl:h-40" />
        <Skeleton className="h-36 sm:col-span-2 xl:col-span-4 xl:h-40" />
      </div>
      <div className="grid gap-4 xl:grid-cols-12">
        <div className="space-y-2.5 xl:col-span-8">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[68px]" />
          ))}
        </div>
        <Skeleton className="h-[320px] xl:col-span-4" />
      </div>
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-surface-2/30 px-5 text-center',
        compact ? 'py-7' : 'py-12',
        className,
      )}
    >
      <div className="mb-3 grid h-10 w-10 place-items-center rounded-xl border border-line bg-surface-2 text-muted">
        <Icon className="h-[18px] w-[18px]" strokeWidth={1.8} />
      </div>
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
