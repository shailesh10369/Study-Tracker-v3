import { SyncContext, type SyncContextValue } from './useSync';
import { useEntries } from '@/features/records/useStudyRecords';
import { syncEntries, syncState, onChange } from '@/features/records/store';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/useToast';
import { isNetworkError, toAppError } from '@/lib/errors';
import { flushOutbox, getOutboxCounts, getSyncMeta, isOnline, retryFailedOperations } from '@/lib/offline';

export type SyncStatus = 'synced' | 'saving' | 'offline' | 'pending' | 'failed';

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [online, setOnline] = useState<boolean>(isOnline);
  const [syncing, setSyncing] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const flushingRef = useRef(false);

  const refreshState = useCallback(async () => {
    if (!userId) {
      setPendingCount(0);
      setFailedCount(0);
      setLastSyncedAt(null);
      return;
    }
    const [counts, meta] = await Promise.all([getOutboxCounts(userId), getSyncMeta(userId)]);
    setPendingCount(counts.pending);
    setFailedCount(counts.failed);
    setLastSyncedAt(meta.lastSyncedAt);
  }, [userId]);

  const flushNow = useCallback(
    async (manual = false) => {
      if (!userId) return;
      if (!isOnline()) {
        setOnline(false);
        await refreshState();
        if (manual) {
          toast({
            variant: 'warning',
            title: 'Still offline',
            description: 'Queued changes will sync when the connection returns.',
          });
        }
        return;
      }
      if (flushingRef.current) return;
      flushingRef.current = true;
      setSyncing(true);
      try {
        const result = await flushOutbox(userId);
        setOnline(!result.offline);
        await refreshState();
        if (result.processed > 0) {
          await queryClient.invalidateQueries();
          if (manual) {
            toast({
              variant: 'success',
              title: `${result.processed} queued ${result.processed === 1 ? 'change' : 'changes'} synced`,
            });
          }
        }
        if (result.failed > 0 && manual) {
          toast({
            variant: 'error',
            title: 'Some changes could not be synced',
            description: 'Open Sync in the header to review and retry them.',
          });
        }
        if (result.offline) {
          setOnline(false);
        }
      } catch (error) {
        if (!isNetworkError(error)) {
          const message = toAppError(error).userMessage;
          if (manual) toast({ variant: 'error', title: 'Sync failed', description: message });
        } else {
          setOnline(false);
        }
      } finally {
        flushingRef.current = false;
        setSyncing(false);
      }
    },
    [userId, queryClient, refreshState, toast],
  );

  const retryFailed = useCallback(async () => {
    if (!userId) return;
    if (!isOnline()) {
      toast({
        variant: 'warning',
        title: 'You are offline',
        description: 'Connect to the internet before retrying.',
      });
      return;
    }
    try {
      const count = await retryFailedOperations(userId);
      if (count === 0) {
        await refreshState();
        return;
      }
      toast({
        variant: 'info',
        title: `${count} failed ${count === 1 ? 'change' : 'changes'} queued for retry`,
        description: 'Your queued change will be applied on top of the latest cloud version.',
      });
      await flushNow(true);
    } catch (error) {
      toast({ variant: 'error', title: 'Retry failed', description: toAppError(error).userMessage });
    }
  }, [userId, refreshState, flushNow, toast]);

  // Track browser connectivity and queued operations for the signed-in user.
  useEffect(() => {
    if (!userId) {
      setPendingCount(0);
      setFailedCount(0);
      setLastSyncedAt(null);
      return;
    }
    void refreshState();
    setOnline(isOnline());
    void flushNow(false);

    const handleOnline = () => {
      setOnline(true);
      void flushNow(false);
    };
    const handleOffline = () => {
      setOnline(false);
      void refreshState();
    };
    const handleOutbox = () => {
      void refreshState();
    };
    const handleFocus = () => {
      setOnline(isOnline());
      if (isOnline()) void flushNow(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('bankprep:outbox-changed', handleOutbox);
    window.addEventListener('focus', handleFocus);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('bankprep:outbox-changed', handleOutbox);
      window.removeEventListener('focus', handleFocus);
    };
  }, [userId, refreshState, flushNow]);

  const { data: records } = useEntries(userId ?? '');
  const [recordSync, setRecordSync] = useState<'idle' | 'saving' | 'failed'>('idle');
  useEffect(() => {
    if (!userId) return;
    const listener = () => {
      setRecordSync(syncState.get(userId) ?? 'idle');
      void queryClient.invalidateQueries({ queryKey: ['records', userId] });
    };
    listener();
    return onChange(userId, listener);
  }, [userId, queryClient]);
  const value = useMemo<SyncContextValue>(() => {
    const saving = syncing || recordSync === 'saving';
    const waiting = pendingCount + (records?.filter((r) => r.dirty && !r.conflict).length ?? 0);
    const failed =
      failedCount + (records?.filter((r) => r.conflict).length ?? 0) + (recordSync === 'failed' ? 1 : 0);
    const status: SyncStatus = saving
      ? 'saving'
      : failed > 0
        ? 'failed'
        : !online
          ? 'offline'
          : waiting > 0
            ? 'pending'
            : 'synced';
    return {
      online,
      syncing: saving,
      pendingCount: waiting,
      failedCount: failed,
      lastSyncedAt,
      status,
      refreshState,
      flushNow: async (show) => {
        await Promise.all([flushNow(show), syncEntries(userId ?? '')]);
      },
      retryFailed: async () => {
        await Promise.all([retryFailed(), syncEntries(userId ?? '')]);
      },
    };
  }, [
    records,
    recordSync,
    userId,
    online,
    syncing,
    pendingCount,
    failedCount,
    lastSyncedAt,
    refreshState,
    flushNow,
    retryFailed,
  ]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}
