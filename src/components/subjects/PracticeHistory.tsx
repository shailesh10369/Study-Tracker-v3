import { points } from '@/features/subjects/arcade';
import { Trophy } from 'lucide-react';
import { LiquidHeart } from './Arcade';
import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, ArrowUpRight } from 'lucide-react';
import { ProgressBar, ProgressRing } from '@/components/ui/progress';
import { formatTimestampKolkata, getTodayKey } from '@/lib/date-utils';
import {
  accuracy,
  comparisons,
  expected,
  mastery,
  persistPreferences,
  readPreferences,
  roundMetrics,
  toQuestion,
  type DrillConfig,
  type Question,
  type Round,
} from '@/features/subjects/drill';

function Review({ row }: { row: Round }) {
  return row.answers?.length ? (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 font-medium text-accent">
        Review solutions ({row.answers.length})
      </summary>
      <div className="math-scroll">
        <table className="math-data" aria-label="Question review">
          <thead>
            <tr>
              {['Question', 'My answer', 'Correct answer', 'Time', 'Status', 'Explanation'].map((s) => (
                <th key={s}>{s}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {row.answers.map((a, i) => (
              <tr key={i}>
                <td>
                  {a.text}
                  {a.hint && <small className="block text-muted">{a.hint}</small>}
                </td>
                <td>{a.entered || '—'}</td>
                <td>{expected(a)}</td>
                <td>{(a.ms / 1000).toFixed(2)}s</td>
                <td
                  className={
                    'capitalize ' +
                    (a.outcome === 'correct'
                      ? 'text-success'
                      : a.outcome === 'skipped'
                        ? 'text-warning'
                        : 'text-danger')
                  }
                >
                  {a.outcome}
                </td>
                <td className="min-w-48 !whitespace-normal text-muted">
                  {a.solution || a.text + ' = ' + expected(a)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  ) : row.missed.length ? (
    <details>
      <summary className="cursor-pointer text-sm text-accent">Review missed questions</summary>
      {row.missed.map((q, i) => (
        <p key={i}>
          {q.text} = {expected(q)}
        </p>
      ))}
    </details>
  ) : null;
}
function Score({ row, rows }: { row: Round; rows: Round[] }) {
  const { attempts, total, avg, perMinute } = roundMetrics(row);
  const comparison = comparisons(row, rows);
  return (
    <div className="space-y-4">
      <div className="drill-score">
        <ProgressRing value={parseInt(accuracy(row)) || 0} size={116} ariaLabel="Round accuracy">
          <div className="text-center">
            <strong className="block text-2xl">{accuracy(row)}</strong>
            <span className="text-xs text-muted">Accuracy</span>
          </div>
        </ProgressRing>
        <div className="min-w-0 space-y-2">
          <h3 className="font-semibold text-lg">
            {row.mode} · {total ? total + (total === 1 ? ' question' : ' questions') : 'No answers yet'}
          </h3>
          <p className="text-sm text-muted">
            {row.elapsed}s · Best streak {row.streak}
          </p>
          {comparison && (
            <p className="text-sm text-muted">
              Best accuracy <strong className="text-ink">{comparison.best}%</strong>
              {comparison.change !== null
                ? ' · ' + (comparison.change > 0 ? '+' : '') + comparison.change + ' pp vs last round'
                : ' · First round with these settings'}
            </p>
          )}
          {row.config?.challenge === 'Accuracy challenge' && (
            <p className="text-sm font-semibold">
              {row.right >= 18 ? 'Target reached' : 'Target missed'} · {row.right}/20 correct
            </p>
          )}
        </div>
      </div>
      <div className="drill-metrics">
        {[
          ['Attempted', attempts],
          ['Correct', row.right],
          ['Incorrect', row.wrong],
          ['Skipped', row.skipped],
          ['Avg. time', avg === null ? '—' : avg + 's'],
          ['Per minute', perMinute],
        ].map(([name, n]) => (
          <div key={name}>
            {name}
            <strong>{n}</strong>
          </div>
        ))}
      </div>
      {total > 0 && (
        <div
          className="flex overflow-hidden rounded-full h-2"
          aria-label="Correct, incorrect and skipped shares"
        >
          {[row.right, row.wrong, row.skipped].map((n, i) => (
            <motion.div
              key={i}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              style={{ width: (100 * n) / total + '%' }}
              className={'origin-left ' + ['bg-success', 'bg-danger', 'bg-warning'][i]}
            />
          ))}
        </div>
      )}
      {total > 0 && (
        <p className="text-sm text-muted">
          {row.wrong + row.skipped > 0
            ? 'Review ' +
              (row.wrong + row.skipped) +
              ' missed or skipped ' +
              (row.wrong + row.skipped === 1 ? 'answer' : 'answers') +
              ' below.'
            : 'Every answer was correct.'}
        </p>
      )}
      <Review row={row} />
    </div>
  );
}
type ResultsProps = {
  row: Round;
  rows: Round[];
  id: string;
  saved: boolean;
  start: (queue?: Question[]) => void;
  reset: () => void;
};
export function Results({ row, rows, id, saved, start, reset }: ResultsProps) {
  const [favourite, setFavourite] = useState(
    () => JSON.stringify(readPreferences(id).favourite) === JSON.stringify(row.config),
  );
  const [failed, fail] = useState(false);
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="round-results space-y-4"
    >
      <h3 className="lab-label" role="status">
        Round complete
      </h3>
      {row.gameResult && (
        <section className="victory-panel">
          <Trophy size={48} />
          <div>
            <small>
              {row.config?.game} · {row.mode}
            </small>
            <h2>{row.gameResult}</h2>
            <p>
              {row.right} correct · {row.wrong} wrong · {row.skipped} skipped
            </p>
          </div>
          <strong title="100 per correct answer and 25 per extra hit in the best streak">
            {points(row.right, row.streak)} pts
          </strong>
        </section>
      )}
      {row.answers?.length ? (
        <div className="answer-strip" aria-label="Answer timeline">
          {row.answers.map((a, i) => (
            <i key={i} title={a.text + ' · ' + a.outcome} data-result={a.outcome} />
          ))}
        </div>
      ) : null}
      <Score row={row} rows={rows} />
      {!saved && (
        <p className="text-sm text-danger">This round could not be saved. Check browser storage space.</p>
      )}
      <div className="round-actions flex gap-2 flex-wrap">
        <button className="lab-action" onClick={() => start()}>
          <RotateCcw size={15} /> Repeat round
        </button>
        {row.missed.length > 0 && (
          <button className="lab-control" onClick={() => start(row.missed.map(toQuestion))}>
            Retry missed ({row.missed.length})
          </button>
        )}
        <button className="lab-control" onClick={reset}>
          Change settings
        </button>
        <button
          className="lab-control"
          aria-pressed={favourite === true}
          onClick={() => {
            const saved = persistPreferences(id, {
              favourite: favourite ? undefined : row.config,
            });
            fail(!saved);
            if (saved) setFavourite(!favourite);
          }}
        >
          <LiquidHeart on={favourite} />
          {failed ? 'Save failed' : favourite ? 'Remove favourite' : 'Save as favourite'}
        </button>
      </div>
    </motion.div>
  );
}

function Analysis({ rows }: { rows: Round[] }) {
  const facts = useMemo(() => mastery(rows), [rows]);
  const categories = new Map<string, { right: number; wrong: number; skipped: number; ms: number }>();
  for (const r of rows)
    for (const a of r.answers ?? []) {
      const key = a.category ?? r.mode;
      const metric = categories.get(key) ?? {
        right: 0,
        wrong: 0,
        skipped: 0,
        ms: 0,
      };
      if (a.outcome === 'skipped') metric.skipped++;
      else {
        metric.ms += a.ms;
        if (a.outcome === 'correct') metric.right++;
        else metric.wrong++;
      }
      categories.set(key, metric);
    }
  const [view, setView] = useState('Weakest first');
  const sorted = view === 'Weakest first' ? facts : [...facts].sort((a, b) => b.avgMs - a.avgMs);
  const now = Date.now();
  return (
    <details className="text-sm">
      <summary className="cursor-pointer py-2 text-accent">Category accuracy and individual facts</summary>
      {categories.size > 0 && (
        <div className="math-scroll">
          <table className="math-data">
            <thead>
              <tr>
                {['Category', 'Attempted', 'Skipped', 'Accuracy', 'Avg. response'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from(categories).map(([name, metric]) => {
                const count = metric.right + metric.wrong;
                return (
                  <tr key={name}>
                    <td>{name}</td>
                    <td>{count}</td>
                    <td>{metric.skipped}</td>
                    <td>{accuracy(metric)}</td>
                    <td>{count ? (metric.ms / 1000 / count).toFixed(2) + 's' : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex gap-2 flex-wrap items-center py-3">
        <select
          className="lab-control"
          aria-label="Fact order"
          value={view}
          onChange={(e) => setView(e.target.value)}
        >
          <option>Weakest first</option>
          <option>Slowest first</option>
        </select>
        <span className="text-muted">Misses include skips. Correct repeats extend the review interval.</span>
      </div>
      <div className="math-scroll">
        <table className="math-data">
          <thead>
            <tr>
              {['Calculation', 'Correct', 'Misses', 'Mean time', 'Last seen', 'Review'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.slice(0, 300).map((f) => (
              <tr key={f.q.text}>
                <td>{f.q.text}</td>
                <td>{f.right}</td>
                <td>{f.errors}</td>
                <td>{f.avgMs ? (f.avgMs / 1000).toFixed(2) + 's' : '—'}</td>
                <td>{getTodayKey(new Date(f.last))}</td>
                <td>{f.due <= now ? 'Due' : getTodayKey(new Date(f.due))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
export function History({ rows, open }: { rows: Round[]; open: (c: Partial<DrillConfig>) => void }) {
  const [selected, select] = useState<number>();
  const current = rows.find((r) => r.at === selected);
  const data = rows.slice(0, 20).reverse();
  if (!rows.length)
    return (
      <div className="lab-stage">
        <p className="text-sm text-muted">
          Finish a speed drill to see your accuracy, speed and review schedule.
        </p>
        <button className="lab-action" onClick={() => open({})}>
          Open speed drill <ArrowUpRight size={15} />
        </button>
      </div>
    );
  const totals = rows.reduce((a, r) => ({ right: a.right + r.right, wrong: a.wrong + r.wrong }), {
    right: 0,
    wrong: 0,
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <h3 className="font-semibold">Recent practice · {rows.length} rounds</h3>
        <button className="lab-control" onClick={() => open({ mode: 'Weak questions' })}>
          Practise weak facts <ArrowUpRight size={15} />
        </button>
      </div>
      <p className="text-sm text-muted">
        Accuracy {accuracy(totals)} · Correct answers divided by attempts, excluding skips. Select a round for
        details.
      </p>
      <ProgressBar value={parseFloat(accuracy(totals)) || 0} />
      <div
        className="flex h-24 items-end gap-1 rounded-xl bg-surface-2 p-3"
        aria-label="Latest accuracy, oldest to newest"
      >
        {data.map((r) => (
          <motion.button
            key={r.at}
            aria-pressed={r.at === selected}
            onClick={() => select(r.at)}
            className="max-w-16 flex-1 rounded-t bg-accent origin-bottom hover:bg-info"
            style={{ height: Math.max(4, parseInt(accuracy(r)) || 0) + '%' }}
            initial={{ scaleY: 0 }}
            animate={{ scaleY: 1 }}
            title={
              formatTimestampKolkata(new Date(r.at).toISOString()) + ' · ' + r.mode + ' · ' + accuracy(r)
            }
          />
        ))}
      </div>
      {current && <Score row={current} rows={rows} />}
      <Analysis rows={rows} />
      <div className="math-scroll">
        <table className="math-data">
          <thead>
            <tr>
              {['Round', 'Mode', 'Correct', 'Incorrect', 'Skipped', 'Accuracy', 'Attempts/min', 'Time'].map(
                (h) => (
                  <th key={h}>{h}</th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.at}>
                <td>
                  <button
                    className="text-accent py-1"
                    aria-pressed={r.at === selected}
                    onClick={() => select(selected === r.at ? undefined : r.at)}
                  >
                    {formatTimestampKolkata(new Date(r.at).toISOString())}
                  </button>
                </td>
                {[
                  r.gameResult?.startsWith('Quant mock · ')
                    ? r.gameResult +
                      ' · ' +
                      r.mode +
                      ' · ' +
                      (r.right - r.wrong / 4) +
                      ' / ' +
                      (r.right + r.wrong + r.skipped)
                    : r.gameResult
                      ? r.config?.game + ' · ' + r.mode
                      : r.mode,
                  r.right,
                  r.wrong,
                  r.skipped,
                  accuracy(r),
                  roundMetrics(r).perMinute,
                  r.elapsed + 's',
                ].map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
