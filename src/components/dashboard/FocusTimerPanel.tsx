import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Waves } from '@/components/ui/Waves';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Coffee, Maximize2, Pause, Play, RotateCcw, Square, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PillTabs } from '@/components/ui/pill-tabs';
import { ProgressBar } from '@/components/ui/progress';
import { FlipClock } from '@/components/timer/FlipClock';
import { useTimer } from '@/features/timer/useTimer';
import { pickTimerTask } from '@/lib/calculations';
import { formatClock, formatDuration, formatTime12h } from '@/lib/date-utils';
import { cn } from '@/lib/utils';
import type { Task, TimerMode, TimerPhase } from '@/types/database.types';

interface FocusTimerPanelProps {
  tasks: Task[];
  nowMinutes: number;
  preferredTaskId: string | null;
  /** `panel` is the compact Dashboard card. `full` is the Timer page hero. */
  variant?: 'panel' | 'full';
}

const MODE_OPTIONS: { value: TimerMode; label: string }[] = [
  { value: 'stopwatch', label: 'Stopwatch' },
  { value: 'countdown', label: 'Countdown' },
  { value: 'pomodoro', label: 'Pomodoro' },
];

const PHASE_LABEL: Record<TimerPhase, string> = {
  focus: 'Focus',
  short_break: 'Short break',
  long_break: 'Long break',
};

const COUNTDOWN_PRESETS = [15, 20, 25, 30, 45, 60, 90, 120];

/**
 * Focus timer with an animated split-flap clock. The database stores timer
 * state so it survives refresh, tab switches and device changes. No database
 * write happens per second: elapsed time is derived from timestamps between
 * timer events.
 */
export function FocusTimerPanel({ tasks, nowMinutes, preferredTaskId, variant = 'panel' }: FocusTimerPanelProps) {
  const timer = useTimer();
  const reduceMotion = useReducedMotion() ?? false;
  const full = variant === 'full';
  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [countdownText, setCountdownText] = useState('25');
  const [selectedTaskId, setSelectedTaskId] = useState('');

  const academicTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.is_break && t.status !== 'rescheduled')
        .sort((a, b) => a.scheduled_start.localeCompare(b.scheduled_start)),
    [tasks],
  );

  const countdownMinutes = Math.max(1, Math.min(180, Number.parseInt(countdownText, 10) || 25));
  const activeMode: TimerMode = timer.isIdle ? mode : (timer.state?.mode ?? mode);
  const activePhase: TimerPhase = timer.isIdle ? 'focus' : (timer.state?.phase ?? 'focus');
  const isBreak = !timer.isIdle && activePhase !== 'focus';
  const activeFocusTaskId = !timer.isIdle && timer.state?.phase === 'focus' ? timer.state.task_id : null;
  const timerTaskMissing = Boolean(activeFocusTaskId) && !academicTasks.some((t) => t.id === activeFocusTaskId);

  useEffect(() => {
    if (activeFocusTaskId) {
      setSelectedTaskId(activeFocusTaskId);
      return;
    }
    setSelectedTaskId((previous) => {
      if (preferredTaskId && academicTasks.some((t) => t.id === preferredTaskId)) return preferredTaskId;
      if (previous && academicTasks.some((t) => t.id === previous)) return previous;
      return pickTimerTask(tasks, nowMinutes)?.id ?? '';
    });
  }, [activeFocusTaskId, preferredTaskId, academicTasks, tasks, nowMinutes]);

  const idleTargetSeconds =
    mode === 'stopwatch' ? 0 : (mode === 'pomodoro' ? timer.pomodoro.focus : countdownMinutes) * 60;
  const shownSeconds = timer.isIdle ? idleTargetSeconds : timer.displaySeconds;
  const shownProgress = timer.isIdle
    ? 0
    : timer.state && timer.state.target_seconds > 0
      ? timer.progress * 100
      : ((shownSeconds % 60) / 60) * 100;
  const selectedValid = academicTasks.some((t) => t.id === selectedTaskId);
  const toggleClock = () =>
    void (timer.isIdle
      ? timer.start(mode, selectedTaskId, { countdownMinutes })
      : timer.isRunning
        ? timer.pause()
        : timer.resume());
  const canStart = selectedValid && !timer.isBusy;

  const modeLabel = MODE_OPTIONS.find((m) => m.value === activeMode)?.label ?? 'Focus';
  const startLabel =
    mode === 'pomodoro' ? 'Start Pomodoro' : mode === 'countdown' ? 'Start countdown' : 'Start stopwatch';
  const timerStatus = timer.isRunning ? 'Running' : timer.isPaused ? 'Paused' : timer.isIdle ? 'Ready' : 'Active';
  const phaseText = timer.isIdle ? modeLabel : `${modeLabel} · ${PHASE_LABEL[activePhase]}`;
  const clockLabel = `${timerStatus}: ${formatClock(shownSeconds)} ${timer.isIdle || activeMode !== 'stopwatch' ? 'on the clock' : 'elapsed'}`;
  const selectedTask = academicTasks.find((t) => t.id === selectedTaskId) ?? null;

  const todayTotals = useMemo(() => {
    const academic = tasks.filter((t) => !t.is_break);
    return {
      actual: academic.reduce((sum, t) => sum + t.actual_minutes, 0),
      planned: academic.reduce((sum, t) => sum + t.planned_minutes, 0),
      done: academic.filter((t) => t.status === 'completed').length,
      total: academic.length,
    };
  }, [tasks]);

  const cycleCount = timer.state?.cycle_count ?? 0;
  const [immersive, setImmersive] = useState(false);
  useEffect(() => {
    if (timer.isIdle) setImmersive(false);
  }, [timer.isIdle]);
  const controlKey = timer.isIdle ? 'idle' : timer.isRunning ? 'running' : 'paused';

  return (
    <section
      id="focus-timer"
      aria-label="Focus timer"
      className={cn(
        'relative scroll-mt-20 overflow-hidden rounded-2xl border bg-surface shadow-card',
        full ? 'border-accent/25 shadow-glow' : 'border-line',
      )}
    >
      {full ? (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <motion.div
            className="absolute -left-24 -top-24 h-72 w-72 rounded-full bg-accent/20 blur-3xl"
            animate={reduceMotion ? undefined : { x: [0, 44, 0], y: [0, 26, 0], scale: [1, 1.16, 1] }}
            transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute -bottom-28 -right-20 h-80 w-80 rounded-full bg-info/15 blur-3xl"
            animate={reduceMotion ? undefined : { x: [0, -36, 0], y: [0, -22, 0], scale: [1.08, 0.94, 1.08] }}
            transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.div
            className="absolute left-1/2 top-1/2 h-56 w-56 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent/10 blur-3xl"
            animate={reduceMotion ? undefined : { opacity: [0.45, 0.95, 0.45], scale: [0.9, 1.15, 0.9] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          />
          <div
            className="absolute inset-0 opacity-[0.045]"
            style={{
              backgroundImage:
                'linear-gradient(rgb(var(--ink)) 1px, transparent 1px), linear-gradient(90deg, rgb(var(--ink)) 1px, transparent 1px)',
              backgroundSize: '34px 34px',
              maskImage: 'radial-gradient(ellipse at center, black 25%, transparent 78%)',
              WebkitMaskImage: 'radial-gradient(ellipse at center, black 25%, transparent 78%)',
            }}
          />
        </div>
      ) : null}

      <div className={cn('relative', full ? 'px-4 pb-6 pt-5 sm:px-7 sm:pb-7 sm:pt-6' : 'px-5 pb-5 pt-4')}>
        <div className={cn('flex items-center justify-between gap-3', !full && '-mx-1 pt-1')}>
          <div className="flex items-center gap-2.5">
            <motion.span
              className={cn(
                'grid place-items-center rounded-xl border border-accent/20 bg-accent/10 text-accent',
                full ? 'h-10 w-10' : 'h-8 w-8 rounded-lg',
              )}
              animate={
                full && timer.isRunning && !reduceMotion
                  ? {
                      boxShadow: [
                        '0 0 0 0 rgb(var(--accent)/0)',
                        '0 0 0 7px rgb(var(--accent)/0.06)',
                        '0 0 0 0 rgb(var(--accent)/0)',
                      ],
                    }
                  : undefined
              }
              transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <Timer className={full ? 'h-[18px] w-[18px]' : 'h-4 w-4'} />
            </motion.span>
            <div>
              <h3
                className={cn(
                  'font-semibold tracking-[-0.01em] text-ink',
                  full ? 'text-[18px] sm:text-[20px]' : 'text-[15px]',
                )}
              >
                {full ? 'Focus console' : 'Focus timer'}
              </h3>
              <p className={cn('text-faint', full ? 'mt-0.5 text-[11.5px]' : 'text-[11px]')}>
                {timer.isIdle
                  ? mode === 'pomodoro'
                    ? `${timer.pomodoro.focus} · ${timer.pomodoro.short} · ${timer.pomodoro.long} min Pomodoro`
                    : mode === 'countdown'
                      ? `${countdownMinutes} min countdown`
                      : 'Counts up until you finish'
                  : phaseText}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium',
                timer.isRunning
                  ? 'border-success/25 bg-success/10 text-success'
                  : timer.isPaused
                    ? 'border-warning/25 bg-warning/10 text-warning'
                    : 'border-line bg-surface-2 text-muted',
              )}
            >
              {timer.isRunning ? <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" /> : null}
              {timerStatus}
            </span>
            {!timer.isIdle ? (
              <Dialog open={immersive} onOpenChange={setImmersive}>
                <button
                  className="lab-control"
                  title="Open focus view"
                  aria-label="Open focus view"
                  onClick={() => setImmersive(true)}
                >
                  <Maximize2 size={15} />
                </button>
                <DialogContent className="flex h-dvh max-h-dvh w-screen max-w-none flex-col items-center justify-center overflow-hidden rounded-none border-none bg-bg text-center">
                  <Waves />
                  <div className="relative flex flex-col items-center gap-6">
                    <DialogTitle className="text-2xl">
                      {isBreak ? 'Take a break' : selectedTask?.activity_name || 'Focus'}
                    </DialogTitle>
                    <DialogDescription>
                      {phaseText} · {timerStatus}
                    </DialogDescription>
                    <div
                      className="focus-expanded text-[clamp(40px,15vmin,160px)] font-medium leading-none tracking-tighter text-ink"
                      role="timer"
                    >
                      <button onClick={toggleClock} disabled={timer.isBusy}>
                        {formatClock(shownSeconds)}
                      </button>
                    </div>
                    {activeMode !== 'stopwatch' && (
                      <ProgressBar value={shownProgress} className="focus-strip max-w-md" />
                    )}
                    <div className="flex gap-2">
                      <Button
                        disabled={timer.isBusy}
                        onClick={() => void (timer.isRunning ? timer.pause() : timer.resume())}
                      >
                        {timer.isRunning ? <Pause size={16} /> : <Play size={16} />}
                        {timer.isRunning ? 'Pause' : 'Resume'}
                      </Button>
                      <Button variant="secondary" disabled={timer.isBusy} onClick={() => void timer.finish()}>
                        <Square size={14} />
                        Finish
                      </Button>
                    </div>
                    <button className="text-xs text-muted" onClick={() => setImmersive(false)}>
                      Back to planner
                    </button>
                  </div>
                </DialogContent>
              </Dialog>
            ) : null}
            {!full && timer.isIdle ? (
              <Link
                to="/timer"
                title="Open the full Timer page"
                aria-label="Open the full Timer page"
                className="focus-ring grid h-8 w-8 place-items-center rounded-lg text-faint transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
        </div>

        <div className={cn('flex justify-center', full ? 'mt-5' : 'mt-4')}>
          {timer.isIdle ? (
            <PillTabs
              options={MODE_OPTIONS}
              value={mode}
              onChange={setMode}
              layoutId={full ? 'timer-page-mode-pill' : 'timer-mode-pill'}
              size={full ? 'md' : 'sm'}
              ariaLabel="Timer mode"
            />
          ) : (
            <div className="flex min-h-8 flex-wrap items-center justify-center gap-1.5">
              <Badge variant="accent">{modeLabel}</Badge>
              <Badge variant={isBreak ? 'info' : timer.isRunning ? 'success' : 'warning'}>
                {isBreak ? <Coffee className="h-3 w-3" /> : null}
                {PHASE_LABEL[activePhase]}
              </Badge>
              {activeMode === 'pomodoro' ? (
                <span className="ml-1 inline-flex items-center gap-1" title="Completed focus blocks in this cycle">
                  {[0, 1, 2, 3].map((i) => (
                    <motion.span
                      key={i}
                      className={cn(
                        'h-1.5 w-1.5 rounded-full transition-colors',
                        i < cycleCount % 4 || (cycleCount > 0 && cycleCount % 4 === 0)
                          ? 'bg-accent'
                          : 'bg-surface-3',
                      )}
                      animate={
                        i < cycleCount % 4 || (cycleCount > 0 && cycleCount % 4 === 0)
                          ? { scale: [1, 1.35, 1] }
                          : { scale: 1 }
                      }
                      transition={{ duration: 0.35 }}
                    />
                  ))}
                </span>
              ) : null}
            </div>
          )}
        </div>

        <div className={cn('relative flex flex-col items-center', full ? 'mt-6' : 'mt-4')}>
          {full ? (
            <motion.div
              className="pointer-events-none absolute left-1/2 top-1/2 h-[70%] w-[78%] max-w-[430px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-accent/15 blur-3xl"
              aria-hidden="true"
              animate={
                timer.isRunning && !reduceMotion
                  ? { opacity: [0.5, 1, 0.5], scale: [0.94, 1.06, 0.94] }
                  : { opacity: 0.55, scale: 1 }
              }
              transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
            />
          ) : null}

          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full flex justify-center"
          >
            <button
              type="button"
              className="clock-trigger"
              disabled={timer.isIdle ? !canStart : timer.isBusy}
              onClick={toggleClock}
              aria-label={
                timer.isIdle
                  ? 'Tap clock to start'
                  : timer.isRunning
                    ? 'Tap clock to pause'
                    : 'Tap clock to resume'
              }
            >
              <FlipClock
                value={formatClock(shownSeconds)}
                running={timer.isRunning}
                size={full ? 'xl' : 'md'}
                ariaLabel={clockLabel}
              />
            </button>
          </motion.div>

          <div className={cn('relative w-full', full ? 'mt-6 max-w-lg' : 'mt-4')}>
            <ProgressBar
              className="focus-strip"
              value={shownProgress}
              height={full ? 'h-2' : 'h-1.5'}
              indicatorClassName={cn(
                'bg-gradient-to-r',
                isBreak ? 'from-info to-info/70' : 'from-accent to-accent-strong',
              )}
            />
            <div
              className={cn(
                'flex items-center justify-between gap-2 text-faint',
                full ? 'mt-2 text-[11.5px]' : 'mt-1.5 text-[10.5px]',
              )}
            >
              <span>
                {timer.isIdle
                  ? 'ready when you are'
                  : timer.isPaused
                    ? 'paused · resume when ready'
                    : isBreak
                      ? 'rest and reset'
                      : activeMode === 'stopwatch'
                        ? 'counting up · finish to save'
                        : 'stay with one thing'}
              </span>
              <span className="font-mono tabular-nums">
                {timer.isIdle
                  ? activeMode === 'stopwatch'
                    ? 'stopwatch'
                    : `${Math.round(shownProgress)}%`
                  : `${Math.round(shownProgress)}%`}
              </span>
            </div>
          </div>
        </div>

        <div className={cn('relative space-y-2.5', full ? 'mx-auto mt-5 max-w-lg' : 'mt-4')}>
          {timer.isIdle && mode === 'countdown' && full ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {COUNTDOWN_PRESETS.map((minutes) => {
                const active = countdownMinutes === minutes;
                return (
                  <button
                    key={minutes}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setCountdownText(String(minutes))}
                    className={cn(
                      'focus-ring h-7 rounded-full border px-3 text-[11.5px] font-medium transition-all active:scale-95',
                      active
                        ? 'border-accent/50 bg-accent/12 text-accent'
                        : 'border-line bg-surface-2/50 text-muted hover:border-faint/40 hover:text-ink',
                    )}
                  >
                    {minutes} min
                  </button>
                );
              })}
            </div>
          ) : null}

          <label className="block">
            <span className="label">Study activity</span>
            <select
              value={selectedTaskId}
              onChange={(event) => setSelectedTaskId(event.target.value)}
              disabled={!timer.isIdle || academicTasks.length === 0}
              className={cn('field text-[13px]', full ? 'h-10' : 'h-9')}
            >
              {academicTasks.length === 0 && !timerTaskMissing ? (
                <option value="">No academic activity for this day</option>
              ) : null}
              {timerTaskMissing && activeFocusTaskId ? (
                <option value={activeFocusTaskId}>Current timer activity (another day)</option>
              ) : null}
              {academicTasks.map((task) => (
                <option key={task.id} value={task.id}>
                  {formatTime12h(task.scheduled_start)} · {task.activity_name}
                </option>
              ))}
            </select>
          </label>

          {full && selectedTask ? (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={selectedTask.id}
                initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3, transition: { duration: 0.1 } }}
                transition={{ duration: 0.2 }}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-xl border border-line/75 bg-surface-2/45 px-3 py-2 text-[11px] text-muted"
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                  {formatTime12h(selectedTask.scheduled_start)} – {formatTime12h(selectedTask.scheduled_end)}
                </span>
                <span>{formatDuration(selectedTask.planned_minutes)} planned</span>
                {selectedTask.actual_minutes > 0 ? (
                  <span className="text-success">{formatDuration(selectedTask.actual_minutes)} saved</span>
                ) : null}
              </motion.div>
            </AnimatePresence>
          ) : null}

          {timer.isIdle && mode === 'countdown' ? (
            <label className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-2/50 px-3 py-2">
              <span className={cn('text-muted', full ? 'text-[12.5px]' : 'text-xs')}>Countdown minutes</span>
              <span className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={180}
                  value={countdownText}
                  onChange={(event) => setCountdownText(event.target.value)}
                  onBlur={() => {
                    const n = Number.parseInt(countdownText, 10);
                    setCountdownText(String(Number.isFinite(n) ? Math.max(1, Math.min(180, n)) : 25));
                  }}
                  className="field field-sm w-[72px] text-right font-mono tabular-nums"
                  aria-label="Countdown minutes"
                />
                <span className="text-xs text-faint">min</span>
              </span>
            </label>
          ) : null}
        </div>

        <div className={cn('relative flex items-center gap-2', full ? 'mx-auto mt-5 max-w-lg' : 'mt-4')}>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.div
                key={controlKey}
                className="flex min-w-0 flex-1 items-center gap-2"
                initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6, transition: { duration: 0.1 } }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                {timer.isIdle ? (
                  <Button
                    className={cn(
                      'flex-1 bg-gradient-to-r from-accent to-accent-strong text-[rgb(var(--on-accent))]',
                      full ? 'h-11 rounded-xl' : 'h-10',
                    )}
                    disabled={!canStart}
                    loading={timer.isBusy}
                    onClick={() => void timer.start(mode, selectedTaskId, { countdownMinutes })}
                  >
                    {!timer.isBusy ? <Play className="h-4 w-4" /> : null}
                    {startLabel}
                  </Button>
                ) : timer.isRunning ? (
                  <>
                    <Button
                      className={cn('flex-1', full ? 'h-11 rounded-xl' : 'h-10')}
                      variant="secondary"
                      disabled={timer.isBusy}
                      loading={timer.pendingAction === 'pause'}
                      onClick={() => void timer.pause()}
                    >
                      {timer.pendingAction !== 'pause' ? <Pause className="h-4 w-4" /> : null}
                      Pause
                    </Button>
                    <Button
                      className={cn(
                        'flex-1 bg-gradient-to-r from-accent to-accent-strong text-[rgb(var(--on-accent))]',
                        full ? 'h-11 rounded-xl' : 'h-10',
                      )}
                      disabled={timer.isBusy}
                      loading={timer.pendingAction === 'finish'}
                      onClick={() => void timer.finish()}
                    >
                      {timer.pendingAction !== 'finish' ? <Square className="h-3.5 w-3.5" /> : null}
                      Finish
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      className={cn(
                        'flex-1 bg-gradient-to-r from-accent to-accent-strong text-[rgb(var(--on-accent))]',
                        full ? 'h-11 rounded-xl' : 'h-10',
                      )}
                      disabled={timer.isBusy}
                      loading={timer.pendingAction === 'resume'}
                      onClick={() => void timer.resume()}
                    >
                      {timer.pendingAction !== 'resume' ? <Play className="h-4 w-4" /> : null}
                      Resume
                    </Button>
                    <Button
                      className={cn('flex-1', full ? 'h-11 rounded-xl' : 'h-10')}
                      variant="secondary"
                      disabled={timer.isBusy}
                      loading={timer.pendingAction === 'finish'}
                      onClick={() => void timer.finish()}
                    >
                      {timer.pendingAction !== 'finish' ? <Square className="h-3.5 w-3.5" /> : null}
                      Finish
                    </Button>
                  </>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className={cn('shrink-0', full ? 'h-11 w-11 rounded-xl' : 'h-10 w-10')}
            disabled={timer.isIdle || timer.isBusy}
            loading={timer.pendingAction === 'reset'}
            onClick={() => void timer.reset()}
            title="Reset timer (discard elapsed time)"
            aria-label="Reset timer"
          >
            {timer.pendingAction !== 'reset' ? <RotateCcw className="h-4 w-4" /> : null}
          </Button>
        </div>

        {full ? (
          <div className="relative mx-auto mt-6 grid max-w-lg grid-cols-3 gap-2">
            {[
              { label: 'Saved today', value: formatDuration(todayTotals.actual), tone: 'text-success' },
              { label: 'Planned today', value: formatDuration(todayTotals.planned), tone: 'text-ink' },
              { label: 'Sessions done', value: `${todayTotals.done}/${todayTotals.total}`, tone: 'text-accent' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-line/70 bg-surface/55 px-2.5 py-2 text-center backdrop-blur-sm"
              >
                <p className={cn('font-mono text-[14px] font-semibold tabular-nums sm:text-[16px]', item.tone)}>
                  {item.value}
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-[0.08em] text-faint">{item.label}</p>
              </div>
            ))}
          </div>
        ) : null}

        <p
          className={cn(
            'relative leading-relaxed text-faint',
            full ? 'mx-auto mt-4 max-w-lg text-center text-[11px]' : 'mt-3 text-[10.5px]',
          )}
        >
          {timer.isIdle
            ? full
              ? 'The flip clock runs from saved timestamps, so it keeps time across tabs, refreshes and devices. Finishing a focus block adds real minutes to the selected activity.'
              : 'Timer state is stored in your account, so it stays in sync across tabs and devices. Finishing a focus block adds real minutes to the selected activity.'
            : isBreak
              ? 'Break time is not added to study minutes. Your next focus block uses the same activity.'
              : 'Leave this tab if you need to. The timer keeps running from saved timestamps and saves only when you pause, resume or finish.'}
        </p>
      </div>
    </section>
  );
}
