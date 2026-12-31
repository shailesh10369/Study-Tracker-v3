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
  const [metric, setMetric] = useState<'accuracy' | 'speed'>('accuracy');
  const accuracyMode = metric === 'accuracy';
  const series = p.trend.map((t, i) => ({
    ...t,
    accuracy: t.accuracy ?? 0,
    speed: t.speed ?? 0,
    noAnswers: t.accuracy == null,
    noTime: t.speed == null,
    round: i + 1,
    label:
      formatShortDate(getTodayKey(new Date(t.at))) +
      ' · ' +
      new Date(t.at).toLocaleTimeString('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        minute: '2-digit',
      }),
  }));
  const mockCount = mocks.reduce((n, m) => n + m.sections.reduce((a, s) => a + s.attempted_questions, 0), 0);
  const subjectTotal = Math.max(
    1,
    subjects.reduce((sum, subject) => sum + subject.actual, 0),
  );
  const colors = ['#6b9aff', '#43cdae', '#cf92ff', '#f5b66f', '#e5728a', '#44bdec', '#abb8d2'];
  return (
    <section className="surface-card space-y-5 p-5 text-[13px]">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h2 className="text-base font-semibold">Practice and time patterns</h2>
        <span className="text-xs text-muted">
          {formatShortDate(start)} – {formatShortDate(end)} · IST
        </span>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {Object.entries({
          'Pending & partial': p.pending,
          'Missed due to sleep': formatDuration(p.sleep),
          'Time distracted': formatDuration(p.distraction),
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
      <div className="practice-charts grid gap-3 lg:grid-cols-2">
        <div className="min-w-0">
          <h3 className="font-semibold">Study time by start hour</h3>
          <p>Minutes recorded for tasks scheduled to start in each hour.</p>
          {p.hours.some((h) => h.minutes > 0) ? (
            <HourlyBars hours={p.hours.filter((h) => h.minutes > 0)} />
          ) : (
            <p className="text-muted">Finish a timer or log actual minutes to see your hourly pattern.</p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">Study time by subject</h3>
          <p>Share of your recorded study time for this period.</p>
          {subjects.length ? (
            <div className="flex flex-wrap items-center justify-around gap-3">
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
                    {s.name} · {formatDuration(s.actual)}{' '}
                    <span className="text-muted">
                      ({Math.round((s.actual * 100) / subjectTotal)}
                      %)
                    </span>
                  </p>
                ))}
              </div>
            </div>
          ) : (
            <p className="text-muted">No subject time recorded in this period.</p>
          )}
        </div>
        <div className="min-w-0">
          <h3 className="font-semibold">Speed drill trend</h3>
          <p>
            {accuracyMode
              ? 'Correct answers as a percentage of attempts. Skips are excluded.'
              : 'Questions attempted per minute in each round.'}
          </p>
          {series.length ? (
            <>
              <div className="drill-measures" role="group" aria-label="Drill measure">
                <button aria-pressed={accuracyMode} onClick={() => setMetric('accuracy')}>
                  Accuracy <b>{attempted ? Math.round((p.right * 100) / attempted) : 0}%</b>
                </button>
                <button aria-pressed={!accuracyMode} onClick={() => setMetric('speed')}>
                  Attempts/min <b>{p.elapsed > 0 ? ((attempted * 60) / p.elapsed).toFixed(1) : '—'}</b>
                </button>
              </div>
              <ResponsiveContainer width="100%" height={155}>
                <LineChart data={series} margin={{ right: 14, top: 10 }}>
                  <XAxis
                    dataKey="round"
                    minTickGap={16}
                    fontSize={10}
                    stroke="rgb(var(--muted))"
                    tickFormatter={(n) => '#' + n}
                  />
                  <YAxis
                    width={39}
                    fontSize={10}
                    stroke="rgb(var(--muted))"
                    domain={accuracyMode ? [0, 100] : [0, 'auto']}
                    unit={accuracyMode ? '%' : ''}
                  />
                  <Tooltip
                    isAnimationActive={false}
                    contentStyle={tooltipStyle}
                    labelFormatter={(round) =>
                      'Round ' + round + ' · ' + (series[Number(round) - 1]?.label ?? '')
                    }
                    formatter={(v, _key, point) => [
                      point.payload.noAnswers
                        ? 'No answers'
                        : !accuracyMode && point.payload.noTime
                          ? 'No time logged'
                          : v + (accuracyMode ? '%' : ''),
                      accuracyMode ? 'Accuracy' : 'Attempts/min',
                    ]}
                  />
                  <Line
                    isAnimationActive={false}
                    dataKey={metric}
                    type="monotone"
                    strokeWidth={2.5}
                    dot={series.length === 1}
                    activeDot={{ r: 4 }}
                    stroke={accuracyMode ? 'rgb(var(--success))' : 'rgb(var(--accent))'}
                  />
                </LineChart>
              </ResponsiveContainer>
              <div className="text-center text-xs text-muted">Drill rounds · oldest to newest</div>
            </>
          ) : (
            <p>Finish a speed drill to compare accuracy and pace.</p>
          )}
        </div>
        <div>
          <h3 className="font-semibold">Topics to revisit</h3>
          <p>Below 85% accuracy after at least five attempts.</p>
          {p.weak.length ? (
            p.weak.map((t) => (
              <div key={t.name} className="mb-3">
                <div className="flex justify-between gap-3">
                  {t.name}
                  <span className="text-warning">
                    {t.correct}/{t.attempts} correct
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 rounded bg-surface-3">
                  <div
                    className="h-full rounded bg-warning"
                    style={{ width: (t.correct * 100) / t.attempts + '%' }}
                  />
                </div>
              </div>
            ))
          ) : (
            <p className="text-muted">No topics to revisit in this period.</p>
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
  const [hour, setHour] = useState(0);
  function inspectHour(state: { activeTooltipIndex?: number }) {
    if (state.activeTooltipIndex !== undefined) setHour(state.activeTooltipIndex);
  }
  return (
    <>
      <div className="mb-2 flex justify-between gap-2">
        <span className="text-xs text-muted">Scheduled start · IST</span>
        {hour !== undefined && hours[hour] && (
          <span className="text-xs whitespace-nowrap text-accent">
            {hours[hour].hour} · {formatDuration(hours[hour].minutes)}
          </span>
        )}
      </div>

      <ResponsiveContainer width="100%" height={160}>
        <BarChart barCategoryGap="18%" data={hours} onMouseMove={inspectHour} onClick={inspectHour}>
          <defs>
            <linearGradient id="hour-ink" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#4fe6c0" />
              <stop offset="1" stopColor="#2681da" />
            </linearGradient>
          </defs>
          <YAxis
            width={42}
            fontSize={10}
            stroke="rgb(var(--muted))"
            tickFormatter={(n) => formatDuration(n)}
            allowDecimals={false}
          />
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
            maxBarSize={48}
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
