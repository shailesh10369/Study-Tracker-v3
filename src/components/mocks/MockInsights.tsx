import { LineChart, Line, Tooltip, ResponsiveContainer, XAxis, YAxis, CartesianGrid } from 'recharts';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import { formatShortDate } from '@/lib/date-utils';
import { getMockMetrics, round1 } from '@/lib/calculations';
import type { MockTestWithSections } from '@/types/database.types';

const mean = (values: number[]) => values.reduce((s, n) => s + n, 0) / values.length;
export function MockInsights({
  mocks,
  selected,
}: {
  mocks: MockTestWithSections[];
  selected: MockTestWithSections;
}) {
  const { prefs } = usePreferences(useAuth().user!.id);
  const tests = mocks
    .filter((m) => m.exam_type === selected.exam_type && m.stage === selected.stage)
    .slice()
    .reverse();
  const points = tests.map((m) => {
    const row = getMockMetrics(m);
    return {
      name: formatShortDate(m.test_date),
      score: round1(row.scorePct),
      accuracy: row.accuracyPct == null ? null : round1(row.accuracyPct),
      attempt: row.attemptRatePct == null ? null : round1(row.attemptRatePct),
    };
  });
  if (!points.length) return null;
  const scores = points.map((p) => p.score),
    avg = mean(scores);
  const std = Math.sqrt(mean(scores.map((n) => (n - avg) ** 2)));
  const distance = round1(getMockMetrics(selected).scorePct - prefs.score);
  const penalty = selected.sections.reduce((n, s) => n + s.incorrect_answers * s.negative_marking, 0);
  return (
    <section className="surface-card p-5 text-[13px]">
      <h2 className="text-base font-semibold">
        {selected.exam_type} · {selected.stage.replace('_', ' ')} trends
      </h2>
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          [
            scores.length >= 5 ? 'Last five average' : 'Average · ' + scores.length + ' tests',
            round1(mean(scores.slice(-5))) + '%',
          ],
          ['Target ' + prefs.score + '% · selected', (distance > 0 ? '+' : '') + distance + ' pts'],
          ['Score deviation', scores.length > 1 ? round1(std) + ' pts' : 'Need two tests'],
          ['Negative marks · selected', selected.sections.length ? Number(penalty.toFixed(2)) : '—'],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-muted">{label}</p>
            <strong className="mt-1 block font-mono text-lg">{value}</strong>
          </div>
        ))}
      </div>
      {scores.length > 1 ? (
        <>
          <div className="my-4 flex flex-wrap gap-4">
            <span className="text-accent">● Score %</span>
            <span className="text-success">● Accuracy %</span>
            <span className="text-warning">● Attempt %</span>
          </div>
          <ResponsiveContainer width="100%" height={192}>
            <LineChart data={points}>
              <CartesianGrid vertical={false} stroke="rgb(var(--line))" />
              <XAxis dataKey="name" stroke="rgb(var(--muted))" fontSize={11} />
              <YAxis width={32} stroke="rgb(var(--muted))" fontSize={11} />
              <Tooltip contentStyle={{ background: 'rgb(var(--surface))', borderColor: 'rgb(var(--line))' }} />
              {['score', 'accuracy', 'attempt'].map((key, i) => (
                <Line
                  key={key}
                  strokeWidth={2.5}
                  dataKey={key}
                  stroke={'rgb(var(--' + ['accent', 'success', 'warning'][i] + '))'}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
          {scores.length >= 3 && scores.at(-1)! > scores.at(-2)! && scores.at(-2)! > scores.at(-3)! && (
            <p className="mt-2 text-success">
              Your last three comparable scores rose. Review the slowest section before your next mock.
            </p>
          )}
        </>
      ) : (
        <p className="mt-3 text-muted">
          Add another result for this exam and stage to see how your percentages change.
        </p>
      )}
      {selected.sections.length > 0 && (
        <div className="mt-5 grid gap-3">
          {selected.sections.map((s) => (
            <div key={s.id}>
              <div className="mb-1 flex flex-wrap justify-between gap-2">
                <span>{s.name}</span>
                <span className="text-muted">
                  {s.score != null && selected.total_score > 0
                    ? round1((100 * s.score) / selected.total_score) + '% of score · '
                    : ''}
                  {s.time_minutes != null ? s.time_minutes + ' min' : 'Time unavailable'}
                </span>
              </div>
              {s.time_minutes != null && (
                <div className="h-1.5 rounded-full bg-surface-3">
                  <div
                    className="h-full rounded-full bg-accent"
                    style={{ width: Math.min(100, (s.time_minutes * 100) / selected.duration_minutes) + '%' }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        Bars show each section’s share of total test time. Deviation is the standard deviation of percentage scores
        in this series. Smaller values mean more consistent scores.
      </p>
    </section>
  );
}
