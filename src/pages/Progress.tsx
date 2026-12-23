import ShinyText from '@/components/ui/ShinyText';
import { WaterLevel } from '@/components/ui/WaterLevel';
import ActivityRibbon from '@/components/ui/ActivityRibbon';
import { Picker } from '@/components/ui/Picker';
import MagicBento from '@/components/ui/MagicBento';
import { useTheme } from '@/features/theme/useTheme';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import './progress-report.css';
import { PracticeInsights } from '@/components/dashboard/PracticeInsights';
import { RoundSummary } from '@/components/subjects/RoundSummary';
import { useMemo, useState, useRef, useLayoutEffect } from 'react';
import { useReducedMotion } from 'motion/react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  AlertTriangle,
  CalendarCheck2,
  Clock3,
  Flame,
  RefreshCw,
  Sparkles,
  Target,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AnimatedNumber, ProgressBar } from '@/components/ui/progress';
import { PillTabs } from '@/components/ui/pill-tabs';
import { EmptyState, Skeleton } from '@/components/ui/skeleton';
import { TASK_STATUS_META, TASK_STATUS_ORDER } from '@/features/tasks/statusMeta';
import {
  useAllPlans,
  useMocks,
  useSettings,
  useStudyStreak,
  useSubjectData,
  useTasksRange,
} from '@/hooks/useStudyData';
import {
  buildDailySeries,
  calculateDayStats,
  getMockMetrics,
  round1,
  type DailySeriesPoint,
} from '@/lib/calculations';
import {
  addDaysKey,
  dateKeyRange,
  formatDayAndDate,
  formatDuration,
  formatLongDate,
  formatMonthYear,
  formatShortDate,
  formatTime12h,
  getDayOfWeek,
  getKolkataMinutes,
  getMonthRange,
  getTodayKey,
  getWeekRange,
  isValidDateKey,
} from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn, formatNumber, pluralize } from '@/lib/utils';
import type { TaskStatus } from '@/types/database.types';

type PeriodTab = 'today' | 'week' | 'seven' | 'thirty' | 'previous' | 'month' | 'custom';

const PERIOD_TABS: { value: PeriodTab; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'seven', label: 'Last 7 days' },
  { value: 'thirty', label: 'Last 30 days' },
  { value: 'previous', label: 'Previous month' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'custom', label: 'Custom' },
];

const WEEKDAY_ROWS = ['Mon', '', 'Wed', '', 'Fri', '', 'Sun'];

interface TipDatum {
  tipTitle?: string;
  tipLines?: string[];
}

/** Small shared chart tooltip driven only by the datum's precomputed lines. */
function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload?: TipDatum }> }) {
  if (!active || !payload || payload.length === 0) return null;
  const datum = payload[0]?.payload;
  if (!datum) return null;
  return (
    <div className="max-w-[250px] rounded-xl border border-line bg-surface-2/95 px-3 py-2 text-[11px] shadow-floating backdrop-blur-md">
      {datum.tipTitle ? <p className="font-semibold text-ink">{datum.tipTitle}</p> : null}
      {datum.tipLines?.map((line) => (
        <p key={line} className="mt-0.5 leading-relaxed text-muted">
          {line}
        </p>
      ))}
    </div>
  );
}

const AXIS_TICK = { fill: 'rgb(var(--faint))', fontSize: 10 };
const GRID_STROKE = 'rgb(var(--line))';
const TOOLTIP_CURSOR = { fill: 'rgb(var(--surface-3) / 0.4)' };

function heatColor(point: DailySeriesPoint | null): string {
  if (!point) return 'bg-transparent';
  if (point.isFuture) return 'bg-transparent';
  if (point.isRestDay) return 'border border-line bg-surface-2';
  if (point.studied) {
    if (point.completionPct >= 90) return 'bg-success';
    if (point.completionPct >= 65) return 'bg-success/70';
    if (point.completionPct >= 35) return 'bg-success/45';
    return 'bg-success/25';
  }
  return point.academicCount > 0 ? 'bg-surface-3' : 'bg-surface-2/60';
}

export default function Progress() {
  const { resolved } = useTheme();
  const { user } = useAuth();
  const { prefs } = usePreferences(user?.id ?? '');
  const reduceMotion = useReducedMotion() || prefs.motion !== 'Full';
  const today = getTodayKey();
  const nowMinutes = getKolkataMinutes();
  const minDate = addDaysKey(today, -180);
  const heatStart = addDaysKey(today, -83);

  const [period, setPeriod] = useState<PeriodTab>('seven');
  const [customStart, setCustomStart] = useState(() => addDaysKey(getTodayKey(), -13));
  const [customEnd, setCustomEnd] = useState(() => getTodayKey());

  const { data: settings } = useSettings();
  const { data: plans = [] } = useAllPlans();
  const { data: allMocks = [] } = useMocks();
  const { data: subjectData } = useSubjectData();
  const { data: streak, isLoading: streakLoading } = useStudyStreak();
  const weekStartsOn = settings?.week_starts_on === 0 ? 0 : 1;

  const range = useMemo(() => {
    if (period === 'today') {
      return { start: today, end: today, label: formatLongDate(today) };
    }
    if (period === 'seven' || period === 'thirty') {
      const start = addDaysKey(today, period === 'seven' ? -6 : -29);
      return {
        start,
        end: today,
        label: formatShortDate(start) + ' – ' + formatShortDate(today),
      };
    }
    if (period === 'previous') {
      const last = addDaysKey(getMonthRange(today).start, -1);
      return { ...getMonthRange(last), label: formatMonthYear(last) };
    }
    if (period === 'week') {
      const week = getWeekRange(today, weekStartsOn);
      const end = week.end > today ? today : week.end;
      return {
        start: week.start,
        end,
        label: `${formatShortDate(week.start)} – ${formatShortDate(week.end)}`,
      };
    }
    if (period === 'month') {
      const month = getMonthRange(today);
      const end = month.end > today ? today : month.end;
      return { start: month.start, end, label: formatMonthYear(today) };
    }
    const start =
      !isValidDateKey(customStart) || customStart < minDate
        ? minDate
        : customStart > today
          ? today
          : customStart;
    const rawEnd =
      !isValidDateKey(customEnd) || customEnd > today ? today : customEnd < minDate ? minDate : customEnd;
    const end = rawEnd < start ? start : rawEnd;
    return {
      start,
      end,
      label: start === end ? formatLongDate(start) : `${formatShortDate(start)} – ${formatShortDate(end)}`,
    };
  }, [period, today, weekStartsOn, customStart, customEnd, minDate]);

  const mocks = useMemo(
    () => allMocks.filter((m) => m.test_date >= range.start && m.test_date <= range.end),
    [allMocks, range],
  );
  const firstNeeded = getWeekRange(range.start, weekStartsOn).start;
  const dataStart = firstNeeded < heatStart ? firstNeeded : heatStart;
  const { data: tasks = [], isLoading, isError, error, refetch } = useTasksRange(dataStart, today);

  const restDates = useMemo(
    () => new Set(plans.filter((p) => p.is_rest_day).map((p) => p.plan_date)),
    [plans],
  );
  const isRestDay = (date: string) => restDates.has(date);
  const dates = useMemo(() => dateKeyRange(range.start, range.end), [range.start, range.end]);
  const heatDates = useMemo(() => dateKeyRange(heatStart, today), [heatStart, today]);

  const series = useMemo(
    () => buildDailySeries(dates, tasks, today, isRestDay, nowMinutes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dates, tasks, today, restDates, nowMinutes],
  );
  const heatSeries = useMemo(
    () => buildDailySeries(heatDates, tasks, today, isRestDay, nowMinutes),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heatDates, tasks, today, restDates, nowMinutes],
  );

  const rangeTasks = useMemo(
    () => tasks.filter((t) => t.scheduled_date >= range.start && t.scheduled_date <= range.end),
    [tasks, range.start, range.end],
  );

  const totals = useMemo(() => {
    let credits = 0;
    let academic = 0;
    let actualMinutes = 0;
    let plannedMinutes = 0;
    for (const point of series) {
      credits += (point.completionPct / 100) * point.academicCount;
      academic += point.academicCount;
      actualMinutes += point.actualMinutes;
      plannedMinutes += point.plannedMinutes;
    }
    return {
      completionPct: academic > 0 ? (credits / academic) * 100 : 0,
      academic,
      actualMinutes,
      plannedMinutes,
    };
  }, [series]);

  const applicableDays = useMemo(() => series.filter((p) => p.academicCount > 0), [series]);
  const studiedDays = applicableDays.filter((p) => p.studied).length;
  const consistency = applicableDays.length > 0 ? (studiedDays / applicableDays.length) * 100 : null;

  const statusCounts = useMemo(() => {
    const counts = Object.fromEntries(TASK_STATUS_ORDER.map((status) => [status, 0])) as Record<
      TaskStatus,
      number
    >;
    for (const task of rangeTasks) {
      if (!task.is_break) counts[task.status] += 1;
    }
    return counts;
  }, [rangeTasks]);
  const missedTasks = useMemo(
    () =>
      rangeTasks.filter(
        (t) =>
          !t.is_break &&
          ['not_done', 'slept', 'distracted', 'skipped'].includes(t.status) &&
          (t.scheduled_date < today ||
            t.scheduled_end.slice(0, 5) <=
              String(Math.floor(nowMinutes / 60)).padStart(2, '0') +
                ':' +
                String(nowMinutes % 60).padStart(2, '0')),
      ),
    [rangeTasks, today, nowMinutes],
  );
  const missedCount = missedTasks.length;

  const subjectTime = useMemo(() => {
    const map = new Map<string, { name: string; actual: number; planned: number }>();
    const subjects = subjectData?.subjects ?? [];
    for (const task of rangeTasks) {
      if (task.is_break || task.actual_minutes <= 0) continue;
      const key = task.subject_id ?? 'other';
      const subject = subjects.find((s) => s.id === task.subject_id);
      const name = subject?.short_name || subject?.name || 'Other';
      const current = map.get(key) ?? { name, actual: 0, planned: 0 };
      current.actual += task.actual_minutes;
      current.planned += task.planned_minutes;
      map.set(key, current);
    }
    return [...map.values()].sort((a, b) => b.actual - a.actual);
  }, [rangeTasks, subjectData]);
  const subjectTotalActual = subjectTime.reduce((sum, item) => sum + item.actual, 0);

  // Keep future calendar slots out of recorded values and all KPI denominators.
  const calendarEnd =
    period === 'week'
      ? getWeekRange(today, weekStartsOn).end
      : period === 'month'
        ? getMonthRange(today).end
        : range.end;
  const upcoming = useMemo(
    () => (calendarEnd > range.end ? dateKeyRange(addDaysKey(range.end, 1), calendarEnd) : []),
    [calendarEnd, range.end],
  );
  const hoursByDay = useMemo(() => {
    const totals = new Map<string, Map<string, number>>();
    for (const t of rangeTasks) {
      if (t.is_break || t.actual_minutes <= 0) continue;
      const hours = totals.get(t.scheduled_date) ?? new Map<string, number>();
      const hour = t.scheduled_start.split(':')[0].padStart(2, '0') + ':00';
      hours.set(hour, (hours.get(hour) ?? 0) + t.actual_minutes);
      totals.set(t.scheduled_date, hours);
    }
    return totals;
  }, [rangeTasks]);
  const completionData = useMemo(
    () =>
      series
        .map((point) => ({
          label: formatShortDate(point.date),
          value: round1(point.completionPct),
          untilMinute: point.date === today ? nowMinutes : 1439,
          hours: Array.from(hoursByDay.get(point.date) ?? [])
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([time, min]) => formatTime12h(time) + ' · ' + formatDuration(min)),
          badge: point.isRestDay
            ? 'Rest day'
            : point.academicCount
              ? point.completedCount + '/' + point.academicCount + ' sessions done'
              : 'No sessions',
          detail:
            formatDayAndDate(point.date) +
            ' · ' +
            (point.isRestDay
              ? 'Rest day'
              : formatDuration(point.actualMinutes) +
                ' recorded / ' +
                formatDuration(point.plannedMinutes) +
                ' planned'),
        }))
        .concat(
          upcoming.map((date) => ({
            label: formatShortDate(date),
            value: 0,
            untilMinute: 1439,
            hours: [],
            badge: 'Upcoming',
            detail: formatDayAndDate(date) + ' · Upcoming',
          })),
        ),
    [series, upcoming, hoursByDay, today, nowMinutes],
  );

  const week = getWeekRange(range.end, weekStartsOn);
  const weekDays = dateKeyRange(week.start, week.end);
  const weekPoints = buildDailySeries(weekDays, tasks, today, isRestDay, nowMinutes);

  const mockTrend = useMemo(
    () =>
      [...mocks]
        .sort((a, b) => a.test_date.localeCompare(b.test_date) || a.created_at.localeCompare(b.created_at))
        .map((mock) => {
          const metrics = getMockMetrics(mock);
          return {
            date: formatShortDate(mock.test_date),
            score: round1(metrics.scorePct),
            tipTitle: `${mock.name} · ${formatShortDate(mock.test_date)}`,
            tipLines: [
              `${mock.exam_type} ${mock.stage.replace('_', ' ')} · ${mock.platform}`,
              `Score ${Number(mock.total_score)} / ${Number(mock.max_marks)} (${formatNumber(metrics.scorePct, 1)}% normalized)`,
              `Overall accuracy: ${metrics.accuracyPct == null ? 'not recorded' : `${formatNumber(metrics.accuracyPct, 1)}%`}`,
            ],
          };
        }),
    [mocks],
  );

  const sectionAccuracy = useMemo(() => {
    const map = new Map<string, { name: string; correct: number; incorrect: number; attempts: number }>();
    for (const mock of mocks) {
      for (const section of mock.sections) {
        if (section.correct_answers + section.incorrect_answers <= 0) continue;
        const name = section.name.trim() || 'Unnamed section';
        const current = map.get(name) ?? {
          name,
          correct: 0,
          incorrect: 0,
          attempts: 0,
        };
        current.correct += section.correct_answers;
        current.incorrect += section.incorrect_answers;
        current.attempts += section.attempted_questions;
        map.set(name, current);
      }
    }
    return [...map.values()]
      .map((item) => {
        const accuracy = round1((item.correct / (item.correct + item.incorrect)) * 100);
        return {
          ...item,
          accuracy,
          tipTitle: item.name,
          tipLines: [
            `Weighted accuracy ${accuracy}% across ${item.correct + item.incorrect} attempted answers`,
            `${item.correct} correct · ${item.incorrect} incorrect · ${item.attempts} attempted`,
          ],
        };
      })
      .sort((a, b) => b.accuracy - a.accuracy);
  }, [mocks]);

  const insights = useMemo(() => {
    if (totals.academic === 0) {
      return [
        "No academic sessions were planned in this range yet. Open the Dashboard to generate today's plan, or choose a wider range.",
      ];
    }
    const lines: string[] = [];
    lines.push(
      `Average completion in this range is ${formatNumber(totals.completionPct, 1)}% across ${totals.academic} academic ${pluralize(totals.academic, 'session')}.`,
    );
    lines.push(
      `Recorded study time is ${formatDuration(totals.actualMinutes)} against ${formatDuration(totals.plannedMinutes)} planned.`,
    );
    if (consistency != null) {
      lines.push(
        `You recorded study on ${studiedDays} of ${applicableDays.length} days with planned sessions (${formatNumber(consistency, 1)}% consistency).`,
      );
    }
    if (subjectTime[0]) {
      lines.push(
        `Most recorded study time went to ${subjectTime[0].name} (${formatDuration(subjectTime[0].actual)}, ${Math.round((subjectTime[0].actual / Math.max(1, subjectTotalActual)) * 100)}% of actual time).`,
      );
    }
    const missedParts = ['slept', 'skipped', 'not_done', 'distracted'].flatMap((status) => {
      const count = missedTasks.filter((t) => t.status === status).length;
      return count ? [status.replace('_', ' ') + ' ' + count] : [];
    });
    if (missedCount > 0) {
      lines.push(
        `${missedCount} ${pluralize(missedCount, 'session')} marked missed (${missedParts.join(', ')}). These were not auto-completed.`,
      );
    } else {
      lines.push('No elapsed sessions have a missed status in this range.');
    }
    if (statusCounts.partial > 0 || statusCounts.pending > 0) {
      lines.push(
        `${statusCounts.partial} partial and ${statusCounts.pending} pending ${pluralize(statusCounts.partial + statusCounts.pending, 'session')} still carry their recorded credit.`,
      );
    }
    const bestDay = [...applicableDays]
      .filter((p) => !p.isFuture && p.completionPct > 0)
      .sort((a, b) => b.completionPct - a.completionPct)[0];
    if (bestDay && applicableDays.length > 1) {
      lines.push(
        `Best day in this range: ${formatDayAndDate(bestDay.date)} at ${formatNumber(bestDay.completionPct, 1)}% completion.`,
      );
    }
    return lines;
  }, [
    totals,
    consistency,
    studiedDays,
    applicableDays,
    subjectTime,
    subjectTotalActual,
    statusCounts,
    missedCount,
    missedTasks,
  ]);

  const todaySummary = useMemo(() => {
    if (period !== 'today') return null;
    return calculateDayStats(rangeTasks, {
      nowMinutes,
      relation: 'today',
      isRestDay: isRestDay(today),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, rangeTasks, nowMinutes, today, restDates]);

  const handleCustomStart = (value: string) => {
    if (!isValidDateKey(value)) return;
    const next = value < minDate ? minDate : value > today ? today : value;
    setCustomStart(next);
    if (next > customEnd) setCustomEnd(next);
  };
  const handleCustomEnd = (value: string) => {
    if (!isValidDateKey(value)) return;
    const next = value > today ? today : value < minDate ? minDate : value;
    setCustomEnd(next);
    if (next < customStart) setCustomStart(next);
  };

  const header = (
    <div className="flex flex-col gap-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">Study insights</p>
        <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-ink sm:text-[26px]">
          <ShinyText text="Progress" />
        </h1>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
          Compare your recorded study time with your plan and see which days you followed through.
        </p>
      </div>
      <div className="surface-card flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <PillTabs
            options={PERIOD_TABS}
            value={period}
            onChange={setPeriod}
            layoutId="progress-period-pill"
            ariaLabel="Progress date range"
          />
          <span className="text-[11.5px] text-muted">{range.label}</span>
        </div>
        {period === 'custom' ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-[11px] text-faint">
              From
              <Picker
                type="date"
                value={customStart}
                min={minDate}
                max={today}
                onChange={(event) => handleCustomStart(event.target.value)}
                className="field h-8 w-[142px] px-2 font-mono text-[12px]"
              />
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-faint">
              To
              <Picker
                type="date"
                value={customEnd}
                min={customStart > minDate ? customStart : minDate}
                max={today}
                onChange={(event) => handleCustomEnd(event.target.value)}
                className="field h-8 w-[142px] px-2 font-mono text-[12px]"
              />
            </label>
            <span className="text-[10.5px] text-faint">Up to 180 days back</span>
          </div>
        ) : null}
      </div>
    </div>
  );

  if (isError) {
    return (
      <div className="space-y-4 sm:space-y-5">
        {header}
        <div className="surface-card p-5">
          <EmptyState
            icon={AlertTriangle}
            title="Could not load your progress data"
            description={toAppError(error).userMessage}
            action={
              <Button size="sm" variant="secondary" onClick={() => void refetch()}>
                <RefreshCw className="h-3.5 w-3.5" /> Try again
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4 sm:space-y-5">
        {header}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[104px] rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-12">
          <Skeleton className="h-[310px] xl:col-span-7" />
          <Skeleton className="h-[310px] xl:col-span-5" />
          <Skeleton className="h-[290px] xl:col-span-7" />
          <Skeleton className="h-[290px] xl:col-span-5" />
          <Skeleton className="h-[250px] xl:col-span-7" />
          <Skeleton className="h-[250px] xl:col-span-5" />
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: 'Completion',
      fill: totals.completionPct,
      value: `${formatNumber(totals.completionPct, 1)}%`,
      numeric: round1(totals.completionPct),
      caption: `${totals.academic} ${pluralize(totals.academic, 'session')}`,
      icon: Target,
      color: 'text-accent',
      className: 'bg-accent/10 border-accent/20',
    },
    {
      label: 'Study time',
      fill: totals.plannedMinutes ? (100 * totals.actualMinutes) / totals.plannedMinutes : 0,
      value: formatDuration(totals.actualMinutes),
      numeric: null,
      caption: `Planned ${formatDuration(totals.plannedMinutes)}`,
      icon: Clock3,
      color: 'text-info',
      className: 'bg-info/10 border-info/20',
    },
    {
      label: 'Consistency',
      fill: consistency ?? 0,
      value: consistency == null ? '—' : `${formatNumber(consistency, 1)}%`,
      numeric: consistency == null ? null : round1(consistency),
      caption:
        applicableDays.length > 0
          ? `${studiedDays} of ${applicableDays.length} planned days`
          : 'No planned days',
      icon: CalendarCheck2,
      color: 'text-success',
      className: 'bg-success/10 border-success/20',
    },
    {
      label: 'Current streak',
      fill: streak?.longest ? (100 * streak.current) / streak.longest : 0,
      value: streakLoading ? '—' : `${streak?.current ?? 0} ${pluralize(streak?.current ?? 0, 'day')}`,
      numeric: null,
      caption: streakLoading
        ? 'Loading streak…'
        : `Best · ${streak?.longest ?? 0} ${pluralize(streak?.longest ?? 0, 'day')}`,
      icon: Flame,
      color: 'text-orange',
      className: 'bg-orange/10 border-orange/20',
    },
  ];

  return (
    <div className="progress-content space-y-4 sm:space-y-5">
      {header}

      {todaySummary && todaySummary.isRestDay ? (
        <div className="rounded-xl border border-line bg-surface-2/50 px-4 py-2.5 text-xs text-muted">
          Today is marked as a rest day, so there are no academic sessions to complete. The heatmap below
          still shows your wider history.
        </div>
      ) : null}

      <MagicBento
        className="report-stats"
        clickEffect={false}
        intro={false}
        theme={resolved}
        columns={4}
        rowHeight={146}
        radius={18}
        gap={12}
        disableAnimations={reduceMotion}
        items={kpis.map((kpi) => ({
          id: kpi.label,
          content: (
            <div className="report-stat">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'grid h-7 w-7 shrink-0 place-items-center rounded-lg border',
                    kpi.color,
                    kpi.className,
                  )}
                >
                  <kpi.icon size={15} />
                </span>
                <h2 className="text-xs font-medium text-muted">{kpi.label}</h2>
              </div>
              <strong className="mt-2 font-semibold leading-tight tracking-tight text-ink tabular-nums">
                {kpi.numeric != null && !reduceMotion ? (
                  <AnimatedNumber value={kpi.numeric} decimals={1} suffix="%" />
                ) : (
                  kpi.value
                )}
              </strong>
              <p className="mb-3 mt-0.5 text-xs text-muted">{kpi.caption}</p>
              <ProgressBar
                className={cn('mt-auto', kpi.color)}
                value={kpi.fill}
                indicatorClassName="report-fill"
              />
            </div>
          ),
        }))}
      />
      <div className="daily-collage">
        <section
          aria-label="Day by day"
          className="surface-card min-w-0 p-4 lg:col-span-5 2xl:col-span-4 flex flex-col justify-center"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Day by day</h2>
            <span className="text-xs text-muted">
              {formatShortDate(week.start)} – {formatShortDate(week.end)}
            </span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1">
            {weekDays.map((date) => {
              const point = weekPoints.find((p) => p.date === date);
              const future = date > today;
              const percent = Math.round(point?.completionPct ?? 0);
              const value = future ? '' : point?.isRestDay ? 'Rest' : percent + '%';
              const info = formatDayAndDate(date) + ' · ' + (value || 'Upcoming');
              return (
                <div
                  key={date}
                  className="flex flex-col items-center gap-2 text-xs"
                  title={info}
                  aria-label={info}
                  role="img"
                >
                  <strong className="h-4 tabular-nums">{value}</strong>
                  <div
                    className={cn(
                      'relative h-24 lg:h-[92px] w-full max-w-10 rounded-xl overflow-hidden',
                      future ? 'border border-dashed border-line' : 'bg-surface-3/80',
                    )}
                  >
                    {!future && <WaterLevel level={percent} />}
                  </div>
                  <span className={date === today ? 'font-bold text-accent' : 'text-muted'}>
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][getDayOfWeek(date)]}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        <section
          className="surface-card min-w-0 p-4 sm:p-5 lg:col-span-7 2xl:col-span-8 lg:order-first"
          aria-label="Daily completion chart"
        >
          <ActivityRibbon
            key={period + range.start + range.end}
            recorded={series.length}
            data={completionData}
            width={600}
            height={234}
            formatValue={formatCompletion}
            color={resolved === 'dark' ? '#a99aff' : '#654ad6'}
          />
        </section>

        <StudyTimeBars key={range.start + range.end} series={series} />
      </div>

      {/* Mock trend + section accuracy */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section
          className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-7"
          aria-label="Mock score trend chart"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Mock score trend</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Normalized percentage of maximum marks. Tests in the selected date range.
              </p>
            </div>
            <Badge variant="default">
              {mocks.length} {pluralize(mocks.length, 'mock')}
            </Badge>
          </div>
          {mockTrend.length === 0 ? (
            <EmptyState
              compact
              className="mt-4 h-[230px]"
              icon={Sparkles}
              title="No mock trend yet"
              description="Add mock results on the Mock Tests page to see your normalized score trend here."
            />
          ) : (
            <div className="mt-4 h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={mockTrend} margin={{ top: 8, right: 12, left: -22, bottom: 0 }}>
                  <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="date"
                    tick={AXIS_TICK}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={20}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tick={AXIS_TICK}
                    tickFormatter={(value: number) => `${value}%`}
                    tickLine={false}
                    axisLine={false}
                    width={46}
                  />
                  <Tooltip
                    content={<ChartTooltip />}
                    cursor={{
                      stroke: 'rgb(var(--accent))',
                      strokeOpacity: 0.3,
                      strokeWidth: 1,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="score"
                    stroke="rgb(var(--accent))"
                    strokeWidth={2.2}
                    dot={{ r: 3.2, fill: 'rgb(var(--accent))', strokeWidth: 0 }}
                    activeDot={{
                      r: 5,
                      fill: 'rgb(var(--accent))',
                      stroke: 'rgb(var(--surface))',
                      strokeWidth: 2,
                    }}
                    isAnimationActive={!reduceMotion}
                    animationDuration={800}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section
          className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-5"
          aria-label="Section accuracy comparison"
        >
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Section accuracy</h2>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Weighted by attempted questions across mocks in this period. Only sections with correct and
              incorrect counts are shown.
            </p>
          </div>
          {sectionAccuracy.length === 0 ? (
            <EmptyState
              compact
              className="mt-4"
              icon={Target}
              title="No section accuracy yet"
              description="Add correct and incorrect answers to mock sections to compare them here."
            />
          ) : (
            <div
              className="mt-4 w-full"
              style={{
                height: Math.max(170, sectionAccuracy.length * 38 + 30),
              }}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={sectionAccuracy}
                  layout="vertical"
                  margin={{ top: 0, right: 18, left: 2, bottom: 0 }}
                >
                  <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                    tick={AXIS_TICK}
                    tickFormatter={(value: number) => `${value}%`}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={104}
                    tick={{ fill: 'rgb(var(--muted))', fontSize: 10.5 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip isAnimationActive={false} content={<ChartTooltip />} cursor={TOOLTIP_CURSOR} />
                  <Bar
                    dataKey="accuracy"
                    activeBar={{ stroke: 'rgb(var(--ink))', strokeWidth: 1.5 }}
                    radius={[0, 4, 4, 0]}
                    maxBarSize={18}
                    isAnimationActive={!reduceMotion}
                    animationDuration={300}
                  >
                    {sectionAccuracy.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={
                          entry.accuracy >= 80
                            ? 'rgb(var(--success))'
                            : entry.accuracy >= 60
                              ? 'rgb(var(--accent))'
                              : 'rgb(var(--warning))'
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>

      {/* Heatmap + subject time */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <Heatmap heatSeries={heatSeries} heatStart={heatStart} today={today} />

        <section
          className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-5"
          aria-label="Subject-wise study time"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Subject-wise time</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Actual minutes recorded in this range, grouped by subject. Unassigned sessions are shown as
                Other.
              </p>
            </div>
            <Badge variant="default">{formatDuration(subjectTotalActual)}</Badge>
          </div>
          {subjectTime.length === 0 ? (
            <EmptyState
              compact
              className="mt-4"
              icon={Clock3}
              title="No actual study time recorded in this range"
              description="Link a timer to a task or add actual minutes in task details. Scheduled duration alone is never shown as study time."
            />
          ) : (
            <ul className="mt-4 space-y-3">
              {subjectTime.map((item) => {
                const share = subjectTotalActual > 0 ? (item.actual / subjectTotalActual) * 100 : 0;
                return (
                  <li key={item.name}>
                    <div className="mb-1.5 flex items-baseline justify-between gap-3">
                      <span className="truncate text-[12.5px] font-medium text-ink">{item.name}</span>
                      <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-muted">
                        {formatDuration(item.actual)}{' '}
                        <span className="text-faint">· {Math.round(share)}%</span>
                      </span>
                    </div>
                    <ProgressBar
                      value={share}
                      height="h-1.5"
                      indicatorClassName="bg-gradient-to-r from-accent to-info"
                    />
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <RoundSummary start={range.start} end={range.end} />
      <PracticeInsights
        tasks={rangeTasks}
        start={range.start}
        end={range.end}
        subjects={subjectTime}
        mocks={mocks}
      />
      {/* Sessions & misses + insights */}
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <section
          className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-5"
          aria-label="Session status breakdown"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Sessions & misses</h2>
              <p className="mt-0.5 text-[11.5px] text-muted">
                Status of academic sessions in the selected range.
              </p>
            </div>
            <Badge variant={missedCount > 0 ? 'danger' : 'default'}>{missedCount} missed</Badge>
          </div>
          {totals.academic > 0 && (
            <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
              {TASK_STATUS_ORDER.filter((status) => statusCounts[status] > 0).map((status) => (
                <span
                  key={status}
                  style={{
                    flex: statusCounts[status],
                    background: TASK_STATUS_META[status].hex,
                  }}
                  title={TASK_STATUS_META[status].label + ' · ' + statusCounts[status]}
                />
              ))}
            </div>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
            {TASK_STATUS_ORDER.map((status) => {
              const meta = TASK_STATUS_META[status];
              const isMissed =
                status === 'not_done' ||
                status === 'slept' ||
                status === 'skipped' ||
                status === 'distracted';
              return (
                <div
                  key={status}
                  className="flex items-center justify-between gap-2 rounded-xl border border-line/70 bg-surface-2/35 px-2.5 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'grid h-6 w-6 shrink-0 place-items-center rounded-md',
                        meta.bgClass,
                        meta.textClass,
                      )}
                    >
                      <meta.icon className="h-3.5 w-3.5" />
                    </span>
                    <span
                      className={cn(
                        'truncate text-[11px]',
                        isMissed && statusCounts[status] > 0 ? 'text-ink' : 'text-muted',
                      )}
                    >
                      {status === 'partial'
                        ? 'Partial'
                        : status === 'pending'
                          ? 'Pending'
                          : status === 'slept'
                            ? 'Slept'
                            : meta.label}
                    </span>
                  </span>
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-ink">
                    {statusCounts[status]}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[10.5px] leading-relaxed text-faint">
            Missed sessions have ended and are marked not done, slept, distracted or skipped. Pending, partial
            and not started sessions keep their existing credit (0% for not started) and are never auto-marked
            complete when their scheduled time passes.
          </p>
        </section>

        <section className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-7" aria-label="Progress insights">
          <div>
            <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-ink">
              <Sparkles className="h-4 w-4 text-accent" /> What your records show
            </h2>
            <p className="mt-0.5 text-[11.5px] text-muted">
              Deterministic statements calculated only from the records in this range. No predictions or
              estimates.
            </p>
          </div>
          <ul className="mt-3.5 space-y-2">
            {insights.map((line) => (
              <li
                key={line}
                className="flex items-start gap-2.5 rounded-xl border border-line/65 bg-surface-2/30 px-3 py-2.5 text-[12px] leading-relaxed text-muted"
              >
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {line}
              </li>
            ))}
          </ul>
          {todaySummary ? (
            <p className="mt-3 text-[10.5px] text-faint">
              Today: {formatDuration(todaySummary.actualMinutes)} actual out of{' '}
              {formatDuration(todaySummary.plannedMinutes)} planned ·{' '}
              {formatNumber(todaySummary.completionPct, 1)}% completion · {todaySummary.completedCount}{' '}
              completed · {todaySummary.partialCount} partial · {todaySummary.missedCount} missed.
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function formatCompletion(value: number) {
  return value + '%';
}
function Heatmap({
  heatSeries,
  heatStart,
  today,
}: {
  heatSeries: DailySeriesPoint[];
  heatStart: string;
  today: string;
}) {
  const [heatDate, setHeatDate] = useState('');
  const heatCells = useMemo(() => {
    const startPad = (getDayOfWeek(heatStart) + 6) % 7;
    const cells: (DailySeriesPoint | null)[] = [
      ...Array.from({ length: startPad }, () => null),
      ...heatSeries,
    ];
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [heatStart, heatSeries]);
  const hoverDay = heatSeries.find((p) => p.date === (heatDate || today));
  const heatPlannedDays = heatSeries.filter((p) => p.academicCount > 0).length;
  const heatStudiedDays = heatSeries.filter((p) => p.academicCount > 0 && p.studied).length;

  return (
    <section className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-7" aria-label="Study consistency heatmap">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Consistency heatmap</h2>
          <p className="mt-0.5 text-[11.5px] text-muted">
            Last 12 weeks. Brighter green means higher recorded completion on that day.
          </p>
        </div>
        <Badge variant="success">
          {heatStudiedDays} of {heatPlannedDays} planned days studied
        </Badge>
      </div>
      <div className="mx-auto mt-4 flex max-w-[440px] gap-1.5 p-1">
        <div className="grid shrink-0 grid-rows-[repeat(7,1fr)] gap-1 pr-1 text-[9px] leading-none text-faint">
          {WEEKDAY_ROWS.map((label, index) => (
            <span key={index} className="flex items-center">
              {label}
            </span>
          ))}
        </div>
        <div
          className="grid min-w-0 flex-1 auto-cols-fr grid-flow-col grid-rows-[repeat(7,auto)] gap-1"
          role="group"
          aria-label="Daily study heatmap for the last 12 weeks"
        >
          {heatCells.map((point, index) =>
            point ? (
              <button
                type="button"
                onFocus={() => setHeatDate(point.date)}
                onClick={() => setHeatDate(point.date)}
                onMouseEnter={() => setHeatDate(point.date)}
                aria-label={formatDayAndDate(point.date) + ' · ' + formatDuration(point.actualMinutes)}
                key={point.date}
                title={`${formatDayAndDate(point.date)} · ${point.isRestDay ? 'Rest day' : `${round1(point.completionPct)}% completion · ${formatDuration(point.actualMinutes)} actual`}`}
                className={cn(
                  'aspect-square w-full min-w-0 rounded-[4px] transition-colors hover:ring-1 hover:ring-accent',
                  heatColor(point),
                  heatDate === point.date && 'ring-1 ring-accent',
                )}
              />
            ) : (
              <div key={`empty-${index}`} className="aspect-square" aria-hidden="true" />
            ),
          )}
        </div>
      </div>
      {hoverDay && (
        <p className="mt-3 text-xs text-muted" aria-live="polite">
          {formatDayAndDate(hoverDay.date)} ·{' '}
          {hoverDay.isRestDay
            ? 'Rest day'
            : Math.round(hoverDay.completionPct) +
              '% complete · ' +
              formatDuration(hoverDay.actualMinutes) +
              ' recorded'}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10.5px] text-faint">
        <span className="inline-flex items-center gap-1.5">
          Less
          <span className="h-2.5 w-2.5 rounded-[2px] bg-surface-2/80" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-success/25" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-success/45" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-success/70" />
          <span className="h-2.5 w-2.5 rounded-[2px] bg-success" />
          More
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] border border-line bg-surface-2" /> Rest day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-[2px] bg-surface-3" /> Planned, no study recorded
        </span>
      </div>
    </section>
  );
}

function StudyTimeBars({ series }: { series: DailySeriesPoint[] }) {
  const reduceMotion = useReducedMotion();
  const [inspected, inspect] = useState<number>();
  const timeData = useMemo(
    () =>
      series.map((point) => ({
        date: formatShortDate(point.date),
        minutes: point.actualMinutes,
        planned: point.plannedMinutes,
      })),
    [series],
  );
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });
  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node) return;
    const measure = () => {
      const start = node.scrollLeft <= 1;
      const end = node.scrollLeft + node.clientWidth >= node.scrollWidth - 1;
      setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
    };
    // Fade partial date labels at the viewport edges, keeping the scale pinned.
    const labels = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          (entry.target as SVGElement).style.opacity = entry.intersectionRatio < 0.96 ? '0' : '1';
      },
      { root: node, threshold: 0.96 },
    );
    const observeTicks = () =>
      node
        .querySelectorAll('.recharts-xAxis .recharts-cartesian-axis-tick')
        .forEach((el) => labels.observe(el));
    observeTicks();
    const mutations = new MutationObserver(observeTicks);
    mutations.observe(node, { childList: true, subtree: true });
    node.scrollLeft = node.scrollWidth;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    node.addEventListener('scroll', measure, { passive: true });
    return () => {
      observer.disconnect();
      labels.disconnect();
      mutations.disconnect();
      node.removeEventListener('scroll', measure);
    };
  }, [timeData.length]);
  function pan(direction: number) {
    const node = scroller.current;
    if (node)
      node.scrollBy({
        left: direction * node.clientWidth * 0.82,
        behavior: reduceMotion ? 'instant' : 'smooth',
      });
  }
  const scaleMax = Math.max(60, ...timeData.map((d) => Math.max(d.minutes, d.planned)));
  const ceiling = Math.ceil(scaleMax / 60) * 60;
  const activeTime = timeData[inspected ?? timeData.length - 1];
  function inspectTime(state: { activeTooltipIndex?: number }) {
    const day = state.activeTooltipIndex;
    if (day !== undefined && timeData[day]) inspect(day);
  }
  return (
    <section className="surface-card min-w-0 p-4 sm:p-5 lg:col-span-12" aria-label="Study time chart">
      <div className="flex justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Study time</h2>
          <p className="mt-0.5 text-[11.5px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <i className="size-2 rounded-sm bg-info" /> Recorded
            </span>
            <span className="ml-4 inline-flex items-center gap-1.5">
              <i className="size-2 rounded-sm bg-faint/50" /> Planned
            </span>
          </p>
        </div>
        {activeTime && (
          <div className="study-time-summary">
            <strong>{activeTime.date}</strong>
            <span>
              <b className="text-info">{formatDuration(activeTime.minutes)}</b> /{' '}
              {formatDuration(activeTime.planned)}
            </span>
          </div>
        )}
      </div>
      <div className="study-bars">
        <div className="study-y-axis" aria-hidden>
          {[1, 0.75, 0.5, 0.25, 0].map((f) => (
            <span key={f}>{formatDuration(f * ceiling)}</span>
          ))}
        </div>
        <div className="study-pan" ref={scroller} role="region" tabIndex={0} aria-label="Daily study time">
          <div style={{ minWidth: timeData.length * 36 + 10, height: '100%' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                accessibilityLayer
                data={timeData}
                onMouseMove={inspectTime}
                onClick={inspectTime}
                barGap={3}
                barCategoryGap="10%"
                margin={{ top: 9, right: 5, left: 5, bottom: 0 }}
              >
                <CartesianGrid stroke={GRID_STROKE} strokeDasharray="3 3" vertical={false} />
                <defs>
                  <linearGradient id="daily-ink" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#65e4ed" />
                    <stop offset="1" stopColor="#5869f6" />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  tick={AXIS_TICK}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={18}
                  interval="preserveStartEnd"
                />
                <YAxis
                  hide
                  ticks={[0, ceiling / 4, ceiling / 2, ceiling * 0.75, ceiling]}
                  domain={[0, ceiling]}
                />
                <Tooltip isAnimationActive={false} content={() => null} cursor={TOOLTIP_CURSOR} />
                <Bar
                  dataKey="minutes"
                  activeBar={{ fill: 'rgb(var(--accent))' }}
                  fill="url(#daily-ink)"
                  radius={[5, 5, 1, 1]}
                  maxBarSize={30}
                  isAnimationActive={!reduceMotion}
                  animationDuration={300}
                />
                <Bar
                  dataKey="planned"
                  activeBar={{ fill: 'rgb(var(--muted)/.75)' }}
                  fill="rgb(var(--faint) / 0.4)"
                  radius={[5, 5, 1, 1]}
                  maxBarSize={30}
                  isAnimationActive={!reduceMotion}
                  animationDuration={300}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      {(!edges.start || !edges.end) && (
        <div className="study-pan-controls">
          <button
            type="button"
            aria-label="Earlier study days"
            disabled={edges.start}
            onClick={() => pan(-1)}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {timeData[0]?.date} – {timeData.at(-1)?.date}
          </span>
          <button type="button" aria-label="Later study days" disabled={edges.end} onClick={() => pan(1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </section>
  );
}
