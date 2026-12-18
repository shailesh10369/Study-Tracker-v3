import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  Download,
  FileJson,
  FileSpreadsheet,
  History,
  RefreshCw,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useSync } from '@/features/sync/useSync';
import {
  backupBelongsToAnotherUser,
  downloadBackupJson,
  downloadMocksCsv,
  downloadStudyCsv,
  readBackupFile,
  type BackupSummary,
} from '@/lib/backup';
import { importBackup } from '@/lib/database';
import { formatTimestampKolkata, timeAgo } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { clearUserCache } from '@/lib/offline';
import { cn, pluralize } from '@/lib/utils';
import type { BackupPayload } from '@/types/database.types';

interface PendingImport {
  payload: BackupPayload;
  summary: BackupSummary;
  fileName: string;
  ownerMismatch: boolean;
}

const COUNT_LABELS: Record<string, string> = {
  tasks: 'Tasks',
  study_records: 'Notebook, drill and settings records',
  task_status_history: 'Status history entries',
  daily_plans: 'Daily plans',
  study_sessions: 'Study sessions',
  mock_tests: 'Mock tests',
  mock_sections: 'Mock sections',
  revisions: 'Revisions',
  subjects: 'Subjects',
  topics: 'Topics',
  timetable_templates: 'Timetable templates',
  timetable_items: 'Timetable items',
  day_overrides: 'Day overrides',
};

export function DataPanel() {
  const { user, configured } = useAuth();
  const userId = user?.id ?? '';
  const sync = useSync();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [exporting, setExporting] = useState<'json' | 'study' | 'mocks' | null>(null);
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [replaceConfirmed, setReplaceConfirmed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [importing, setImporting] = useState(false);

  const queued = sync.pendingCount + sync.failedCount;

  const handleExport = async (kind: 'json' | 'study' | 'mocks') => {
    setExporting(kind);
    try {
      const filename =
        kind === 'json'
          ? await downloadBackupJson()
          : kind === 'study'
            ? await downloadStudyCsv()
            : await downloadMocksCsv();
      toast({
        variant: 'success',
        title: 'Export downloaded',
        description:
          kind === 'json'
            ? `${filename} contains all your records.`
            : `${filename} was generated from your current records.`,
      });
    } catch (error) {
      toast({ variant: 'error', title: 'Export failed', description: toAppError(error).userMessage });
    } finally {
      setExporting(null);
    }
  };

  const handleFileChosen = async (file: File | undefined) => {
    if (!file) return;
    setReading(true);
    try {
      const result = await readBackupFile(file);
      if (!result.ok) {
        toast({ variant: 'error', title: 'Backup not accepted', description: result.error });
        return;
      }
      setPending({
        payload: result.payload,
        summary: result.summary,
        fileName: file.name,
        ownerMismatch: backupBelongsToAnotherUser(result.payload, userId),
      });
      setMode('merge');
      setReplaceConfirmed(false);
      setConfirming(false);
    } catch (error) {
      toast({ variant: 'error', title: 'Could not read the backup', description: toAppError(error).userMessage });
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleImport = async () => {
    if (!pending || pending.ownerMismatch || queued > 0) return;
    if (mode === 'replace' && !replaceConfirmed) return;
    setImporting(true);
    try {
      await importBackup(pending.payload.data, mode);
      if (mode === 'replace') await clearUserCache(userId);
      await queryClient.invalidateQueries();
      setPending(null);
      setConfirming(false);
      toast({
        variant: 'success',
        title: mode === 'replace' ? 'Backup replaced your data' : 'Backup merged into your account',
        description:
          mode === 'replace'
            ? 'Existing records were replaced by the backup. Reloading your study data.'
            : 'Missing records from the backup were added. Existing records were kept.',
        duration: 5000,
      });
    } catch (error) {
      toast({ variant: 'error', title: 'Import failed', description: toAppError(error).userMessage });
    } finally {
      setImporting(false);
    }
  };

  const confirmQuestion =
    mode === 'replace'
      ? 'Replace all current study data with this backup? Anything created after the backup was exported will be deleted. This cannot be undone.'
      : 'Merge this backup into your account? Missing records are added and existing records are kept.';

  return (
    <div className="space-y-4">
      {configured && (
        <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
                <Cloud className="h-4 w-4 text-info" /> Cloud database
              </h3>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                Connected to your Supabase project as{' '}
                <span className="font-medium text-ink">{user?.email ?? 'your account'}</span>. Supabase is the
                source of truth. This device keeps a read cache and queues changes only while offline.
              </p>
            </div>
            <Badge variant={sync.online ? 'success' : 'warning'}>{sync.online ? 'Online' : 'Offline'}</Badge>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-line/70 bg-surface/60 px-3 py-2">
              <p className="text-[10px] text-faint">Last synced</p>
              <p
                className="mt-0.5 text-[12px] font-medium text-ink"
                title={formatTimestampKolkata(sync.lastSyncedAt)}
              >
                {sync.lastSyncedAt ? timeAgo(sync.lastSyncedAt) : 'Not yet'}
              </p>
            </div>
            <div className="rounded-xl border border-line/70 bg-surface/60 px-3 py-2">
              <p className="text-[10px] text-faint">Waiting to sync</p>
              <p className="mt-0.5 font-mono text-[12px] font-medium tabular-nums text-ink">{sync.pendingCount}</p>
            </div>
            <div className="rounded-xl border border-line/70 bg-surface/60 px-3 py-2">
              <p className="text-[10px] text-faint">Needs retry</p>
              <p
                className={cn(
                  'mt-0.5 font-mono text-[12px] font-medium tabular-nums',
                  sync.failedCount > 0 ? 'text-danger' : 'text-ink',
                )}
              >
                {sync.failedCount}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                loading={sync.syncing}
                disabled={configured && !sync.online}
                onClick={() => void sync.flushNow(true)}
              >
                {!sync.syncing ? <RefreshCw className="h-3.5 w-3.5" /> : null} Sync now
              </Button>
              {sync.failedCount > 0 ? (
                <Button size="sm" variant="danger" loading={sync.syncing} onClick={() => void sync.retryFailed()}>
                  Retry
                </Button>
              ) : null}
            </div>
          </div>
          {queued > 0 ? (
            <p className="mt-3 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2 text-[11px] leading-relaxed text-muted">
              You have {sync.pendingCount} queued and {sync.failedCount} failed {pluralize(queued, 'change')}.
              Backups and imports are paused until they are synced or retried, so a queued change cannot land on
              top of imported data.
            </p>
          ) : null}
        </section>
      )}

      {/* Export --------------------------------------------------------- */}
      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <Download className="h-4 w-4 text-accent" /> Export your data
        </h3>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
          Exports contain only this profile’s saved data. CSV files open in Excel, Google Sheets or Numbers.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExport('json')}
            className="focus-ring flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-accent/35 hover:bg-surface-2/60 disabled:opacity-60"
          >
            <FileJson className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium text-ink">
                {exporting === 'json' ? 'Preparing…' : 'Full backup (JSON)'}
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-relaxed text-faint">
                Study history, practice, notes and preferences.
              </span>
            </span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExport('study')}
            className="focus-ring flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-accent/35 hover:bg-surface-2/60 disabled:opacity-60"
          >
            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-success" />
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium text-ink">
                {exporting === 'study' ? 'Preparing…' : 'Study data (CSV)'}
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-relaxed text-faint">
                Tasks, status, planned and actual minutes.
              </span>
            </span>
          </button>
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleExport('mocks')}
            className="focus-ring flex items-start gap-2.5 rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-accent/35 hover:bg-surface-2/60 disabled:opacity-60"
          >
            <FileSpreadsheet className="mt-0.5 h-4 w-4 shrink-0 text-info" />
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium text-ink">
                {exporting === 'mocks' ? 'Preparing…' : 'Mock tests (CSV)'}
              </span>
              <span className="mt-0.5 block text-[10.5px] leading-relaxed text-faint">
                One row per section with accuracy.
              </span>
            </span>
          </button>
        </div>
      </section>

      {/* Import --------------------------------------------------------- */}
      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <Upload className="h-4 w-4 text-orange" /> Import a Study Tracker backup
        </h3>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
          Choose a JSON file exported from Study Tracker. You will see a preview and choose merge or replace. Backups
          that contain records from another account are rejected by the database.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={(event) => void handleFileChosen(event.target.files?.[0])}
        />
        <Button
          variant="secondary"
          size="sm"
          className="mt-3"
          loading={reading}
          disabled={queued > 0}
          onClick={() => fileRef.current?.click()}
        >
          {!reading ? <Upload className="h-3.5 w-3.5" /> : null} Choose backup file
        </Button>

        {pending ? (
          <div className="mt-4 space-y-3 rounded-xl border border-line bg-surface p-3.5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-semibold text-ink">{pending.fileName}</p>
                <p className="mt-0.5 text-[10.5px] text-faint">
                  Exported{' '}
                  {pending.summary.exportedAt
                    ? formatTimestampKolkata(pending.summary.exportedAt)
                    : 'date unknown'}{' '}
                  · {pending.summary.totalRecords} {pluralize(pending.summary.totalRecords, 'record')}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setPending(null);
                  setConfirming(false);
                }}
              >
                Remove
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {Object.entries(pending.summary.counts)
                .filter(([, count]) => count > 0)
                .map(([key, count]) => (
                  <div key={key} className="rounded-lg border border-line/70 bg-surface-2/40 px-2.5 py-1.5">
                    <p className="font-mono text-[13px] font-semibold tabular-nums text-ink">{count}</p>
                    <p className="text-[10px] leading-tight text-faint">{COUNT_LABELS[key] ?? key}</p>
                  </div>
                ))}
            </div>
            <p className="text-[10.5px] leading-relaxed text-faint">
              Includes {pending.summary.tasks} {pluralize(pending.summary.tasks, 'task')} (
              {pending.summary.completedTasks} fully completed) and {pending.summary.mocks}{' '}
              {pluralize(pending.summary.mocks, 'mock')}. Task counters use the statuses recorded at export time,
              not the schedule.
            </p>

            {pending.ownerMismatch ? (
              <div className="flex items-start gap-2 rounded-lg border border-danger/25 bg-danger/[0.07] px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
                <span>
                  This backup contains records that belong to a different account. It cannot be imported into{' '}
                  {user?.email ?? 'this account'}. Sign in to the original account and export a fresh backup from
                  there.
                </span>
              </div>
            ) : (
              <>
                <fieldset className="space-y-2">
                  <legend className="label">Import mode</legend>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors',
                      mode === 'merge' ? 'border-accent/35 bg-accent/[0.06]' : 'border-line bg-surface-2/35',
                    )}
                  >
                    <input
                      type="radio"
                      name="import-mode"
                      value="merge"
                      checked={mode === 'merge'}
                      onChange={() => {
                        setMode('merge');
                        setReplaceConfirmed(false);
                        setConfirming(false);
                      }}
                      className="mt-0.5 accent-[rgb(var(--accent))]"
                    />
                    <span>
                      <span className="block text-[12.5px] font-medium text-ink">Merge (recommended)</span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                        Adds records from the backup that do not exist yet. Your current records stay untouched.
                      </span>
                    </span>
                  </label>
                  <label
                    className={cn(
                      'flex cursor-pointer items-start gap-2.5 rounded-xl border px-3 py-2.5 transition-colors',
                      mode === 'replace' ? 'border-danger/35 bg-danger/[0.06]' : 'border-line bg-surface-2/35',
                    )}
                  >
                    <input
                      type="radio"
                      name="import-mode"
                      value="replace"
                      checked={mode === 'replace'}
                      onChange={() => {
                        setMode('replace');
                        setReplaceConfirmed(false);
                        setConfirming(false);
                      }}
                      className="mt-0.5 accent-[rgb(var(--danger))]"
                    />
                    <span>
                      <span className="block text-[12.5px] font-medium text-ink">Restore core tracker</span>
                      <span className="mt-0.5 block text-[11px] leading-relaxed text-muted">
                        Deletes all current plans, tasks, mocks, revisions, subjects, templates and history, then
                        imports this backup. Notebook and practice records merge by ID. Your login stays.
                      </span>
                    </span>
                  </label>
                </fieldset>

                {mode === 'replace' ? (
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-danger/25 bg-danger/[0.05] px-3 py-2.5 text-[11.5px] leading-relaxed text-muted">
                    <input
                      type="checkbox"
                      checked={replaceConfirmed}
                      onChange={(event) => {
                        setReplaceConfirmed(event.target.checked);
                        setConfirming(false);
                      }}
                      className="mt-0.5 accent-[rgb(var(--danger))]"
                    />
                    <span>
                      I understand that all my current study data will be permanently replaced by this backup.
                    </span>
                  </label>
                ) : null}

                {confirming ? (
                  <div className="rounded-xl border border-warning/30 bg-warning/[0.06] p-3">
                    <p className="flex items-start gap-2 text-[12px] font-medium leading-relaxed text-ink">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
                      {confirmQuestion}
                    </p>
                    <p className="mt-1.5 pl-6 text-[11px] leading-relaxed text-muted">
                      Tip: export a fresh JSON backup of your current data first if you are unsure.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setConfirming(false)}
                        disabled={importing}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant={mode === 'replace' ? 'danger' : 'default'}
                        loading={importing}
                        onClick={() => void handleImport()}
                      >
                        {mode === 'replace' ? 'Yes, replace all data' : 'Yes, merge backup'}
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10.5px] text-faint">Nothing changes until you confirm on the next step.</p>
                    <Button
                      size="sm"
                      variant={mode === 'replace' ? 'danger' : 'default'}
                      disabled={(mode === 'replace' && !replaceConfirmed) || queued > 0}
                      onClick={() => setConfirming(true)}
                    >
                      {mode === 'replace' ? 'Replace data…' : 'Import backup…'}
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}

        <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
          <History className="mt-0.5 h-3 w-3 shrink-0" />A backup exported before today may not include changes
          that are still queued on this device. Sync first before exporting if you have offline changes.
        </p>
        <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-faint">
          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
          Imported rows are validated and re-owned to your signed-in account. The timer is reset to idle after a
          replace.
        </p>
      </section>
    </div>
  );
}
