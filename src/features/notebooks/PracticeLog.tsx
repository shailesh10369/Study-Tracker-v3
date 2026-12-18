import { Picker } from '@/components/ui/Picker'
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { BarChart3, Check, ChevronDown, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useStudyRecords } from '@/features/records/useStudyRecords';
import { useToast } from '@/components/ui/useToast';
import { addDaysKey, formatShortDate, getTodayKey } from '@/lib/date-utils';
import { makeDI, practiceSummary, practiceTopics, type Practice, type PracticeSlug } from './notebooks';

function summaryValue(value: number | null, suffix: string) {
  return value === null ? '—' : Number(value.toFixed(1)) + suffix;
}
function Insights({ rows }: { rows: Practice[] }) {
  const today = getTodayKey();
  const data = useMemo(() => practiceSummary(rows, today), [rows, today]);
  const stats = [
    ['Accuracy', summaryValue(data.accuracy, '%')],
    ['Per question', summaryValue(data.perQuestion, ' sec')],
    ['Per set', summaryValue(data.perSet, ' min')],
    [
      '7-day change',
      (data.improvement !== null && data.improvement > 0 ? '+' : '') + summaryValue(data.improvement, ' pp'),
    ],
  ];
  if (!rows.length)
    return (
      <p className="nb-hint">
        Log a session to track your accuracy and pace. A practice log won’t add time to your study total.
      </p>
    );
  return (
    <>
      <dl className="nb-stats">
        {stats.map(([title, value]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="nb-hint">
        {data.weakest && (
          <>
            Lowest accuracy · <strong className="text-ink">{data.weakest.topic}</strong> (
            {summaryValue(data.weakest.accuracy, '%')}).{' '}
          </>
        )}
        The 7-day change compares accuracy with the previous seven days in percentage points.
      </p>
    </>
  );
}

function PracticeSet({ record }: { record: (r: Practice) => Promise<boolean> }) {
  const [{ questions, values }, setExercise] = useState(() => makeDI());
  const [answers, setAnswers] = useState<string[]>([]);
  const [start, setStart] = useState<number>();
  const [row, setRow] = useState<Practice>();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  function newExercise() {
    setAnswers([]);
    setExercise(makeDI());
    setRow(undefined);
    setSaved(false);
    setStart(Date.now());
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (row || !start) return;
    const correct = questions.filter((q, i) => q.answer === Number(answers[i])).length;
    setRow({
      id: crypto.randomUUID(),
      slug: 'data-interpretation',
      topic: 'Bar graph',
      date: getTodayKey(),
      sets: 1,
      attempted: questions.length,
      correct,
      wrong: questions.length - correct,
      minutes: Math.max(1, Math.round((Date.now() - start) / 1000)) / 60,
      difficult: correct <= 2,
      revision: correct < questions.length ? addDaysKey(getTodayKey(), 1) : '',
    });
  }
  if (!start)
    return (
      <div className="nb-line">
        <p className="nb-hint">One generated bar chart, four questions. The clock starts when you open the set.</p>
        <button className="lab-action" onClick={newExercise}>
          <BarChart3 size={16} /> Start set
        </button>
      </div>
    );
  return (
    <form onSubmit={submit} className="nb-exercise">
      <figure>
        <figcaption className="font-semibold">Library books borrowed · Practice data</figcaption>
        <div className="nb-chart">
          {values.map((value, i) => (
            <div key={i}>
              <strong>{value}</strong>
              <div style={{ height: value / 2 + '%' }} />
              <span>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri'][i]}</span>
            </div>
          ))}
        </div>
      </figure>
      <div className="space-y-2">
        {questions.map(({ prompt, answer, steps }, i) => (
          <div key={i}>
            <label className="nb-question">
              {prompt}
              <input
                type="number"
                inputMode="numeric"
                min="0"
                required
                readOnly={!!row}
                value={answers[i] ?? ''}
                className="field font-mono"
                onChange={(e) => {
                  const next = [...answers];
                  next[i] = e.target.value;
                  setAnswers(next);
                }}
              />
            </label>
            {row && (
              <p className={answer === Number(answers[i]) ? 'text-success' : 'text-danger'}>
                {answer === Number(answers[i]) ? 'Correct' : 'Review'} · {steps} = {answer}
              </p>
            )}
          </div>
        ))}
        {!row ? (
          <button className="lab-action">
            <Check size={15} /> Check answers
          </button>
        ) : (
          <div className="nb-line">
            <strong>
              {row.correct}/{row.attempted} correct · {Math.round(row.minutes * 60)} sec
            </strong>
            {!saved ? (
              <button
                type="button"
                disabled={busy}
                className="lab-action"
                onClick={async () => {
                  setBusy(true);
                  setSaved(await record(row));
                  setBusy(false);
                }}
              >
                Save to log
              </button>
            ) : (
              <span className="text-success">Saved</span>
            )}
            <button
              type="button"
              disabled={busy}
              className="lab-control"
              onClick={() => {
                if (saved || window.confirm('Start a fresh set without saving this result?')) newExercise();
              }}
            >
              <RotateCcw size={15} />
              New set
            </button>
          </div>
        )}
      </div>
    </form>
  );
}

export function PracticeLog({ slug, id }: { slug: PracticeSlug; id: string }) {
  const { rows: all, save, remove, isLoading, error } = useStudyRecords<Practice>(id, 'practice');
  const rows = useMemo(
    () => all.filter((r) => r.slug === slug).sort((a, b) => b.date.localeCompare(a.date)),
    [all, slug],
  );
  const { toast } = useToast();
  const today = getTodayKey();
  const [edit, setEdit] = useState<Practice>();
  const [busy, setBusy] = useState(false);
  const [attempted, setAttempted] = useState('');
  const [correct, setCorrect] = useState('');
  const [filter, setFilter] = useState('All');
  const [limit, setLimit] = useState(8);
  const form = useRef<HTMLFormElement>(null);
  const reasoning = slug === 'reasoning';
  const filtered = rows.filter(
    (r) =>
      filter === 'All' ||
      (filter === 'Difficult' && r.difficult) ||
      (filter === 'Due' && r.revision && r.revision <= today),
  );
  const wrong = attempted && correct ? Number(attempted) - Number(correct) : '';
  function load(row?: Practice) {
    setEdit(row);
    setAttempted(row ? String(row.attempted) : '');
    setCorrect(row ? String(row.correct) : '');
    if (row) form.current?.scrollIntoView({ block: 'center' });
  }
  const failure = () =>
    toast({
      title: 'Could not save to this device',
      description: 'Check browser storage and try again.',
      variant: 'error',
    });
  async function record(row: Practice) {
    try {
      await save(row);
      toast({ title: 'Practice saved', variant: 'success' });
      return true;
    } catch {
      failure();
      return false;
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = new FormData(form);
    const row: Practice = {
      id: edit?.id ?? crypto.randomUUID(),
      slug,
      topic: String(data.get('topic')),
      date: String(data.get('date')),
      attempted: Number(attempted),
      correct: Number(correct),
      wrong: Number(wrong),
      minutes: Number(data.get('minutes')),
      sets: Number(data.get('sets')),
      revision: String(data.get('revision')),
      difficult: data.has('difficult'),
    };
    if (row.sets > row.attempted || row.correct > row.attempted) {
      toast({ title: 'Sets and correct answers cannot exceed attempts.', variant: 'error' });
      return;
    }
    setBusy(true);
    if (await record(row)) {
      form.reset();
      load();
      setFilter('All');
    }
    setBusy(false);
  }
  return (
    <section className="surface-card nb-book" aria-label="Practice log">
      <div className="nb-line">
        <h2>{edit ? 'Edit practice' : 'Quick practice log'}</h2>
        <span className="nb-hint">
          {rows.length} saved · {rows.reduce((n, r) => n + r.attempted, 0)} questions
        </span>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          Could not load this notebook. Check browser storage and reload.
        </p>
      )}
      <form key={edit?.id ?? 'new'} className="space-y-3" ref={form} onSubmit={submit}>
        <div className="nb-fields">
          <label className="nb-double">
            Type
            <select name="topic" className="field" defaultValue={edit?.topic}>
              {practiceTopics[slug].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            {reasoning ? 'Puzzle sets' : 'Sets attempted'}
            <input
              type="number"
              inputMode="numeric"
              min={reasoning ? 0 : 1}
              max="1000"
              required
              className="field"
              name="sets"
              defaultValue={edit?.sets ?? (reasoning ? 0 : 1)}
            />
          </label>
          <label>
            Attempted
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="10000"
              required
              className="field"
              value={attempted}
              onChange={(e) => setAttempted(e.target.value)}
            />
          </label>
          <label>
            Correct
            <input
              type="number"
              inputMode="numeric"
              min="0"
              max={attempted || 10000}
              required
              className="field"
              value={correct}
              onChange={(e) => setCorrect(e.target.value)}
            />
          </label>
          <label>
            Minutes
            <input
              type="number"
              inputMode="decimal"
              min="0.001"
              max="1440"
              step="any"
              required
              className="field"
              name="minutes"
              defaultValue={edit?.minutes}
            />
          </label>
        </div>
        <div className="nb-line">
          <label className="nb-check">
            <input type="checkbox" name="difficult" defaultChecked={edit?.difficult} /> Difficult
          </label>
          {wrong !== '' && wrong >= 0 && Number(attempted) > 0 && (
            <span className="nb-hint" aria-live="polite">
              {wrong} wrong · {summaryValue((100 * Number(correct)) / Number(attempted), '%')} accuracy
            </span>
          )}
          <div className="flex flex-wrap gap-2">
            {edit && (
              <button type="button" className="lab-control" onClick={() => load()}>
                Cancel
              </button>
            )}
            <button className="lab-action" disabled={busy || isLoading || !!error}>
              <Plus size={16} />
              {edit ? 'Update log' : 'Log practice'}
            </button>
          </div>
        </div>
        <details open={!!edit}>
          <summary>
            Practice date & revision <ChevronDown size={15} />
          </summary>
          <div className="nb-fields mt-2">
            <label>
              Date
              <Picker
                className="field"
                type="date"
                name="date"
                max={today}
                required
                defaultValue={edit?.date ?? today}
              />
            </label>
            <label>
              Revise on
              <Picker className="field" type="date" name="revision" defaultValue={edit?.revision} />
            </label>
          </div>
        </details>
      </form>
      {!reasoning && (
        <details className="nb-separator">
          <summary>
            <BarChart3 size={16} /> Practise a new DI set <ChevronDown size={15} />
          </summary>
          <PracticeSet record={record} />
        </details>
      )}
      <Insights rows={rows} />
      {!!rows.length && (
        <details className="nb-separator">
          <summary>
            Session history · {rows.filter((r) => r.revision && r.revision <= today).length} due{' '}
            <ChevronDown size={15} />
          </summary>
          <div className="flex flex-wrap gap-2 py-2">
            {['All', 'Difficult', 'Due'].map((f) => (
              <button
                key={f}
                className="lab-control"
                aria-pressed={filter === f}
                onClick={() => {
                  setFilter(f);
                  setLimit(8);
                }}
              >
                {f}
              </button>
            ))}
          </div>
          {filtered.slice(0, limit).map((r) => (
            <article key={r.id} className="nb-row">
              <div>
                <h3>
                  {r.topic} {r.difficult && <span className="text-warning">· Difficult</span>}
                </h3>
                <p className="nb-hint">
                  {formatShortDate(r.date)} · {r.sets} sets · {r.correct}/{r.attempted} correct · {r.wrong} wrong ·{' '}
                  {Number(r.minutes.toFixed(2))} min
                </p>
                {r.revision && <p className="text-accent">Revise {formatShortDate(r.revision)}</p>}
              </div>
              <div className="flex flex-wrap gap-1">
                {r.revision && (
                  <button className="lab-control" onClick={() => void record({ ...r, revision: '' })}>
                    <Check size={15} />
                    Reviewed
                  </button>
                )}
                <button className="lab-tab" aria-label={'Edit ' + r.topic} onClick={() => load(r)}>
                  <Pencil size={16} />
                </button>
                <button
                  className="lab-tab"
                  aria-label={'Remove ' + r.topic}
                  onClick={() => {
                    if (window.confirm('Remove this log from your practice history?')) {
                      void remove(r.id)
                        .then(() => {
                          if (edit?.id === r.id) load();
                        })
                        .catch(failure);
                    }
                  }}
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </article>
          ))}
          {!filtered.length && <p className="nb-hint">No sessions match this filter.</p>}
          {filtered.length > limit && (
            <button className="lab-control" onClick={() => setLimit(limit + 8)}>
              Show more
            </button>
          )}
        </details>
      )}
    </section>
  );
}
