import { Link } from 'react-router-dom';
import { Zap, Play, CheckCircle2, Clock3, ListTodo, ArrowRight, Timer } from 'lucide-react';
import type { DayStats, CurrentNext } from '@/lib/calculations';
import { formatDuration, formatTime12h } from '@/lib/date-utils';
import type { Task } from '@/types/database.types';
import { useTimer } from '@/features/timer/useTimer';
import CometDial from '@/components/ui/CometDial';
import StarBorder from '@/components/ui/StarBorder';
import { usePreferences } from '@/features/records/usePreferences';
import { useAuth } from '@/features/auth/useAuth';

export function DashboardOverview({
  stats,
  currentNext: cn,
  dateKey,
  todayKey,
  tasks,
  streak,
  onOpenTimer,
}: {
  stats: DayStats;
  currentNext: CurrentNext;
  nowMinutes: number;
  dateKey: string;
  todayKey: string;
  tasks: Task[];
  streak?: number;
  onOpenTimer: (task?: Task) => void;
}) {
  const { user } = useAuth();
  const { prefs } = usePreferences(user!.id);
  const timer = useTimer();
  const today = todayKey === dateKey;
  const current = today ? cn.current : null;
  const upcoming = today ? cn.next : dateKey > todayKey ? tasks[0] : null;
  const active = timer.isIdle ? null : tasks.find((t) => t.id === timer.state?.task_id);
  const task = active ?? current ?? upcoming;
  const pending = tasks.some(
    (t) =>
      !t.is_break &&
      ['partial', 'pending', 'not_done', 'slept', 'distracted', 'in_progress'].includes(t.status),
  );
  const finished = stats.hasAcademic && stats.completedCount === stats.academicCount;
  const label = active
    ? 'In focus'
    : finished
      ? 'Plan complete'
      : current
        ? 'Scheduled now'
        : upcoming
          ? 'Up next'
          : 'Daily summary';
  const title = finished
    ? 'All sessions complete'
    : (task?.activity_name ??
      (stats.isRestDay
        ? 'Rest day'
        : today
          ? stats.hasAcademic
            ? 'Today’s schedule has ended'
            : 'No sessions scheduled'
          : 'Study overview'));
  const canStart =
    today &&
    task &&
    !task.is_break &&
    !finished &&
    task.status !== 'completed' &&
    task.status !== 'rescheduled';
  const showMock = today && task?.activity_name.toLowerCase().includes('mock');
  const goal = today && stats.actualMinutes >= prefs.goal;
  const next =
    current && upcoming
      ? 'Next · ' + upcoming.activity_name + ' in ' + formatDuration(cn.minutesUntilNext ?? 0)
      : !current && upcoming && today
        ? 'Starts in ' + formatDuration(cn.minutesUntilNext ?? 0)
        : null;
  return (
    <section
      className={'alpine' + (goal || [7, 14, 30, 60, 100].includes(streak ?? 0) ? ' celebrate' : '')}
      aria-label="Daily progress"
    >
      <div className="summit" aria-hidden="true" />
      <div className="alpine-main">
        <div className="dial">
          <CometDial
            value={stats.completionPct}
            label="Daily completion preview"
            size={164}
            accent="#82dfff"
            thickness={6}
          />
        </div>
        <div className="alpine-copy">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-medium text-blue-100">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#98caff]">
              <i className="size-1.5 rounded-full bg-current" />
              {current?.is_break ? 'On break' : label}
            </span>
            {task && !finished && (
              <span>
                · &nbsp;{formatTime12h(task.scheduled_start)} – {formatTime12h(task.scheduled_end)}
              </span>
            )}
          </div>
          <h2 title={title}>{title.split(' · ')[0]}</h2>
          <p className="mt-1 text-[13px] text-blue-100">
            {goal
              ? 'Daily study goal reached'
              : (next ??
                (finished
                  ? 'Review a weak topic or take a break.'
                  : current
                    ? 'Final session of the day'
                    : stats.isRestDay
                      ? 'Take a break or try a short drill.'
                      : 'Review your sessions below.'))}
          </p>
          <div className="summit-actions">
            {!timer.isIdle ? (
              <StarBorder
                radius={11}
                hover="lap"
                color="#fff"
                trailColor="#83f6ff"
                onClick={() => onOpenTimer(active ?? undefined)}
              >
                <Timer size={16} />
                Continue studying
              </StarBorder>
            ) : canStart ? (
              <StarBorder
                radius={11}
                hover="lap"
                color="#fff"
                trailColor="#83f6ff"
                disabled={timer.isBusy}
                onClick={() =>
                  void timer.start('countdown', task.id, { countdownMinutes: task.planned_minutes })
                }
              >
                <Play size={14} fill="currentColor" />
                Start session
              </StarBorder>
            ) : pending ? (
              <Link to="/study-plan?tab=pending">
                Review pending <ArrowRight size={15} />
              </Link>
            ) : null}
            <StarBorder
              as={Link}
              hover="lap"
              radius={10}
              color="#b2eeff"
              to={showMock ? '/mocks' : '/subjects/maths-calculation?tool=Speed+drill'}
            >
              <Zap size={15} />
              {showMock ? 'Open mocks' : 'Speed drill'}
            </StarBorder>
          </div>
        </div>
      </div>
      <div className="alpine-stats">
        <span>
          <Clock3 />
          {formatDuration(stats.actualMinutes)}
          <small> / {formatDuration(stats.plannedMinutes)} planned</small>
        </span>
        <span>
          <CheckCircle2 />
          {stats.completedCount}
          <small> completed</small>
        </span>
        <span>
          <ListTodo />
          {
            tasks.filter(
              (t) => !t.is_break && ['not_started', 'partial', 'in_progress', 'pending'].includes(t.status),
            ).length
          }
          <small> remaining</small>
        </span>
      </div>
    </section>
  );
}
