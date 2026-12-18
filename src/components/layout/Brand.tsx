import { cn } from '@/lib/utils';
export function Brand({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <div className={cn('study-brand flex items-center gap-2', className)}>
      <img src={import.meta.env.BASE_URL + 'icons/logo.svg'} alt="" width="34" height="34" />
      {!compact && (
        <p>
          Study <span>Tracker</span>
        </p>
      )}
    </div>
  );
}
