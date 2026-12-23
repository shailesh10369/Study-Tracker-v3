import { useState } from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { useStudyRecords } from '@/features/records/useStudyRecords';
import { readRounds, type Round } from '@/features/subjects/drill';
import { formatDuration, getTodayKey, formatShortDate } from '@/lib/date-utils';
import type { Practice } from '@/features/notebooks/notebooks';
import type { Task, MockTestWithSections } from '@/types/database.types';
import { practiceStats, paceSuggestion, recurringMiss } from '@/lib/insights';
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  BarChart,
  Bar,
} from 'recharts';
const tooltipStyle = {
  color: 'rgb(var(--ink))',
  boxShadow: '0 6px 18px #0002',
  background: 'rgb(var(--surface))',
  border: '1px solid rgb(var(--line))',
  borderRadius: 12,
};
export function PracticeInsights({
  tasks,
  start,
  end,
  subjects,
  mocks,
}: {
  tasks: Task[];
  start: string;
  end: string;
  subjects: { name: string; actual: number }[];
  mocks: MockTestWithSections[];
}) {
  const id = useAuth().user!.id;
  const { rows: logs } = useStudyRecords<Practice>(id, 'practice');
  const { rows: archive } = useStudyRecords<Round & { id: string }>(id, 'round');
  const rounds = Array.from(new Map([...archive, ...readRounds(id)].map((r) => [r.at, r])).values());
  const inRange = (date: string) => date >= start && date <= end;
  const filteredRounds = rounds.filter((r) => inRange(getTodayKey(new Date(r.at))));
  const p = practiceStats(
    tasks,
    logs.filter((l) => inRange(l.date)),
    filteredRounds,
  );
  const suggestions = [recurringMiss(tasks), paceSuggestion(filteredRounds)].filter(Boolean);
  const attempted = p.right + p.wrong;
  const series = p.trend.map((t) => ({
    ...t,
    label: formatShortDate(getTodayKey(new Date(t.at))),
  }));
  const mockCount = mocks.reduce((n, m) => n + m.sections.reduce((a, s) => a + s.attempted_questions, 0), 0);
  const colors = ['#6b9aff', '#43cdae', '#cf92ff', '#f5b66f', '#e5728a', '#44bdec', '#abb8d2'];
  return (
    <section className="surface-card space-y-5 p-5 text-[13px]">
      <h2 className="text-base font-semibold">Practice and time patterns</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Object.entries({
          'Pending & partial': p.pending,
          'Sleep lost': formatDuration(p.sleep),
          'Distraction lost': formatDuration(p.distraction),
          'Practice attempts': p.practice,
          'Drill attempts': attempted,
          'Mock attempts': mockCount,
        }).map(([k, v]) => (
          <div key={k}>
            <span className="text-muted">{k}</span>
            <b className="block font-mono text-lg">{v}</b>
          </div>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          {subjects.length ? (
            <HourlyBars hours={p.hours} />
          ) : (
            <p className="text-muted">Finish a timer or log actual minutes to see your hourly pattern.</p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 font-semibold">Study time by subject</h3>
          {subjects.length ? (
            <div className="flex flex-wrap items-center gap-3">
              <PieChart width={150} height={150}>
                <Pie
                  isAnimationActive={false}
                  data={subjects}
                  dataKey="actual"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={69}
                  paddingAngle={subjects.length > 1 ? 3 : 0}
                  cornerRadius={4}
                >
                  {subjects.map((s, i) => (
                    <Cell key={s.name} stroke="none" fill={colors[i % colors.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatDuration(Number(value))}
                  isAnimationActive={false}
                  itemStyle={{ color: 'rgb(var(--ink))' }}
                  contentStyle={tooltipStyle}
                />
              </PieChart>
              <div>
                {subjects.map((s, i) => (
                  <p key={s.name}>
                    <span style={{ color: colors[i % colors.length] }}>● </span>
                    {s.name} · {formatDuration(s.actual)}
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-muted">No subject time recorded in this period.</p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="mb-2 font-semibold">Speed drill trend</h3>
          {attempted ? (
            <p className="mb-2">
              <span className="text-success">{Math.round((p.right * 100) / attempted)}% accuracy</span> ·{' '}
              <span className="text-accent">
                {p.elapsed > 0 ? ((attempted * 60) / p.elapsed).toFixed(1) : '—'} attempts/min
              </span>
            </p>
          ) : (
            <p className="text-muted">Complete a drill to see your accuracy and pace.</p>
          )}
          {series.length > 0 && (
            <ResponsiveContainer width="100%" height={150}>
              <LineChart data={series}>
                <XAxis dataKey="label" fontSize={11} stroke="rgb(var(--muted))" />
                <YAxis width={30} fontSize={11} stroke="rgb(var(--muted))" />
                <Tooltip
                  isAnimationActive={false}
                  itemStyle={{ color: 'rgb(var(--ink))' }}
                  contentStyle={tooltipStyle}
                />
                <Line isAnimationActive={false} dataKey="accuracy" stroke="rgb(var(--success))" />
                <Line isAnimationActive={false} dataKey="speed" stroke="rgb(var(--accent))" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        <div>
          <h3 className="mb-2 font-semibold">Topics to revisit</h3>
          {p.weak.length ? (
            p.weak.map((t) => (
              <p key={t.name} className="mb-2 flex justify-between gap-4">
                {t.name}
                <span className="text-warning">
                  {t.correct}/{t.attempts} correct
                </span>
              </p>
            ))
          ) : (
            <p className="text-muted">Topics appear after five attempts with accuracy below 85%.</p>
          )}
        </div>
      </div>
      {suggestions.map((s) => (
        <p key={s} className="rounded-xl border border-accent/20 bg-accent/5 p-3 text-sm leading-relaxed">
          {s}
        </p>
      ))}
      <details className="text-xs leading-relaxed text-muted">
        <summary>How these numbers work</summary>
        <p>
          Each non-break session contributes its recorded fraction to completion. A productive day has
          progress or logged study time. Study time uses task totals, without adding drills, practice minutes
          or timer history again. The hourly chart groups actual minutes by planned start. Misses are explicit
          missed statuses after the block ends. Lost time is entered separately. Practice, mock and drill
          attempts are separate to avoid counting activity twice. Your task entries report {p.manual}{' '}
          questions. Accuracy excludes skips. Pace comparisons require at least eight answers in each group
          and exclude responses over two minutes. Schedule suggestions require three days and at least two
          misses. The streak and 12-week heatmap span periods outside the filter.
        </p>
      </details>
    </section>
  );
}

function HourlyBars({ hours }: { hours: ReturnType<typeof practiceStats>['hours'] }) {
  const [hour, setHour] = useState<number>();
  function inspectHour(state: { activeTooltipIndex?: number }) {
    if (state.activeTooltipIndex !== undefined) setHour(state.activeTooltipIndex);
  }
  return (
    <>
      <div className="mb-2 flex justify-between gap-2">
        <h3 className="font-semibold">Time by scheduled start hour · IST</h3>
        {hour !== undefined && hours[hour] && (
          <span className="text-xs whitespace-nowrap text-accent">
            {hours[hour].hour} · {formatDuration(hours[hour].minutes)}
          </span>
        )}
      </div>

      <ResponsiveContainer width="100%" height={160}>
        <BarChart data={hours} onMouseMove={inspectHour} onClick={inspectHour}>
          <defs>
            <linearGradient id="hour-ink" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#4fe6c0" />
              <stop offset="1" stopColor="#2681da" />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="hour"
            tickFormatter={(v: string) => v.replace(':00', '')}
            minTickGap={12}
            fontSize={10}
            stroke="rgb(var(--muted))"
          />
          <Tooltip
            content={() => null}
            cursor={{ fill: 'rgb(var(--accent)/.09)' }}
            isAnimationActive={false}
          />
          <Bar
            isAnimationActive={false}
            dataKey="minutes"
            activeBar={{ fill: 'rgb(var(--accent))' }}
            fill="url(#hour-ink)"
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </>
  );
}
