import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, FileClock, FileUp, HardDriveDownload, History, Upload } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/useToast';
import { importLegacyRecords } from '@/lib/database';
import { formatDayAndDate, formatDuration, formatTime12h } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { parseLegacyFile, scanBrowserLegacySources, type LegacyExtraction } from '@/lib/migration';
import { TASK_STATUS_META } from '@/features/tasks/statusMeta';
import { cn, pluralize } from '@/lib/utils';

interface ImportOutcome {
  imported: number;
  duplicates: number;
  invalid: number;
}

export function MigrationPanel() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [scanning, setScanning] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [extraction, setExtraction] = useState<LegacyExtraction | null>(null);
  const [importing, setImporting] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcome | null>(null);

  const applyExtraction = (next: LegacyExtraction) => {
    setExtraction(next);
    setOutcome(null);
  };

  const scanBrowser = async () => {
    setScanning(true);
    try {
      const result = await scanBrowserLegacySources();
      applyExtraction(result);
      if (result.records.length === 0) {
        toast({
          variant: 'info',
          title: 'No legacy browser data found',
          description: 'You can still choose a JSON, SQLite or SQL export below.',
        });
      }
    } catch (error) {
      toast({ variant: 'error', title: 'Browser scan failed', description: toAppError(error).userMessage });
    } finally {
      setScanning(false);
    }
  };

  const chooseFile = async (file: File | undefined) => {
    if (!file) return;
    setReadingFile(true);
    try {
      const result = await parseLegacyFile(file);
      applyExtraction(result);
    } catch (error) {
      toast({ variant: 'error', title: 'Legacy file not read', description: toAppError(error).userMessage });
    } finally {
      setReadingFile(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const runImport = async () => {
    if (!extraction || extraction.records.length === 0) return;
    setImporting(true);
    try {
      const result = await importLegacyRecords(extraction.records);
      setOutcome(result);
      setExtraction(null);
      await queryClient.invalidateQueries();
      toast({
        variant: result.imported > 0 ? 'success' : 'info',
        title: result.imported > 0 ? 'Legacy records imported' : 'No new legacy records imported',
        description: `${result.imported} imported · ${result.duplicates} duplicates skipped · ${result.invalid} invalid.`,
        duration: 5500,
      });
    } catch (error) {
      toast({ variant: 'error', title: 'Legacy import failed', description: toAppError(error).userMessage });
    } finally {
      setImporting(false);
    }
  };

  const sample = extraction?.records.slice(0, 6) ?? [];

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <History className="h-4 w-4 text-accent" /> Bring in old BankPrep records
        </h3>
        <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
          Import study sessions from an older BankPrep version that saved data in this browser, or from a JSON,
          SQLite or SQL export. Old data is only read, never deleted or changed. Imported sessions are added as
          historical records with their date, status, completion and actual minutes.
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" loading={scanning} onClick={() => void scanBrowser()}>
            {!scanning ? <HardDriveDownload className="h-4 w-4" /> : null} Scan this browser
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.sqlite,.sqlite3,.db,.sql,application/json"
            className="sr-only"
            onChange={(event) => void chooseFile(event.target.files?.[0])}
          />
          <Button variant="secondary" loading={readingFile} onClick={() => fileRef.current?.click()}>
            {!readingFile ? <FileUp className="h-4 w-4" /> : null} Choose legacy file
          </Button>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
          Supported files: JSON exports, SQLite databases (.sqlite, .sqlite3, .db) and plain SQLite SQL dumps
          (.sql). Files up to 15 MB. The SQLite reader is downloaded only when you choose a SQLite or SQL file.
        </p>
      </section>

      {outcome ? (
        <section className="rounded-2xl border border-success/25 bg-success/[0.05] p-4">
          <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4 text-success" /> Last legacy import
          </h3>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <div className="rounded-xl border border-line/70 bg-surface/60 px-3 py-2">
              <p className="font-mono text-[18px] font-semibold tabular-nums text-success">{outcome.imported}</p>
              <p className="text-[10.5px] text-faint">Imported</p>
            </div>
            <div className="rounded-xl border border-line/70 bg-surface/60 px-3 py-2">
              <p className="font-mono text-[18px] font-semibold tabular-nums text-ink">{outcome.duplicates}</p>
              <p className="text-[10.5px] text-faint">Duplicates skipped</p>
            </div>
            <div className="rounded-xl border border-line/70 bg-surface/60 px-3 py-2">
              <p className="font-mono text-[18px] font-semibold tabular-nums text-ink">{outcome.invalid}</p>
              <p className="text-[10.5px] text-faint">Invalid rows skipped</p>
            </div>
          </div>
          <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
            Duplicate check: same date, activity name and start time as an existing task. Imported days keep the
            statuses recorded in the legacy data. Default timetable sessions already created for those dates are
            not removed.
          </p>
        </section>
      ) : null}

      {extraction ? (
        <section className="rounded-2xl border border-line bg-surface p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-[13px] font-semibold text-ink">Preview legacy records</h3>
              <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                {extraction.records.length} valid {pluralize(extraction.records.length, 'record')}
                {extraction.skipped > 0 ? ` · ${extraction.skipped} skipped` : ''}
                {extraction.sources.length > 0 ? ` · from ${extraction.sources.join(', ')}` : ''}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant={extraction.records.length > 0 ? 'accent' : 'default'}>
                {extraction.records.length} ready
              </Badge>
              <Button variant="ghost" size="sm" onClick={() => setExtraction(null)} disabled={importing}>
                Clear
              </Button>
            </div>
          </div>

          {extraction.warnings.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {extraction.warnings.map((warning) => (
                <li
                  key={warning}
                  className="flex items-start gap-2 rounded-lg border border-warning/25 bg-warning/[0.06] px-3 py-2 text-[11px] leading-relaxed text-muted"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                  {warning}
                </li>
              ))}
            </ul>
          ) : null}

          {extraction.records.length === 0 ? (
            <EmptyState
              compact
              className="mt-3"
              icon={FileClock}
              title="No importable records in this selection"
              description="Try another file or scan this browser again. Each record needs a date and an activity name."
            />
          ) : (
            <>
              <ul className="mt-3 space-y-1.5">
                {sample.map((record) => {
                  const meta = record.status
                    ? TASK_STATUS_META[record.status as keyof typeof TASK_STATUS_META]
                    : null;
                  return (
                    <li
                      key={`${record.scheduled_date}-${record.scheduled_start}-${record.activity_name}`}
                      className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-line/70 bg-surface-2/35 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1 basis-[200px]">
                        <p className="truncate text-[12.5px] font-medium text-ink">{record.activity_name}</p>
                        <p className="mt-0.5 font-mono text-[10.5px] tabular-nums text-faint">
                          {formatDayAndDate(record.scheduled_date)} ·{' '}
                          {formatTime12h(record.scheduled_start ?? '12:30')} ·{' '}
                          {formatDuration(record.planned_minutes ?? 60)} planned
                          {record.is_break
                            ? ' · break'
                            : record.subject_slug
                              ? ` · ${record.subject_slug.replace(/_/g, ' ')}`
                              : ''}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {record.actual_minutes ? (
                          <span className="font-mono text-[10.5px] tabular-nums text-muted">
                            {formatDuration(record.actual_minutes)} actual
                          </span>
                        ) : null}
                        {meta && record.status ? (
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[10.5px] font-medium',
                              meta.bgClass,
                              meta.textClass,
                            )}
                          >
                            {meta.label}
                            {record.status === 'partial' ? ` · ${record.completion_percentage}%` : ''}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
              {extraction.records.length > sample.length ? (
                <p className="mt-2 px-1 text-[10.5px] text-faint">
                  Showing the first {sample.length} of {extraction.records.length} valid records. All valid records
                  will be sent when you import.
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/20 bg-accent/[0.04] p-3">
                <p className="max-w-md text-[11px] leading-relaxed text-muted">
                  Importing adds these records to your account. The same date, activity and start time is skipped
                  if it already exists, so you can run the import again safely.
                </p>
                <Button loading={importing} onClick={() => void runImport()}>
                  {!importing ? <Upload className="h-4 w-4" /> : null} Import {extraction.records.length}{' '}
                  {pluralize(extraction.records.length, 'record')}
                </Button>
              </div>
            </>
          )}
        </section>
      ) : null}

      {!extraction && !outcome ? (
        <EmptyState
          compact
          icon={HardDriveDownload}
          title="Nothing selected yet"
          description="Scan this browser for older BankPrep localStorage/IndexedDB data, or choose an exported file. You will always see a preview before anything is imported."
        />
      ) : null}
    </div>
  );
}
