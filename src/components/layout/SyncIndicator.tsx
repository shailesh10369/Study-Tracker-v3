import { supabaseConfig } from '@/lib/supabase';
import { useIsMutating } from '@tanstack/react-query';
import { useState } from 'react';
import { AlertTriangle, Check, Clock3, CloudOff, RefreshCw } from 'lucide-react';
import { AnimatedPopover } from '@/components/ui/animated-popover';
import { Button } from '@/components/ui/button';
import { useSync } from '@/features/sync/useSync';
import { formatTimestampKolkata, timeAgo } from '@/lib/date-utils';
import { cn, pluralize } from '@/lib/utils';

export function SyncIndicator() {
  const sync = useSync();
  const mutating = useIsMutating();
  const [open, setOpen] = useState(false);

  if (!supabaseConfig.configured)
    return (
      <AnimatedPopover
        open={open}
        onOpenChange={setOpen}
        align="end"
        ariaLabel="Local storage"
        className="w-[260px] p-4 text-sm"
        trigger={
          <button aria-label="Local storage" className="flex items-center gap-2 px-1.5 text-xs text-muted">
            <i className="size-2 rounded-full bg-success" />
            <span className="hidden sm:inline">On device</span>
          </button>
        }
      >
        <p>Saved in this browser. Export a backup before clearing site data.</p>
        <a href="#/setup" className="mt-2 block text-accent">
          Connect Supabase
        </a>
      </AnimatedPopover>
    );
  const saving = sync.syncing || mutating > 0;
  const state = saving
    ? 'saving'
    : sync.failedCount > 0
      ? 'failed'
      : !sync.online
        ? 'offline'
        : sync.pendingCount > 0
          ? 'pending'
          : 'synced';

  const config = {
    synced: { label: 'Synced', icon: Check, className: 'text-success', bg: 'bg-success/10' },
    saving: { label: 'Saving', icon: RefreshCw, className: 'text-info', bg: 'bg-info/10' },
    offline: { label: 'Offline', icon: CloudOff, className: 'text-orange', bg: 'bg-orange/10' },
    pending: {
      label: `${sync.pendingCount} pending`,
      icon: Clock3,
      className: 'text-warning',
      bg: 'bg-warning/10',
    },
    failed: { label: 'Sync failed', icon: AlertTriangle, className: 'text-danger', bg: 'bg-danger/10' },
  }[state];
  const Icon = config.icon;

  return (
    <AnimatedPopover
      open={open}
      onOpenChange={setOpen}
      ariaLabel="Cloud sync status"
      align="end"
      className="w-[300px] p-4"
      trigger={
        <button
          type="button"
          aria-label={`Sync status: ${config.label}`}
          className="focus-ring inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-surface/60 px-2 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <span className={cn('grid h-5 w-5 place-items-center rounded-md', config.bg, config.className)}>
            <Icon className={cn('h-3 w-3', state === 'saving' ? 'animate-spin' : '')} strokeWidth={2.4} />
          </span>
          <span className="hidden sm:inline">{config.label}</span>
        </button>
      }
    >
      <div className="flex items-start gap-3">
        <span
          className={cn('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg', config.bg, config.className)}
        >
          <Icon className={cn('h-4 w-4', state === 'saving' ? 'animate-spin' : '')} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{config.label}</p>
          <p className="mt-0.5 text-xs leading-relaxed text-muted">
            {state === 'synced' && 'All study data is saved in your Supabase account.'}
            {state === 'saving' && 'Sending changes to your Supabase account.'}
            {state === 'offline' && 'Using saved data on this device. Changes will queue and sync later.'}
            {state === 'pending' &&
              `${sync.pendingCount} queued ${pluralize(sync.pendingCount, 'change')} waiting to sync.`}
            {state === 'failed' &&
              'Check your connection and migrations. Resolve notebook conflicts in Settings → Backup & data.'}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-1.5 rounded-lg border border-line bg-surface/60 p-2.5 text-[11px] text-muted">
        <div className="flex items-center justify-between gap-3">
          <span>Last synced</span>
          <span className="font-medium text-ink" title={formatTimestampKolkata(sync.lastSyncedAt)}>
            {sync.lastSyncedAt ? timeAgo(sync.lastSyncedAt) : 'Not yet'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-3">
          <span>Connection</span>
          <span className={sync.online ? 'font-medium text-success' : 'font-medium text-orange'}>
            {sync.online ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="secondary"
          loading={sync.syncing}
          disabled={!sync.online}
          onClick={() => void sync.flushNow(true)}
        >
          Sync now
        </Button>
        {sync.failedCount > 0 ? (
          <Button size="sm" variant="danger" loading={sync.syncing} onClick={() => void sync.retryFailed()}>
            Retry failed changes
          </Button>
        ) : null}
      </div>
      {sync.failedCount > 0 ? (
        <p className="mt-2 text-[11px] leading-relaxed text-faint">
          Retry applies your queued change on top of the latest cloud version of that task.
        </p>
      ) : null}
    </AnimatedPopover>
  );
}
