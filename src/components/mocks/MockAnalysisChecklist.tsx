import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, LoaderCircle } from 'lucide-react';
import { ProgressBar } from '@/components/ui/progress';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { queryKeys, updateMockChecklist } from '@/lib/database';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import type { MockTest } from '@/types/database.types';

const CHECKLIST_ITEMS: { key: string; label: string }[] = [
  { key: 'reviewed_incorrect', label: 'Reviewed incorrect questions' },
  { key: 'reviewed_unattempted', label: 'Reviewed unattempted questions' },
  { key: 'identified_conceptual', label: 'Identified conceptual mistakes' },
  { key: 'identified_calculation', label: 'Identified calculation mistakes' },
  { key: 'identified_careless', label: 'Identified careless mistakes' },
  { key: 'identified_time', label: 'Identified time-management problems' },
  { key: 'revised_weak_topics', label: 'Revised weak topics' },
  { key: 'added_revision', label: 'Added weak questions to revision' },
  { key: 'analysis_completed', label: 'Analysis completed' },
];

/**
 * Optional analysis checklist and mistake notes stored on the mock record.
 * Saves are chained so rapid taps can never overwrite newer notes/checkmarks.
 */
export function MockAnalysisChecklist({ mock }: { mock: MockTest }) {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [checked, setChecked] = useState<Record<string, boolean>>(() => ({ ...(mock.analysis_checklist ?? {}) }));
  const [notes, setNotes] = useState(mock.mistake_notes ?? '');
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  const checkedRef = useRef(checked);
  const notesRef = useRef(notes);
  const savedNotesRef = useRef(notes);
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  checkedRef.current = checked;
  notesRef.current = notes;

  const persist = useCallback(
    (nextChecked: Record<string, boolean>, nextNotes: string): Promise<void> => {
      chainRef.current = chainRef.current.then(async () => {
        setStatus('saving');
        try {
          await updateMockChecklist(userId, mock.id, nextChecked, nextNotes);
          savedNotesRef.current = nextNotes;
          setStatus('saved');
          await queryClient.invalidateQueries({ queryKey: queryKeys.mocks(userId) });
        } catch (error) {
          setStatus('error');
          toast({
            variant: 'error',
            title: 'Could not save the analysis',
            description: toAppError(error).userMessage,
          });
        }
      });
      return chainRef.current;
    },
    [mock.id, queryClient, toast, userId],
  );

  const toggle = (key: string) => {
    const next = { ...checkedRef.current, [key]: !checkedRef.current[key] };
    checkedRef.current = next;
    setChecked(next);
    setStatus('idle');
    void persist(next, notesRef.current);
  };

  // Autosave mistake notes after a pause.
  useEffect(() => {
    if (notes === savedNotesRef.current) return;
    const timer = window.setTimeout(() => {
      void persist(checkedRef.current, notes);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [notes, persist]);

  const doneCount = CHECKLIST_ITEMS.filter((item) => checked[item.key]).length;
  const progress = (doneCount / CHECKLIST_ITEMS.length) * 100;

  return (
    <div className="rounded-xl border border-line bg-surface-2/35 p-3.5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[13px] font-semibold text-ink">Analysis checklist</p>
          <p className="mt-0.5 text-[11px] text-faint">Optional. Tick what you actually completed.</p>
        </div>
        <div className="flex items-center gap-2 text-[11px]">
          {status === 'saving' ? (
            <span className="inline-flex items-center gap-1 text-info">
              <LoaderCircle className="h-3 w-3 animate-spin" /> Saving
            </span>
          ) : null}
          {status === 'saved' ? <span className="text-success">Saved</span> : null}
          {status === 'error' ? <span className="text-danger">Not saved</span> : null}
          <span className="font-mono tabular-nums text-muted">
            {doneCount}/{CHECKLIST_ITEMS.length}
          </span>
        </div>
      </div>
      <ProgressBar value={progress} className="mt-2.5" height="h-1" indicatorClassName="bg-success" />

      <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {CHECKLIST_ITEMS.map((item) => {
          const active = Boolean(checked[item.key]);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => toggle(item.key)}
              className={cn(
                'focus-ring flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[12px] transition-colors',
                active
                  ? 'border-success/25 bg-success/[0.07] text-ink'
                  : 'border-line/70 bg-surface/50 text-muted hover:border-line hover:text-ink',
              )}
            >
              <span
                className={cn(
                  'grid h-4 w-4 shrink-0 place-items-center rounded-[5px] border transition-colors',
                  active ? 'border-success bg-success text-white' : 'border-line bg-surface-2',
                )}
              >
                {active ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
              </span>
              <span className="leading-snug">{item.label}</span>
            </button>
          );
        })}
      </div>

      <label className="mt-3 block">
        <span className="label">Mistake notes (optional)</span>
        <textarea
          value={notes}
          onChange={(event) => {
            setNotes(event.target.value);
            setStatus('idle');
          }}
          onBlur={() => {
            if (notesRef.current !== savedNotesRef.current) void persist(checkedRef.current, notesRef.current);
          }}
          rows={3}
          maxLength={1200}
          placeholder="e.g. Silly calculation errors in Percentage; revise mixture questions before next mock…"
          className="field h-auto min-h-[76px] resize-y py-2 text-[12.5px] leading-relaxed"
        />
      </label>
    </div>
  );
}
