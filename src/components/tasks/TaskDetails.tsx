import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, LoaderCircle, RotateCcw } from 'lucide-react';
import { useTaskActions } from '@/features/tasks/useTaskActions';
import { computeAccuracy, round1 } from '@/lib/calculations';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import type { Task, TaskPatch, Topic } from '@/types/database.types';

interface Draft {
  actual: string;
  attempted: string;
  correct: string;
  incorrect: string;
  topicId: string;
  notes: string;
}

type DraftKey = keyof Draft;

function toDraft(task: Task): Draft {
  return {
    actual: task.actual_minutes ? String(task.actual_minutes) : '',
    attempted: task.attempted_questions ? String(task.attempted_questions) : '',
    correct: task.correct_answers ? String(task.correct_answers) : '',
    incorrect: task.incorrect_answers ? String(task.incorrect_answers) : '',
    topicId: task.topic_id ?? '',
    notes: task.notes ?? '',
  };
}

function nonNegativeInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.min(parsed, 100000);
}

interface TaskDetailsProps {
  task: Task;
  topicOptions: Topic[];
}

/**
 * Optional details under a task. Every field is optional and saves
 * automatically after a short pause (or when the details panel closes).
 * Only fields the user actually touched are sent, so timer minutes or
 * changes from another device are never overwritten by an untouched field.
 */
export function TaskDetails({ task, topicOptions }: TaskDetailsProps) {
  const { updateTask } = useTaskActions();
  const [draft, setDraft] = useState<Draft>(() => toDraft(task));
  const [dirty, setDirty] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);

  const taskRef = useRef(task);
  const draftRef = useRef(draft);
  const dirtyRef = useRef(dirty);
  const touchedRef = useRef<Set<DraftKey>>(new Set());
  const chainRef = useRef<Promise<void>>(Promise.resolve());
  const saveRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    taskRef.current = task;
  }, [task]);
  draftRef.current = draft;
  dirtyRef.current = dirty;

  // If nothing is being edited, keep optional fields in sync with timer updates.
  useEffect(() => {
    if (!dirtyRef.current && touchedRef.current.size === 0) {
      setDraft(toDraft(task));
    }
  }, [task]);

  const saveDraft = useCallback((): Promise<void> => {
    chainRef.current = chainRef.current.then(async () => {
      if (!dirtyRef.current || touchedRef.current.size === 0) return;
      const snapshot = draftRef.current;
      const keys = new Set<DraftKey>(touchedRef.current);
      const patch: TaskPatch = {};
      if (keys.has('actual')) patch.actual_minutes = nonNegativeInt(snapshot.actual);
      if (keys.has('attempted')) patch.attempted_questions = nonNegativeInt(snapshot.attempted);
      if (keys.has('correct')) patch.correct_answers = nonNegativeInt(snapshot.correct);
      if (keys.has('incorrect')) patch.incorrect_answers = nonNegativeInt(snapshot.incorrect);
      if (keys.has('topicId')) patch.topic_id = snapshot.topicId || null;
      if (keys.has('notes')) patch.notes = snapshot.notes.trim() ? snapshot.notes : null;

      setStatus('saving');
      setError(null);
      try {
        const result = await updateTask({ task: taskRef.current, patch });
        taskRef.current = result.task;
        keys.forEach((key) => {
          if (draftRef.current[key] === snapshot[key]) touchedRef.current.delete(key);
        });
        if (draftRef.current === snapshot) {
          touchedRef.current.clear();
          dirtyRef.current = false;
          setDirty(false);
        }
        setStatus('saved');
      } catch (err) {
        setStatus('error');
        setError(toAppError(err).userMessage);
      }
    });
    return chainRef.current;
  }, [updateTask]);

  saveRef.current = saveDraft;

  // Debounced autosave while typing.
  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => {
      void saveDraft();
    }, 750);
    return () => window.clearTimeout(timer);
  }, [draft, dirty, saveDraft]);

  // Flush pending edits when the panel closes or unmounts.
  useEffect(
    () => () => {
      if (dirtyRef.current) void saveRef.current();
    },
    [],
  );

  const change = (key: DraftKey, value: string) => {
    touchedRef.current.add(key);
    setDraft((current) => ({ ...current, [key]: value }));
    setDirty(true);
    setStatus('idle');
    setError(null);
  };

  const correct = Number.parseInt(draft.correct, 10) || 0;
  const incorrect = Number.parseInt(draft.incorrect, 10) || 0;
  const attempted = Number.parseInt(draft.attempted, 10) || 0;
  const accuracy = computeAccuracy(correct, incorrect);
  const mismatch = attempted > 0 && correct + incorrect !== attempted;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-faint">Optional details</p>
        <div className="flex items-center gap-2 text-[11px]" aria-live="polite">
          {status === 'saving' ? (
            <span className="inline-flex items-center gap-1 text-info">
              <LoaderCircle className="h-3 w-3 animate-spin" /> Saving
            </span>
          ) : null}
          {status === 'saved' ? (
            <span className="inline-flex items-center gap-1 text-success">
              <Check className="h-3 w-3" /> Saved
            </span>
          ) : null}
          {status === 'error' ? (
            <button
              type="button"
              onClick={() => void saveDraft()}
              className="inline-flex items-center gap-1 text-danger hover:underline"
              title={error ?? undefined}
            >
              <RotateCcw className="h-3 w-3" /> Retry save
            </button>
          ) : null}
          {status === 'idle' && dirty ? <span className="text-faint">Autosave on…</span> : null}
        </div>
      </div>

      <p className="text-xs text-muted">
        {task.measured_seconds
          ? `Timer measured ${Math.floor(task.measured_seconds / 60)}m ${task.measured_seconds % 60}s. `
          : ''}
        Edit actual minutes as a total including timed study. Estimates and timer minutes are never added together.
      </p>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <label className="block">
          <span className="label">Actual minutes</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={1440}
            value={draft.actual}
            onChange={(event) => change('actual', event.target.value)}
            placeholder="0"
            className="field field-sm font-mono tabular-nums"
          />
        </label>
        <label className="block">
          <span className="label">Attempted</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.attempted}
            onChange={(event) => change('attempted', event.target.value)}
            placeholder="0"
            className="field field-sm font-mono tabular-nums"
          />
        </label>
        <label className="block">
          <span className="label">Correct</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.correct}
            onChange={(event) => change('correct', event.target.value)}
            placeholder="0"
            className="field field-sm font-mono tabular-nums"
          />
        </label>
        <label className="block">
          <span className="label">Incorrect</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            value={draft.incorrect}
            onChange={(event) => change('incorrect', event.target.value)}
            placeholder="0"
            className="field field-sm font-mono tabular-nums"
          />
        </label>
      </div>

      {accuracy !== null ? (
        <p className="text-[11px] text-muted">
          Accuracy <span className="font-semibold text-ink">{round1(accuracy)}%</span>
          <span className="text-faint">
            {' '}
            · {correct} correct, {incorrect} incorrect
          </span>
        </p>
      ) : null}
      {mismatch ? (
        <p className="text-[11px] text-warning">
          Correct + incorrect ({correct + incorrect}) does not equal attempted ({attempted}). You can still save.
        </p>
      ) : null}

      <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <label className="block">
          <span className="label">Topic</span>
          <select
            value={draft.topicId}
            onChange={(event) => change('topicId', event.target.value)}
            className={cn('field field-sm', topicOptions.length === 0 && 'text-faint')}
            disabled={topicOptions.length === 0}
          >
            <option value="">No topic selected</option>
            {topicOptions.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="label">Short note</span>
          <textarea
            value={draft.notes}
            onChange={(event) => change('notes', event.target.value)}
            rows={2}
            maxLength={600}
            placeholder="Anything to remember about this session…"
            className="field h-auto min-h-[58px] resize-y py-2 leading-relaxed"
          />
        </label>
      </div>

      {error ? <p className="text-[11px] leading-relaxed text-danger">{error}</p> : null}
      {task.original_task_id ? (
        <p className="text-[11px] text-faint">
          This is a linked continuation. Its completion starts at 0%, while the original task keeps the earlier
          credit.
        </p>
      ) : null}
    </div>
  );
}
