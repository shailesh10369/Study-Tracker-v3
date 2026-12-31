import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import ShinyText from '@/components/ui/ShinyText';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CalendarPlus, RefreshCw, Timer as TimerIcon, TriangleAlert } from 'lucide-react';
import { FocusConsole, SessionHistory } from '@/components/timer/FocusConsole';
import { TaskRow } from '@/components/tasks/TaskRow';
import { buttonVariants } from '@/components/ui/buttonVariants';
import { Button } from '@/components/ui/button';
import { EmptyState, PageSkeleton, Skeleton } from '@/components/ui/skeleton';
import { useDay, useSubjectData } from '@/hooks/useStudyData';
import { getCurrentAndNext } from '@/lib/calculations';
import { formatDuration, getKolkataMinutes, getTodayKey } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';

export default function TimerPage() {
  const { user } = useAuth();
  const { prefs } = usePreferences(user?.id ?? '');
  const todayKey = getTodayKey();
  const [params, setParams] = useSearchParams();
  const preferredTaskId = params.get('task');
  const location = useLocation();
  const [now, setNow] = useState<Date>(() => new Date());
  const { data: subjectData } = useSubjectData();
  const { data: day, isLoading, isError, error, refetch, isFetching } = useDay(todayKey);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const nowMinutes = getKolkataMinutes(now);
  const tasks = useMemo(() => day?.tasks ?? [], [day?.tasks]);
  const subjects = subjectData?.subjects ?? [];
  const topics = subjectData?.topics ?? [];
  const currentNext = useMemo(() => getCurrentAndNext(tasks, nowMinutes), [tasks, nowMinutes]);

  const academic = useMemo(() => tasks.filter((t) => !t.is_break), [tasks]);
  const totals = useMemo(
    () => ({
      actual: academic.reduce((sum, t) => sum + t.actual_minutes, 0),
      planned: academic.reduce((sum, t) => sum + t.planned_minutes, 0),
      done: academic.filter((t) => t.status === 'completed').length,
    }),
    [academic],
  );

  if (!day && isLoading) return <PageSkeleton />;

  if (!day && isError) {
    return (
      <div className="surface-card p-6">
        <EmptyState
          icon={TriangleAlert}
          title="Today’s plan could not be loaded"
          description={toAppError(error).userMessage}
          action={
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">
          <TimerIcon className="h-3.5 w-3.5 text-accent" /> Deep work
        </p>
        <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-ink sm:text-[26px]">
          <ShinyText text="Focus Timer" />
        </h1>
      </div>

      <FocusConsole
        subjects={subjects}
        topics={topics}
        key={todayKey}
        tasks={tasks}
        clockRequest={preferredTaskId && !location.state?.manual ? location.key : undefined}
        onTaskChange={(id) =>
          setParams(id ? { task: id } : {}, {
            replace: true,
            state: { manual: true },
          })
        }
        preferredTaskId={preferredTaskId}
      />

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-12">
        <section
          className="surface-card min-w-0 p-4 sm:p-5 xl:col-span-8"
          aria-label="Today’s sessions for the timer"
        >
          <div className="mb-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Today’s sessions</h2>
              <p className="mt-0.5 text-[11px] text-faint">
                Tap the timer icon on a session to select it in the clock above. Update status as you finish.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refetch()}
              title="Refresh today"
              aria-label="Refresh today’s sessions"
              className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', isFetching && 'animate-spin')} />
            </button>
          </div>

          {isLoading && tasks.length === 0 ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-[68px] rounded-xl" />
              ))}
            </div>
          ) : tasks.length === 0 ? (
            <EmptyState
              compact
              icon={CalendarPlus}
              title="No sessions planned for today"
              description="Start a standalone timer above, or add a study activity to track your time."
              action={
                <Link
                  to="/study-plan"
                  className={buttonVariants({
                    variant: 'secondary',
                    size: 'sm',
                  })}
                >
                  <CalendarPlus className="h-3.5 w-3.5" /> Open Study Plan
                </Link>
              }
            />
          ) : (
            <ol className="task-scroll space-y-2">
              {tasks.map((task, index) => (
                <TaskRow
                  weeklyTopics={prefs.weeklyTopics}
                  key={task.id}
                  task={task}
                  index={index}
                  isCurrent={currentNext.current?.id === task.id}
                  subjects={subjects}
                  topics={topics}
                  onFocusTimer={(selected) => {
                    setParams({ task: selected.id }, { replace: true });
                    window.scrollTo({ top: 0 });
                  }}
                />
              ))}
            </ol>
          )}
        </section>

        <aside className="min-w-0 space-y-4 xl:col-span-4">
          <section className="surface-card p-4 sm:p-5" aria-label="Today at a glance">
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Today at a glance</h2>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                {
                  label: 'Saved',
                  value: formatDuration(totals.actual),
                  className: 'text-success',
                },
                {
                  label: 'Planned',
                  value: formatDuration(totals.planned),
                  className: 'text-ink',
                },
                {
                  label: 'Done',
                  value: `${totals.done}/${academic.length}`,
                  className: 'text-accent',
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-line/75 bg-surface-2/45 px-2.5 py-2.5 text-center"
                >
                  <p className={cn('font-mono text-[16px] font-semibold tabular-nums', item.className)}>
                    {item.value}
                  </p>
                  <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-faint">{item.label}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-faint">
              Timer minutes and manual totals for the same activity count once. Edit the total in the activity
              details.
            </p>
          </section>

          <SessionHistory tasks={tasks} />
        </aside>
      </div>
    </div>
  );
}
