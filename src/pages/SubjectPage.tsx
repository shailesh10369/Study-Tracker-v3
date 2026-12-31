import { useLiveTaskId } from '@/features/tasks/useLiveTaskId';
import ShinyText from '@/components/ui/ShinyText';
import { lazy } from 'react';
const SubjectNotebook = lazy(() =>
  import('@/features/notebooks/SubjectNotebook').then((m) => ({
    default: m.SubjectNotebook,
  })),
);
import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  ChevronDown,
  ListChecks,
  RefreshCw,
  Timer as TimerIcon,
  TriangleAlert,
} from 'lucide-react';
import { CalculationSheet } from '@/components/subjects/CalculationSheet';
import { WeeklyTopicEditor } from '@/components/study-plan/WeeklyTopicEditor';
import { usePreferences } from '@/features/records/usePreferences';
import { weekdays } from '@/features/study-plan/weeklyTopics';
import { TaskRow } from '@/components/tasks/TaskRow';
import { buttonVariants } from '@/components/ui/buttonVariants';
import { Button } from '@/components/ui/button';
import { PillTabs } from '@/components/ui/pill-tabs';
import { ProgressBar } from '@/components/ui/progress';
import { EmptyState, Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { SUBJECT_SECTIONS, getSubjectSection } from '@/features/subjects/subjectSections';
import { TOPIC_STATUS_META } from '@/features/tasks/statusMeta';
import { useDay, useSubjectData } from '@/hooks/useStudyData';
import { queryKeys, updateTopic } from '@/lib/database';
import { formatDayAndDate, getDayOfWeek, getTodayKey } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import { cn } from '@/lib/utils';
import { TOPIC_STATUSES, type Topic, type TopicStatus } from '@/types/database.types';

export default function SubjectPage() {
  const { slug } = useParams<{ slug: string }>();
  const [params] = useSearchParams();
  const tool = params.get('tool') || 'Tables';
  const config = getSubjectSection(slug);
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion() ?? false;
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const userId = user?.id ?? '';

  const { prefs } = usePreferences(userId);
  const todayKey = getTodayKey();
  const todayLabel = formatDayAndDate(todayKey);
  const todayIndex = (getDayOfWeek(todayKey) + 6) % 7;

  const { data: subjectData, isLoading: subjectsLoading } = useSubjectData();
  const {
    data: day,
    isLoading: dayLoading,
    isError: dayError,
    error: dayErrorValue,
    refetch: refetchDay,
    isFetching: dayFetching,
  } = useDay(todayKey);

  const [busyTopicId, setBusyTopicId] = useState<string | null>(null);

  const subjects = useMemo(() => subjectData?.subjects ?? [], [subjectData?.subjects]);
  const topics = useMemo(() => subjectData?.topics ?? [], [subjectData?.topics]);
  const tasks = useMemo(() => day?.tasks ?? [], [day?.tasks]);

  const groups = useMemo(() => {
    if (!config) return [];
    return config.dbSlugs
      .map((dbSlug) => {
        const subject = subjects.find((item) => item.slug === dbSlug);
        if (!subject) return null;
        return {
          slug: dbSlug,
          subject,
          topics: topics
            .filter((topic) => topic.subject_id === subject.id)
            .sort((a, b) => a.sort_order - b.sort_order),
        };
      })
      .filter((group): group is NonNullable<typeof group> => group !== null);
  }, [config, subjects, topics]);

  const subjectIds = useMemo(() => new Set(groups.map((group) => group.subject.id)), [groups]);
  const subjectTasks = useMemo(
    () => tasks.filter((task) => task.subject_id && subjectIds.has(task.subject_id)),
    [tasks, subjectIds],
  );
  const liveId = useLiveTaskId(subjectTasks);
  const academicTasks = useMemo(() => subjectTasks.filter((task) => !task.is_break), [subjectTasks]);

  const allTopics = groups.flatMap((group) => group.topics);
  const completedTopics = allTopics.filter((topic) => topic.status === 'completed').length;
  const progressPct = allTopics.length > 0 ? (completedTopics / allTopics.length) * 100 : 0;
  const actualMinutes = academicTasks.reduce((sum, task) => sum + task.actual_minutes, 0);

  if (!config) {
    return (
      <div className="surface-card p-6">
        <EmptyState
          icon={TriangleAlert}
          title="Subject section not found"
          description="This subject section does not exist. Pick a section from the sidebar or go back to the Dashboard."
          action={
            <Link to="/" className={buttonVariants({ variant: 'secondary', size: 'sm' })}>
              Back to Dashboard
            </Link>
          }
        />
      </div>
    );
  }

  const Icon = config.icon;

  const changeTopicStatus = async (topic: Topic, status: TopicStatus) => {
    if (status === topic.status) return;
    setBusyTopicId(topic.id);
    try {
      await updateTopic(userId, topic.id, { status });
      await queryClient.invalidateQueries({
        queryKey: queryKeys.subjects(userId),
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not update the topic',
        description: toAppError(error).userMessage,
      });
    } finally {
      setBusyTopicId(null);
    }
  };

  const loading = (subjectsLoading && !subjectData) || (dayLoading && !day);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Section header ------------------------------------------------ */}
      {config.hasCalculationSheet ? (
        <CalculationSheet id={userId} key={tool} initial={tool} />
      ) : (
        <motion.header
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="relative overflow-hidden rounded-2xl border border-line bg-surface p-4 shadow-card sm:p-5"
        >
          <div
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full blur-3xl"
            style={{ backgroundColor: `${config.color}26` }}
            aria-hidden="true"
          />
          <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border sm:h-12 sm:w-12"
                style={{
                  borderColor: `${config.color}45`,
                  backgroundColor: `${config.color}1F`,
                  color: config.color,
                }}
              >
                <Icon className="h-5 w-5 sm:h-[22px] sm:w-[22px]" />
              </span>
              <div className="min-w-0">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-faint">
                  {config.eyebrow}
                </p>
                <h1 className="mt-0.5 text-[21px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[25px]">
                  <ShinyText text={config.pageTitle} />
                </h1>
                <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">{config.description}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <span className="chip">{todayLabel}</span>
                  <span className="chip">
                    {academicTasks.length} {academicTasks.length === 1 ? 'session' : 'sessions'} today
                  </span>
                  {actualMinutes > 0 ? (
                    <span className="chip border-success/25 bg-success/10 text-success">
                      {Math.round(actualMinutes)} min saved today
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="w-full shrink-0 rounded-xl border border-line/75 bg-surface-2/45 px-3.5 py-3 lg:w-60">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-faint">Topic progress</span>
                <span className="font-mono font-semibold tabular-nums text-ink">
                  {completedTopics}/{allTopics.length}
                </span>
              </div>
              <ProgressBar value={progressPct} className="mt-2" height="h-1.5" />
              <p className="mt-1.5 text-[10.5px] text-faint">
                {allTopics.length === 0
                  ? 'Topics load with your study space.'
                  : completedTopics === allTopics.length
                    ? 'All topics are marked completed. Keep revising.'
                    : `${Math.round(progressPct)}% of topics completed`}
              </p>
            </div>
          </div>
        </motion.header>
      )}
      {!config.hasCalculationSheet && <SubjectNotebook key={config.slug} slug={config.slug} id={userId} />}

      {loading ? (
        <div className="grid items-start gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-8">
            <Skeleton className="h-60 rounded-2xl" />
            <Skeleton className="h-80 rounded-2xl" />
          </div>
          <div className="space-y-4 xl:col-span-4">
            <Skeleton className="h-72 rounded-2xl" />
            <Skeleton className="h-52 rounded-2xl" />
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-4 xl:grid-cols-12">
          {/* Main column ------------------------------------------------ */}
          <div className="min-w-0 space-y-4 xl:col-span-8">
            <details
              open={!config.hasCalculationSheet}
              className="surface-card overflow-hidden"
              aria-label={`Today’s ${config.navLabel} sessions`}
            >
              <summary className="flex items-center justify-between gap-3 border-b border-line/70 px-4 py-3.5 sm:px-5">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-faint">
                    Today’s sessions
                  </p>
                  <h2 className="mt-0.5 text-[15px] font-semibold tracking-[-0.01em] text-ink">
                    {academicTasks.length > 0
                      ? `${academicTasks.length} ${config.shortLabel} ${academicTasks.length === 1 ? 'session' : 'sessions'} planned`
                      : `No ${config.shortLabel} sessions today`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => void refetchDay()}
                  title="Refresh today’s sessions"
                  aria-label="Refresh today’s sessions"
                  className="focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-ink"
                >
                  <RefreshCw className={cn('h-3.5 w-3.5', dayFetching && 'animate-spin')} />
                </button>
              </summary>
              <div className="p-3 sm:p-4">
                {dayError && !day ? (
                  <EmptyState
                    compact
                    icon={TriangleAlert}
                    title="Today’s sessions could not be loaded"
                    description={toAppError(dayErrorValue).userMessage}
                    action={
                      <Button size="sm" variant="secondary" onClick={() => void refetchDay()}>
                        <RefreshCw className="h-3.5 w-3.5" /> Try again
                      </Button>
                    }
                  />
                ) : subjectTasks.length === 0 ? (
                  <EmptyState
                    compact
                    icon={CalendarPlus}
                    title="Nothing scheduled for this section today"
                    description="Weekends follow a different routine. You can add a session to today’s template in Study Plan, or use the topic tracker to revise."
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
                  <>
                    <p className="mb-2.5 px-1 text-[11px] leading-relaxed text-faint">{config.focusLine}</p>
                    <ol className="task-scroll space-y-2">
                      {subjectTasks.map((task, index) => (
                        <TaskRow
                          weeklyTopics={prefs.weeklyTopics}
                          key={task.id}
                          task={task}
                          index={index}
                          isCurrent={task.id === liveId}
                          subjects={subjects}
                          topics={topics}
                          onFocusTimer={(selected) => navigate(`/timer?task=${selected.id}`)}
                        />
                      ))}
                    </ol>
                  </>
                )}
              </div>
            </details>

            <details
              key={config.navLabel}
              className="surface-card topic-tracker overflow-hidden"
              aria-label={`${config.navLabel} topic tracker`}
            >
              <summary className="cursor-pointer flex items-center gap-2.5 border-b border-line/70 px-4 py-3.5 sm:px-5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-accent/20 bg-accent/10 text-accent">
                  <ListChecks className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">Topic tracker</h2>
                  <p className="mt-0.5 text-[11px] text-faint">
                    {completedTopics} of {allTopics.length} complete
                  </p>
                </div>
                <ChevronDown size={18} className="ml-auto shrink-0 text-accent transition-transform" />
              </summary>
              <div className="topic-tracker-body">
                {groups.length === 0 ? (
                  <div className="p-4 sm:p-5">
                    <EmptyState
                      compact
                      icon={ListChecks}
                      title="Your topics are not ready yet"
                      description="Your study space creates the default subject topics on first sign-in. Refresh in a moment or open Study Plan."
                      action={
                        <Link
                          to="/study-plan?tab=subjects"
                          className={buttonVariants({
                            variant: 'secondary',
                            size: 'sm',
                          })}
                        >
                          Open Subjects
                        </Link>
                      }
                    />
                  </div>
                ) : (
                  <div className="space-y-4 p-4 sm:p-5">
                    {groups.map((group) => {
                      const done = group.topics.filter((topic) => topic.status === 'completed').length;
                      return (
                        <div key={group.subject.id}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{
                                  backgroundColor: group.subject.color ?? config.color,
                                }}
                              />
                              <h3 className="text-[13px] font-semibold text-ink">{group.subject.name}</h3>
                            </div>
                            <span className="font-mono text-[10.5px] tabular-nums text-faint">
                              {done}/{group.topics.length} completed
                            </span>
                          </div>

                          <div className="task-scroll mt-2 space-y-1.5">
                            {group.topics.length === 0 ? (
                              <p className="rounded-xl border border-dashed border-line px-3 py-3 text-[11.5px] text-faint">
                                No topics in this subject yet. Add one from Study Plan → Subjects.
                              </p>
                            ) : (
                              group.topics.map((topic) => {
                                const meta = TOPIC_STATUS_META[topic.status];
                                return (
                                  <div
                                    key={topic.id}
                                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl border border-line/65 bg-surface-2/35 px-3 py-2"
                                  >
                                    <div className="min-w-0 flex-1 basis-[150px]">
                                      <p className="text-[12.5px] font-medium leading-snug text-ink">
                                        {topic.name}
                                      </p>
                                      {topic.description ? (
                                        <p className="mt-0.5 break-words text-[10.5px] leading-relaxed text-faint">
                                          {topic.description}
                                        </p>
                                      ) : null}
                                    </div>
                                    <label className="sr-only" htmlFor={`section-topic-${topic.id}`}>
                                      Status for {topic.name}
                                    </label>
                                    <select
                                      id={`section-topic-${topic.id}`}
                                      value={topic.status}
                                      disabled={busyTopicId === topic.id}
                                      onChange={(event) =>
                                        void changeTopicStatus(topic, event.target.value as TopicStatus)
                                      }
                                      className={cn(
                                        'h-7 max-w-[140px] shrink-0 cursor-pointer rounded-full border px-2.5 text-[11px] font-medium outline-none transition-colors focus:ring-2 focus:ring-accent/25 disabled:opacity-60',
                                        meta.className,
                                      )}
                                    >
                                      {TOPIC_STATUSES.map((status) => (
                                        <option key={status} value={status}>
                                          {TOPIC_STATUS_META[status].label}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </details>
          </div>

          {/* Side column ------------------------------------------------ */}
          <aside className="min-w-0 space-y-4 xl:col-span-4">
            <details
              open={!config.hasCalculationSheet}
              className="surface-card overflow-hidden"
              aria-label="Weekly topic rotation"
            >
              <summary className="cursor-pointer px-4 py-3 text-sm font-semibold">
                Weekly topic rotation
              </summary>

              <ul>
                {(prefs.weeklyTopics[config.slug] ?? config.rotation).map((topicName, index) => {
                  const isToday = index === todayIndex;
                  return (
                    <li
                      key={weekdays[index]}
                      className={cn(
                        'flex items-start justify-between gap-3 border-b border-line/50 px-4 py-2.5 text-[12px] last:border-b-0',
                        isToday && 'bg-accent/[0.07]',
                      )}
                    >
                      <span
                        className={cn(
                          'w-[74px] shrink-0 text-[10.5px] font-semibold uppercase tracking-[0.08em]',
                          isToday ? 'text-accent' : 'text-faint',
                        )}
                      >
                        {weekdays[index]}
                      </span>
                      <span
                        className={cn(
                          'min-w-0 flex-1 break-words text-right leading-snug',
                          isToday ? 'font-medium text-ink' : 'text-muted',
                        )}
                      >
                        {topicName || 'No focus'}
                        {isToday ? (
                          <span className="ml-1.5 text-[10px] font-semibold text-accent">Today</span>
                        ) : null}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="border-t border-line/50 p-3">
                <WeeklyTopicEditor section={config.slug} />
              </div>
            </details>

            <section className="surface-card p-4" aria-label="Study notes">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{config.notes.title}</h2>
              <ul className="mt-3 space-y-2.5">
                {config.notes.items.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[12px] leading-relaxed text-muted">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section
              className="relative overflow-hidden rounded-2xl border border-accent/25 bg-accent/[0.06] p-4 shadow-card"
              aria-label="Focus timer"
            >
              <div
                className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-accent/20 blur-2xl"
                aria-hidden="true"
              />
              <div className="relative flex items-start gap-3">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-accent/25 bg-accent/12 text-accent">
                  <TimerIcon className="h-[18px] w-[18px]" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[14px] font-semibold tracking-[-0.01em] text-ink">
                    Start a focus block
                  </h2>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                    Open the flip-clock timer. Pick today’s {config.shortLabel} session and every finished
                    focus block adds real minutes to study time.
                  </p>
                  <Link to="/timer" className={cn(buttonVariants({ variant: 'subtle', size: 'sm' }), 'mt-3')}>
                    Open Focus Timer <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* Switch between sections on small screens ---------------------- */}
      <nav aria-label="Subject sections" className="surface-card p-3 sm:p-4">
        <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">
          All subject sections
        </p>
        <div className="mt-2">
          <PillTabs
            options={SUBJECT_SECTIONS.map((section) => ({
              value: section.slug,
              label: section.navLabel,
            }))}
            value={config.slug}
            onChange={(next) => navigate(`/subjects/${next}`)}
            layoutId="subject-section-switch"
            size="sm"
            ariaLabel="Switch subject section"
          />
        </div>
      </nav>
    </div>
  );
}
