import { useLightEffects } from '@/hooks/useSceneMotion';
import { StudyNext } from '@/components/dashboard/StudyNext';
import { formatDuration } from '@/lib/date-utils';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpenText,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Coffee,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react';
import { DayHeader } from '@/components/dashboard/DayHeader';
import { DashboardOverview } from '@/components/dashboard/DashboardOverview';
import { FocusTimerPanel } from '@/components/dashboard/FocusTimerPanel';
import { TaskTimeline } from '@/components/tasks/TaskTimeline';
import MagicBento from '@/components/ui/MagicBento';
import { useTheme } from '@/features/theme/useTheme';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import './dashboard-interactions.css';
import { buttonVariants } from '@/components/ui/buttonVariants';
import { Button } from '@/components/ui/button';
import { EmptyState, PageSkeleton, Skeleton } from '@/components/ui/skeleton';
import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';
import { useDay, useStudyStreak, useSubjectData } from '@/hooks/useStudyData';
import { calculateDayStats, getCurrentAndNext, type DayRelation } from '@/lib/calculations';
import { getKolkataMinutes, getTodayKey } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import type { Task } from '@/types/database.types';

export default function Dashboard() {
  const lite = useLightEffects();
  const { resolved, palette } = useTheme();
  const { user } = useAuth();
  const { prefs } = usePreferences(user?.id ?? '');
  const [dateKey, setDateKey] = useState<string>(() => getTodayKey());
  const [pinned, setPinned] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());
  const [clockRequest, setClockRequest] = useState<string>();
  const [preferredTimerTaskId, setPreferredTimerTaskId] = useState<string | null>(null);

  const { data: subjectData } = useSubjectData();
  const { data: day, isLoading, isError, error, refetch, isFetching } = useDay(dateKey);
  const { data: streak } = useStudyStreak();

  // Refresh the "now" marker twice a minute. No database calls are made here.
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setPreferredTimerTaskId(null);
  }, [dateKey]);

  const todayKey = getTodayKey(now);
  useEffect(() => {
    if (!pinned) setDateKey(todayKey);
  }, [pinned, todayKey]);
  const nowMinutes = getKolkataMinutes(now);
  const isToday = dateKey === todayKey;
  const isFuture = dateKey > todayKey;
  const relation: DayRelation = isFuture ? 'future' : isToday ? 'today' : 'past';

  const tasks = useMemo(() => day?.tasks ?? [], [day?.tasks]);
  const subjects = subjectData?.subjects ?? [];
  const topics = subjectData?.topics ?? [];
  const extra = subjects
    .filter((s) => s.slug.startsWith('custom-') && tasks.some((t) => t.subject_id === s.id))
    .map((s) => ({
      slug: s.slug,
      dbSlugs: [s.slug],
      navLabel: s.name,
      icon: BookOpenText,
      color: s.color ?? '#14b8a6',
    }));
  const sections = extra.length
    ? [
        ...extra,
        ...SUBJECT_SECTIONS.filter((section) =>
          subjects.some((s) => section.dbSlugs.includes(s.slug) && tasks.some((t) => t.subject_id === s.id)),
        ),
      ]
    : SUBJECT_SECTIONS;

  const stats = useMemo(
    () =>
      calculateDayStats(tasks, {
        nowMinutes,
        relation,
        isRestDay: day?.plan?.is_rest_day ?? false,
      }),
    [tasks, nowMinutes, relation, day?.plan?.is_rest_day],
  );
  const currentNext = useMemo(() => getCurrentAndNext(tasks, nowMinutes), [tasks, nowMinutes]);
  const isRestDay = Boolean(day?.plan?.is_rest_day && stats.academicCount === 0);

  const handleOpenTimer = (task?: Task) => {
    if (task && !task.is_break) {
      setPreferredTimerTaskId(task.id);
      setClockRequest(crypto.randomUUID());
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.setTimeout(() => {
      document.getElementById('focus-timer')?.scrollIntoView({
        behavior: reduce ? 'auto' : 'smooth',
        block: 'center',
      });
    }, 40);
  };

  if (!day && isLoading) return <PageSkeleton />;

  if (!day && isError) {
    return (
      <div className="surface-card p-6">
        <EmptyState
          icon={TriangleAlert}
          title="This day could not be loaded"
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
    <div className="week-handoff space-y-4 sm:space-y-5">
      <DayHeader
        dateKey={dateKey}
        isRestDay={isRestDay}
        onChangeDate={(v) => {
          setPinned(v !== todayKey);
          setDateKey(v);
        }}
        onToday={() => {
          setPinned(false);
          setDateKey(getTodayKey());
        }}
      />

      <DashboardOverview
        stats={stats}
        currentNext={currentNext}
        nowMinutes={nowMinutes}
        dateKey={dateKey}
        todayKey={todayKey}
        tasks={tasks}
        streak={streak?.current}
        onOpenTimer={handleOpenTimer}
      />

      <section aria-label="Subject sections" className="subject-bento">
        <MagicBento
          theme={resolved}
          columns={Math.max(1, Math.min(sections.length, 5))}
          rowHeight={prefs.compact ? 122 : 142}
          gap={12}
          radius={16}
          textAutoHide={false}
          enableStars={palette === 'live'}
          clickEffect={false}
          particleCount={7}
          glowColor={palette === 'bento' ? undefined : resolved === 'dark' ? '#73c9ff' : '#485ee5'}
          disableAnimations={lite || prefs.motion !== 'Full'}
          items={sections.map((section) => {
            const ids = subjects.filter((s) => section.dbSlugs.includes(s.slug)).map((s) => s.id);
            const sectionTasks = tasks.filter((t) => t.subject_id && ids.includes(t.subject_id) && !t.is_break);
            const sectionTopics = topics.filter((t) => ids.includes(t.subject_id));
            const done = sectionTopics.filter((t) => t.status === 'completed').length;
            const Icon = section.icon;
            const planned = sectionTasks.reduce((s, t) => s + t.planned_minutes, 0);
            const count = sectionTasks.filter((t) => t.status === 'completed').length;
            return {
              id: section.slug,
              content: (
                <Link
                  key={section.slug}
                  to={
                    section.slug.startsWith('custom-')
                      ? '/study-plan?tab=subjects&subject=' + section.slug
                      : `/subjects/${section.slug}`
                  }
                  title={
                    section.navLabel +
                    ' · ' +
                    done +
                    '/' +
                    sectionTopics.length +
                    ' topics · ' +
                    count +
                    '/' +
                    sectionTasks.length +
                    ' sessions'
                  }
                  className="subject-link"
                >
                  <span
                    style={{
                      color: section.color,
                      background: section.color + '1c',
                    }}
                  >
                    <Icon size={20} />
                  </span>
                  <ChevronRight size={15} />
                  <strong className="truncate">
                    {section.slug === 'maths-calculation' ? 'Maths + Calc' : section.navLabel}
                  </strong>
                  <small
                    className={cn(planned && count === sectionTasks.length ? 'text-success' : 'text-muted')}
                  >
                    {planned
                      ? formatDuration(planned) + (count === sectionTasks.length ? ' ✓' : '')
                      : 'No session'}{' '}
                    · {done}/{sectionTopics.length} topics
                  </small>
                  <span aria-hidden="true" className="subject-meter">
                    <i
                      style={{
                        background: section.color,
                        width: (sectionTopics.length ? (done * 100) / sectionTopics.length : 0) + '%',
                      }}
                    />
                  </span>
                </Link>
              ),
            };
          })}
        />
      </section>

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <section className="timeline min-w-0 lg:col-span-7 xl:col-span-8" aria-label="Study timeline">
          <div className="rounded-2xl border border-line bg-surface/60 p-3 shadow-card sm:p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2 px-1">
              <div className="mr-auto min-w-0">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                  {isToday ? "Today's timeline" : isFuture ? 'Planned timeline' : 'Timeline'}
                </h2>
                <p className="mt-0.5 text-[11px] text-faint">
                  {tasks.length > 0
                    ? `${stats.academicCount} academic ${stats.academicCount === 1 ? 'session' : 'sessions'} · Tick to complete · Tap a task for options${isToday || isFuture ? ' · Drag to reschedule' : ''}`
                    : 'No activities scheduled'}
                </p>
              </div>
              <Link
                to={'/study-plan?tab=timetable&date=' + dateKey}
                className={buttonVariants({ variant: 'secondary', size: 'sm' })}
              >
                <CalendarDays size={15} /> Edit timetable
              </Link>
              <button
                type="button"
                onClick={() => void refetch()}
                title="Refresh this day"
                aria-label="Refresh this day"
                className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {isLoading && tasks.length === 0 ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <Skeleton key={i} className="h-[68px] rounded-xl" />
                ))}
              </div>
            ) : tasks.length === 0 ? (
              <EmptyState
                icon={isRestDay ? Coffee : CalendarPlus}
                title={isRestDay ? 'Rest day — nothing required' : 'No sessions planned for this day'}
                description={
                  isRestDay
                    ? 'This day is marked as a rest day. It does not count as missed study time.'
                    : 'Add activities to this weekday template in Study Plan, or pick another day above.'
                }
                action={
                  isRestDay ? undefined : (
                    <Link
                      to="/study-plan"
                      className={buttonVariants({
                        variant: 'secondary',
                        size: 'sm',
                      })}
                    >
                      <CalendarPlus className="h-3.5 w-3.5" /> Open Study Plan
                    </Link>
                  )
                }
              />
            ) : (
              <TaskTimeline
                key={dateKey}
                date={dateKey}
                past={relation === 'past'}
                tasks={tasks}
                subjects={subjects}
                topics={topics}
                currentId={isToday ? currentNext.current?.id : undefined}
                onFocusTimer={handleOpenTimer}
              />
            )}
          </div>
        </section>

        <div className="min-w-0 lg:col-span-5 xl:col-span-4">
          <div className="xl:sticky xl:top-20">
            <FocusTimerPanel
              tasks={tasks}
              clockRequest={clockRequest}
              onTaskChange={(id) => {
                setClockRequest(undefined);
                setPreferredTimerTaskId(id);
              }}
              preferredTaskId={preferredTimerTaskId}
            />
            {isToday && (
              <StudyNext current={currentNext.current} next={currentNext.next} actual={stats.actualMinutes} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
