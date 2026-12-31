import { useGlide } from '@/components/ui/useGlide';
import { lazy, Suspense } from 'react';
import { useLightEffects, useSceneMotion } from '@/hooks/useSceneMotion';
import { useTheme } from '@/features/theme/useTheme';
import { useId, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CircleDashed,
  Clock,
  History,
  Maximize2,
  PanelsTopLeft,
  Pause,
  Play,
  Sparkles,
  Square,
} from 'lucide-react';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import { useTimer } from '@/features/timer/useTimer';
import { useSettings } from '@/hooks/useStudyData';
import { useTimerSetup } from '@/features/timer/useTimerSetup';
import { ResetTimerButton } from './ResetTimerButton';
import { fetchStudySessions } from '@/lib/database';
import {
  addDaysKey,
  formatClock,
  formatDuration,
  formatTime12h,
  formatTimestampKolkata,
  getTodayKey,
} from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { FlipClock } from './FlipClock';
import type { Subject, Task, TimerMode, Topic } from '@/types/database.types';
import './focus.css';

type Style = 'Ring' | 'Minimal' | 'Flip';
const modes: { value: TimerMode; label: string }[] = [
  { value: 'pomodoro', label: 'Pomodoro' },
  { value: 'countdown', label: 'Countdown' },
  { value: 'stopwatch', label: 'Stopwatch' },
];
const styles = [
  { value: 'Ring', Icon: CircleDashed },
  { value: 'Minimal', Icon: Clock },
  { value: 'Flip', Icon: PanelsTopLeft },
] as const;
const presets = [15, 20, 25, 30, 45, 60, 90, 120];

function Dial({
  seconds,
  progress,
  caption,
  style,
  running,
  paused,
  stopwatch,
}: {
  seconds: number;
  progress: number;
  caption: string;
  style: Style;
  running: boolean;
  paused: boolean;
  stopwatch: boolean;
}) {
  const value = formatClock(seconds);
  const gradientId = useId().replace(/:/g, '');
  const state = running ? 'Running' : paused ? 'Paused' : 'Ready';
  const pct = Number((progress * 100).toFixed(1));
  return (
    <div
      key={style}
      className={'focus-display view-' + style}
      data-active={running}
      data-reset={stopwatch && progress === 0}
    >
      <div className="focus-face">
        {style === 'Ring' && (
          <svg viewBox="0 0 320 320" className="orbit" fill="none" aria-hidden>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="1" x2="1" y2="0">
                <stop stopColor="rgb(var(--accent-strong))" />
                <stop offset=".55" stopColor="rgb(var(--accent))" />
                <stop offset="1" stopColor="var(--arc-end)" />
              </linearGradient>
            </defs>
            <path
              className="orbit-ticks"
              d="M72.58 264.18 A136 136 0 1 1 247.42 264.18"
              pathLength="70"
              strokeDasharray=".1 .9"
              strokeWidth="6"
            />
            <path
              d="M63.58 274.91 A150 150 0 1 1 256.42 274.91"
              stroke="rgb(var(--muted)/.16)"
              strokeWidth="9"
              strokeLinecap="round"
            />
            <path
              className="orbit-fill"
              d="M63.58 274.91 A150 150 0 1 1 256.42 274.91"
              stroke={'url(#' + gradientId + ')'}
              pathLength="1"
              strokeDasharray="1"
              strokeDashoffset={progress}
              strokeWidth="9"
              strokeLinecap="round"
            />
            <g className="orbit-tip" style={{ transform: 'rotate(' + (140 - 280 * progress) + 'deg)' }}>
              <circle
                cx="160"
                cy="10"
                r="7"
                fill="rgb(var(--surface))"
                stroke="var(--arc-end)"
                strokeWidth="3"
              />
            </g>
          </svg>
        )}
        <span className="phase-name">{caption}</span>
        {style === 'Flip' ? (
          <FlipClock value={value} running={running} size="xl" ariaLabel={caption + ' ' + value} />
        ) : (
          <strong role="timer" className={value.length > 5 ? 'long-time' : ''}>
            {value.split('').map((v, i) => (
              <b key={i + '-' + v}>{v}</b>
            ))}
          </strong>
        )}
        <span className="phase-state">
          <i />
          {state}
        </span>
        {style !== 'Ring' && (
          <span className="time-rail" aria-hidden>
            <i style={{ width: progress * 100 + '%' }} />
          </span>
        )}
        <span className="clock-percent">{stopwatch ? (seconds % 60) + 's / 60s' : pct + '% complete'}</span>
      </div>
    </div>
  );
}

const Spiral = lazy(() => import('@/components/ui/LineSpiral'));
function AmbientSpiral() {
  const lite = useLightEffects();
  const motion = useSceneMotion();
  const { resolved } = useTheme();
  return motion ? (
    <div aria-hidden="true" className="timer-spiral">
      <Suspense fallback={<Contours />}>
        <Spiral
          colors={['#b6eaff', '#638bfd', '#8664ff']}
          lightMode={resolved === 'light'}
          dpr={lite ? 0.45 : 0.85}
          mouseInteraction
          clickBurst
          speed={0.6}
          intro={false}
        />
      </Suspense>
    </div>
  ) : (
    <Contours />
  );
}
function Contours() {
  return (
    <svg aria-hidden className="clock-contours" viewBox="0 0 800 400" preserveAspectRatio="none">
      {Array.from({ length: 22 }, (_, i) => (
        <path
          key={i}
          d={
            'M-10 ' +
            (140 + i * 9) +
            ' C180 ' +
            (90 + i * 15) +
            ' 185 ' +
            (410 + i * 2) +
            ' 400 ' +
            (350 + i * 4) +
            ' S615 ' +
            (100 + i * 16) +
            ' 815 ' +
            (215 + i * 7)
          }
        />
      ))}
    </svg>
  );
}

interface ConsoleProps {
  tasks: Task[];
  topics: Topic[];
  subjects: Subject[];
  onTaskChange: (id: string | null) => void;
  preferredTaskId: string | null;
  clockRequest?: string;
}

export function FocusConsole({
  tasks,
  topics,
  subjects,
  onTaskChange,
  preferredTaskId,
  clockRequest,
}: ConsoleProps) {
  const { user } = useAuth();
  const timer = useTimer();
  const { data: settings } = useSettings();
  const { prefs } = usePreferences(user?.id ?? '');
  const key = 'bankprep.clock.' + user?.id;
  const [style, setStyle] = useState<Style>(() => {
    try {
      return styles.find((s) => s.value === localStorage.getItem(key))?.value ?? 'Ring';
    } catch {
      return 'Ring';
    }
  });
  const [ambient, setAmbient] = useState(true);
  const [full, setFull] = useState(false);
  const options = useMemo(() => tasks.filter((t) => !t.is_break && t.status !== 'rescheduled'), [tasks]);
  const { activeMode, setMode, duration, setDuration, valid, locked, toggle, id, task } = useTimerSetup(
    timer,
    options,
    preferredTaskId,
    clockRequest,
  );
  const subject = subjects.find((s) => s.id === task?.subject_id);
  const topic = topics.find((t) => t.id === task?.topic_id);
  const onBreak = !timer.isIdle && timer.state?.phase !== 'focus';
  const caption = onBreak
    ? timer.state?.phase === 'long_break'
      ? 'Long break'
      : 'Short break'
    : modes.find((m) => m.value === activeMode)!.label;
  const seconds = timer.isIdle
    ? activeMode === 'stopwatch'
      ? 0
      : activeMode === 'pomodoro'
        ? timer.pomodoro.focus * 60
        : valid
          ? +duration * 60
          : 0
    : timer.displaySeconds;
  const progress = timer.isIdle
    ? 0
    : activeMode === 'stopwatch'
      ? (seconds % 60) / 60
      : Math.min(1, Math.max(0, timer.progress));
  const dial = (
    <button
      type="button"
      className="focus-dial-button"
      disabled={locked}
      aria-label={
        timer.isIdle ? 'Tap clock to start' : timer.isRunning ? 'Tap clock to pause' : 'Tap clock to resume'
      }
      onClick={toggle}
    >
      <Dial
        seconds={seconds}
        progress={progress}
        paused={timer.isPaused}
        stopwatch={activeMode === 'stopwatch'}
        caption={caption}
        style={style}
        running={timer.isRunning}
      />
    </button>
  );
  const glide = useGlide<HTMLDivElement>(activeMode);
  const controls = (
    <div className="focus-actions relative flex flex-wrap items-center justify-center gap-2">
      <Button disabled={locked} className="focus-primary" size="lg" onClick={toggle}>
        {timer.isRunning ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
        {timer.isIdle ? 'Start ' + caption : timer.isRunning ? 'Pause' : 'Resume'}
      </Button>
      {!timer.isIdle && (
        <>
          <Button
            variant="secondary"
            className="focus-finish"
            size="lg"
            disabled={timer.isBusy}
            onClick={() => void timer.finish()}
          >
            <Square size={13} fill="currentColor" />
            Finish
          </Button>
          <ResetTimerButton timer={timer} className="focus-reset" />
        </>
      )}
    </div>
  );

  return (
    <section className="focus-stage surface-card grid min-w-0 grid-cols-1 overflow-hidden lg:grid-cols-[minmax(0,1fr)_minmax(18rem,35%)]">
      <div className={cn('bp-console', ambient && 'bp-ambient')}>
        {ambient && !full && <AmbientSpiral />}
        <div className="relative flex items-center justify-between gap-2">
          <div className="flex rounded-xl border border-line bg-surface/75 p-1">
            {styles.map(({ value, Icon }) => (
              <button
                type="button"
                key={value}
                title={value}
                aria-label={value + ' clock'}
                className={cn(
                  'focus-ring grid size-9 place-content-center rounded-lg text-muted hover:text-ink',
                  style === value && 'bg-accent/15 text-accent',
                )}
                aria-pressed={style === value}
                onClick={() => {
                  setStyle(value);
                  try {
                    localStorage.setItem(key, value);
                  } catch {
                    /* memory only */
                  }
                }}
              >
                <Icon size={17} />
              </button>
            ))}
          </div>
          <div className="flex gap-1">
            <Button
              size="icon"
              variant={ambient ? 'subtle' : 'ghost'}
              title="Ambient background"
              aria-label="Ambient background"
              aria-pressed={ambient}
              onClick={() => setAmbient(!ambient)}
            >
              <Sparkles size={17} />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Full-screen focus"
              aria-label="Full-screen focus"
              onClick={() => setFull(true)}
            >
              <Maximize2 size={17} />
            </Button>
          </div>
        </div>
        <div className="relative my-2 grid grid-cols-1 place-items-center">{!full && dial}</div>
        {controls}
      </div>
      <aside className="focus-config flex min-w-0 flex-col justify-center gap-5 border-t border-line p-4 sm:p-6 lg:border-l lg:border-t-0">
        <div>
          <span className="label">Timer mode</span>
          <div
            ref={glide}
            data-glide-group="focus-modes"
            className="focus-modes grid grid-cols-3 rounded-xl border border-line bg-surface-2/65 p-1"
          >
            {modes.map((m) => (
              <button
                type="button"
                key={m.value}
                disabled={!timer.isIdle && activeMode !== m.value}
                className={cn(
                  'focus-ring min-h-10 rounded-lg text-[clamp(.68rem,2.8vw,.78rem)] font-medium text-muted transition',
                  activeMode === m.value && 'text-ink',
                )}
                aria-pressed={activeMode === m.value}
                onClick={() => {
                  if (m.value !== activeMode) setMode(m.value);
                  else if (!locked) toggle();
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label>
            <span className="label">Study activity (optional)</span>
            <select
              className="field"
              value={id ?? (onBreak && !timer.isStandalone ? 'break' : '')}
              disabled={!timer.isIdle || !options.length}
              onChange={(event) => onTaskChange(event.target.value || null)}
            >
              <option value="">No activity · Timer only</option>
              {id && !task && <option value={id}>Earlier activity</option>}
              {onBreak && !id && !timer.isStandalone && <option value="break">Break</option>}
              {options.map((t) => (
                <option key={t.id} value={t.id}>
                  {formatTime12h(t.scheduled_start)} · {t.activity_name}
                </option>
              ))}
            </select>
          </label>
          {!id && !onBreak && (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              Runs on this device. Choose an activity to record study time.
            </p>
          )}
          {task && (
            <p className="mt-2 text-xs leading-relaxed text-muted">
              {[
                subject?.short_name || subject?.name,
                topic?.name,
                formatDuration(task.planned_minutes) + ' planned',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          )}
        </div>
        {activeMode === 'countdown' && timer.isIdle ? (
          <div>
            <label className="flex items-center justify-between gap-3 text-sm">
              Minutes
              <input
                className="field w-24 text-right font-mono"
                type="number"
                min={1}
                max={1440}
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
                aria-invalid={!valid}
              />
            </label>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {presets.map((n) => (
                <Button
                  key={n}
                  aria-label={n + ' minutes'}
                  variant={n === +duration ? 'subtle' : 'outline'}
                  className="font-mono"
                  onClick={() => setDuration(String(n))}
                >
                  {n}
                </Button>
              ))}
            </div>
            {!valid && (
              <p role="alert" className="mt-2 text-xs text-warning">
                Choose 1 to 1,440 whole minutes.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-2 border-t border-line pt-4 text-sm">
            {activeMode === 'pomodoro' ? (
              <>
                <p className="flex items-center justify-between font-medium">
                  Focus blocks
                  <span
                    className="focus-blocks flex gap-1.5"
                    aria-label={((timer.state?.cycle_count ?? 0) % 4) + ' of 4'}
                  >
                    {[0, 1, 2, 3].map((n) => (
                      <i
                        key={n}
                        data-current={n === (timer.state?.cycle_count ?? 0) % 4 && !onBreak}
                        className={cn(
                          'h-2 w-5 rounded-full bg-surface-3',
                          n < (timer.state?.cycle_count ?? 0) % 4 && 'bg-accent',
                        )}
                      />
                    ))}
                  </span>
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  {timer.pomodoro.focus} min focus · {timer.pomodoro.short} min break. Every fourth block
                  earns a {timer.pomodoro.long} min break. Cycles continue automatically while the app is
                  open.
                </p>
              </>
            ) : (
              <p className="text-muted">
                {id ? 'Finish to save your study time.' : 'This timer leaves study totals unchanged.'}
              </p>
            )}
          </div>
        )}
        <p className="text-xs text-muted">
          {settings?.notifications_enabled && prefs.timerAlert && prefs.sound
            ? 'Sound enabled in reminder settings.'
            : 'Timer sound and alerts are managed in Settings.'}{' '}
          Breaks never count as study time.
        </p>
      </aside>

      <Dialog open={full} onOpenChange={setFull}>
        <DialogContent
          className={cn(
            'bp-full-clock h-dvh max-h-dvh w-screen max-w-none content-center justify-items-center rounded-none border-none bg-bg py-12 text-center',
            ambient && 'bp-ambient',
          )}
        >
          {ambient && <AmbientSpiral />}
          <DialogTitle className="relative max-w-xl px-6">
            {onBreak ? 'Rest your eyes' : (task?.activity_name ?? 'Focus timer')}
          </DialogTitle>
          <DialogDescription className="relative">
            {topic?.name || subject?.name || caption}
          </DialogDescription>
          {dial}
          {controls}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function SessionHistory({ tasks }: { tasks: Task[] }) {
  const { user } = useAuth();
  const [limit, setLimit] = useState(6);
  const from = addDaysKey(getTodayKey(), -29) + 'T00:00:00+05:30';
  const sessions = useQuery({
    queryKey: ['sessions', user?.id, from],
    queryFn: () => fetchStudySessions(user!.id, from),
    enabled: Boolean(user),
  });
  const rows = sessions.data ?? [];
  return (
    <section className="surface-card min-w-0 p-4 sm:p-5">
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <History size={17} className="text-accent" />
        Focus history
      </h2>
      <div className="mt-1 text-xs text-muted">Last 30 days · India time</div>
      {sessions.isError ? (
        <Button className="mt-3" variant="outline" onClick={() => void sessions.refetch()}>
          Retry history
        </Button>
      ) : rows.length === 0 ? (
        <p className="mt-4 text-sm text-muted">
          {sessions.isLoading ? 'Loading…' : 'Your saved focus sessions will appear here.'}
        </p>
      ) : (
        <ol className="mt-4 divide-y divide-line">
          {rows.slice(0, limit).map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium capitalize">
                  {tasks.find((t) => t.id === r.task_id)?.activity_name || r.mode}
                </p>
                <p className="mt-0.5 text-xs text-muted">{formatTimestampKolkata(r.ended_at)}</p>
              </div>
              <span className="font-mono text-sm">{formatClock(r.duration_seconds)}</span>
            </li>
          ))}
        </ol>
      )}
      {rows.length > limit && (
        <Button className="mt-2 w-full" variant="outline" onClick={() => setLimit(limit + 10)}>
          Show more
        </Button>
      )}
    </section>
  );
}
