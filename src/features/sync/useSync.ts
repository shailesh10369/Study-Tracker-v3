import { createContext, useContext } from 'react';
import type { SyncStatus } from './SyncProvider';
export interface SyncContextValue {
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
  status: SyncStatus;
  refreshState: () => Promise<void>;
  flushNow: (manual?: boolean) => Promise<void>;
  retryFailed: () => Promise<void>;
}
export const SyncContext = createContext<SyncContextValue | null>(null);
export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
