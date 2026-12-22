import { useMediaQuery } from '@/hooks/useMediaQuery';
import { TapArena } from './PlayArt';
import { gameRules, gameEnd } from '@/features/subjects/arcade';
import { ArcadePicker, Arena } from './Arcade';
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Maximize,
  Pause,
  ArrowRight,
  Check,
  ChevronRight,
  Delete,
  Flame,
  Grid2X2,
  Play,
  Star,
  Target,
  Zap,
} from 'lucide-react';
import {
  accuracy,
  challenges,
  expected,
  levels,
  mastery,
  matches,
  modes,
  nextQuestion,
  parseAnswer,
  persistPreferences,
  readPreferences,
  saveRound,
  toQuestion,
  type Answer,
  type DrillConfig,
  type Mastery,
  type Question,
  type Round,
} from '@/features/subjects/drill';
import { formatClock } from '@/lib/date-utils';
import { RevisionFrame } from './RevisionFrame';
import { Results } from './PracticeHistory';
import './mobileArcade.css';

type Props = {
  onRunning: (active: boolean) => void;
  id: string;
  initial: DrillConfig;
  rows: Round[];
  onSave: () => void;
  visible: boolean;
};
type Score = {
  right: number;
  wrong: number;
  skipped: number;
  streak: number;
  best: number;
};
const empty = { right: 0, wrong: 0, skipped: 0, streak: 0, best: 0 };
const limits = [
  ['Untimed', 0, 0],
  ['30s', 30, 0],
  ['60s', 60, 0],
  ['2 min', 120, 0],
  ['5 min', 300, 0],
  ['10 Q', 0, 10],
  ['20 Q', 0, 20],
  ['50 Q', 0, 50],
  ['100 Q', 0, 100],
] as const;
function challenge(c: DrillConfig, key: DrillConfig['challenge']): DrillConfig {
  // Leave the finite mistake queue behind when switching to a scored mode.
  const common: DrillConfig = {
    ...c,
    challenge: key,
    seconds: 0,
    count: 0,
    mode: c.mode === 'Previous mistakes' ? 'Mixed' : c.mode,
  };
  switch (key) {
    case 'Daily challenge':
      return {
        ...common,
        seconds: 600,
        mode: 'Mixed',
        level: 'Intermediate',
        selected: undefined,
      };
    case 'Accuracy challenge':
      return { ...common, count: 20 };
    case 'Mistake revision':
      return { ...common, mode: 'Previous mistakes', selected: undefined };
    default:
      return common;
  }
}

type SettingsProps = {
  config: DrillConfig;
  change: (c: DrillConfig) => void;
  start: (queue?: Question[]) => void;
  launch: () => void;
  facts: Mastery[];
  previous?: Round;
  favourite?: DrillConfig;
  shortcut: string;
  setShortcut: (s: string) => void;
};
function Settings({
  config: c,
  change,
  start,
  launch,
  facts,
  previous,
  favourite,
  shortcut,
  setShortcut,
}: SettingsProps) {
  const adaptive = c.mode === 'Weak questions' || c.mode === 'Previous mistakes';
  const daily = c.challenge === 'Daily challenge';
  const info = {
    Practice: 'Enter checks your answer. Skips count separately.',
    Survival: 'The first mistake or skip ends your streak.',
    'Accuracy challenge': 'Get at least 18 of 20 correct. Skips use a question.',
    'Daily challenge': 'Ten minutes of mixed maths, weighted toward mistakes and slow answers.',
    'Mistake revision': 'Retry each missed or skipped question once, starting with the most urgent.',
  }[c.challenge];
  const rules = gameRules(c, c.mode === 'Previous mistakes' ? facts.filter((f) => f.errors).length : 0, 0);
  const mistakes = facts.filter((f) => f.errors);
  const invalid =
    c.level === 'Custom' &&
    (!Number.isInteger(c.min) || !Number.isInteger(c.max) || c.min < 1 || c.min > c.max || c.max > 999);
  const unavailable =
    (!adaptive && invalid) ||
    (c.mode === 'Previous mistakes' && !mistakes.length) ||
    (c.mode === 'Weak questions' && !facts.length);
  const patch = (values: Partial<DrillConfig>) => change({ ...c, ...values });
  return (
    <div className="game-setup space-y-4">
      <div className="math-toolbar">
        <h3 className="text-base font-semibold mr-auto">
          {c.game && c.game !== 'Classic' ? 'Choose your game' : 'Speed drill'}
        </h3>
        {favourite && (
          <button className="lab-control" onClick={() => change(favourite)}>
            <Star size={14} /> Load favourite
          </button>
        )}
        <select
          className="lab-control"
          aria-label="Skip shortcut"
          value={shortcut}
          onChange={(e) => setShortcut(e.target.value)}
        >
          <option value="">Skip key off</option>
          <option value="ArrowRight">Skip with →</option>
          <option value=" ">Skip with Space</option>
        </select>
      </div>
      <ArcadePicker game={c.game ?? 'Classic'} pick={(game) => patch({ game })} />
      <div className="drill-layout">
        <div className="space-y-4 min-w-0">
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="drill-label">
              Question type
              <select
                className="lab-control"
                aria-label="Question type"
                value={c.mode}
                disabled={daily}
                onChange={(e) => {
                  const mode = e.target.value as DrillConfig['mode'];
                  if (mode === 'Previous mistakes') change(challenge(c, 'Mistake revision'));
                  else
                    patch({
                      mode,
                      selected: undefined,
                      challenge: c.challenge === 'Mistake revision' ? 'Practice' : c.challenge,
                      level: mode === 'Weak questions' ? 'Intermediate' : c.level,
                    });
                }}
              >
                {modes.map((m) => (
                  <option key={m}>{m}</option>
                ))}
                <option disabled={!facts.length}>Weak questions</option>
                <option disabled={!mistakes.length}>Previous mistakes</option>
              </select>
            </label>
            <label className="drill-label">
              Difficulty
              <select
                className="lab-control"
                aria-label="Difficulty"
                value={c.level}
                onChange={(e) =>
                  patch({
                    level: e.target.value as DrillConfig['level'],
                    selected: undefined,
                  })
                }
                disabled={adaptive || daily}
              >
                {levels.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
          </div>
          {c.level === 'Custom' && !adaptive && (
            <div className="space-y-2">
              {c.selected ? (
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  {c.selected.length} selected values
                  <button className="lab-control" onClick={() => patch({ selected: undefined })}>
                    Edit range
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex gap-2 flex-wrap items-end">
                    {(['min', 'max'] as const).map((k) => (
                      <label key={k} className="drill-label flex-1 min-w-16">
                        {k === 'min' ? 'From' : 'To'}
                        <input
                          aria-label={k === 'min' ? 'Minimum' : 'Maximum'}
                          className="lab-control"
                          type="number"
                          min="1"
                          max="999"
                          value={c[k] || ''}
                          onChange={(e) => patch({ [k]: Number(e.target.value) })}
                        />
                      </label>
                    ))}
                    {(c.mode === 'Mixed' || c.mode === 'Tables') && (
                      <label className="drill-label flex-1 min-w-20">
                        Multiplier
                        <select
                          className="lab-control"
                          value={c.multiplier}
                          onChange={(e) => patch({ multiplier: +e.target.value })}
                        >
                          {[10, 12, 20].map((n) => (
                            <option key={n} value={n}>
                              ×1–{n}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                  <p className={invalid ? 'text-xs text-danger' : 'text-xs text-muted'}>
                    {invalid
                      ? 'Use a whole number range from 1 to 999.'
                      : 'Range applies to base values, including the answers to root questions.'}
                  </p>
                </>
              )}
            </div>
          )}
          <fieldset>
            <legend className="drill-label mb-2">Practice mode</legend>
            <div className="mode-choices flex flex-wrap gap-1.5">
              {challenges.map((name) => (
                <button
                  key={name}
                  className="lab-control"
                  aria-pressed={c.challenge === name}
                  disabled={name === 'Mistake revision' && !mistakes.length}
                  onClick={() => change(challenge(c, name))}
                >
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
          {c.challenge === 'Practice' && (
            <fieldset>
              <legend className="drill-label mb-2">Limit</legend>
              <div className="limit-choices flex flex-wrap gap-1.5">
                {limits.map(([label, seconds, count]) => (
                  <button
                    className="lab-control"
                    key={label}
                    aria-pressed={c.seconds === seconds && c.count === count}
                    onClick={() => patch({ seconds, count })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </fieldset>
          )}
        </div>
        <div className="lab-stage justify-center !gap-3">
          <span className="drill-bolt">
            <Zap size={23} />
          </span>
          <strong className="text-xl tracking-tight">{c.mode}</strong>
          <p className="lab-label">
            {c.seconds ? formatClock(c.seconds) : c.count ? c.count + ' questions' : c.challenge}
          </p>
          <p className="text-sm text-muted">
            {rules.arcade
              ? 'Fire before the sum reaches your ship. A miss, skip or timeout costs one of three shields.'
              : rules.race
                ? 'Race to ' +
                  rules.target +
                  ' correct answers in ' +
                  rules.deadline +
                  ' seconds. Each correct answer boosts your car.'
                : c.game === 'Crystal rush'
                  ? 'Tap the gem with the correct answer. Use keys 1 to 4 or touch the gems.'
                  : c.game === 'Circuit check'
                    ? 'Check the robot’s answer. Press 1 for true or 2 for false.'
                    : info}
          </p>
          {(rules.arcade || rules.race) && c.challenge !== 'Practice' && (
            <p className="text-xs text-muted">{info}</p>
          )}
          <button
            className="lab-action magnetic-launch"
            onPointerMove={(e) => {
              if (e.pointerType !== 'mouse') return;
              const box = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty(
                '--pull-x',
                (e.clientX - box.left - box.width / 2) * 0.11 + 'px',
              );
              e.currentTarget.style.setProperty(
                '--pull-y',
                (e.clientY - box.top - box.height / 2) * 0.22 + 'px',
              );
            }}
            onPointerLeave={(e) => {
              e.currentTarget.style.removeProperty('--pull-x');
              e.currentTarget.style.removeProperty('--pull-y');
            }}
            disabled={unavailable}
            onClick={() => start()}
          >
            <Play size={15} fill="currentColor" /> Start round
          </button>
          <button className="lab-control launch-wide" disabled={unavailable} onClick={launch}>
            <Maximize size={14} />
            Start full screen
          </button>
          {previous && (
            <button
              className="text-sm text-accent py-1"
              onClick={() => start(previous.missed.map(toQuestion))}
            >
              Retry last missed set ({previous.missed.length})
            </button>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted pt-3 border-t border-line">
        <Target className="text-accent" size={17} />
        <span className="mr-auto">
          {facts.length
            ? facts.filter((f) => f.due <= Date.now()).length + ' facts due for review'
            : 'Build a baseline with mixed practice'}
        </span>
        <button className="lab-control" onClick={() => change(challenge(c, 'Daily challenge'))}>
          Daily 10 min <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}

export function Drill({ onRunning, id, initial, rows, onSave, visible }: Props) {
  const [config, setConfig] = useState(initial);
  const [score, setScore] = useState<Score>(empty);
  const [q, setQ] = useState<Question>();
  const [last, setLast] = useState<Answer>();
  const [elapsed, setElapsed] = useState(0);
  const [result, setResult] = useState<Round>();
  const [saved, setSaved] = useState(true);
  const [prefs, setPrefs] = useState(() => readPreferences(id));
  const touchDevice = useMediaQuery('(pointer: coarse), (max-width: 760px)');
  const showPad = prefs.keypad ?? touchDevice;
  const padOnly = touchDevice && showPad;
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const expand = useRef<() => void>(null);
  const running = !!q;
  const arenaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => arenaRef.current?.style.setProperty('--game-height', viewport.height + 'px');
    fit();
    viewport.addEventListener('resize', fit);
    return () => viewport.removeEventListener('resize', fit);
  }, [running]);
  const started = useRef(0),
    asked = useRef(0);
  const log = useRef<Answer[]>([]);
  const done = useRef(false);
  const [queue, setQueue] = useState<Question[]>([]);
  const facts = useMemo(() => mastery(rows), [rows]);
  const count = score.right + score.wrong + score.skipped;
  const game = config.game ?? 'Classic';
  const tap = game === 'Crystal rush' || game === 'Circuit check';
  const rules = gameRules(config, queue.length, score.right);
  const seconds = rules.deadline;
  const [age, setAge] = useState(0);
  const [paused, pause] = useState<number | null>(null);
  function resume() {
    if (paused === null) return;
    const delta = Date.now() - paused;
    started.current += delta;
    asked.current += delta;
    pause(null);
  }
  const goal = queue.length || config.count;

  const shortcut = prefs.shortcut ?? 'ArrowRight';
  const mode = queue.length ? 'Review' : config.mode;

  function start(retry?: Question[]) {
    const list =
      retry ?? (config.mode === 'Previous mistakes' ? facts.filter((f) => f.errors > 0).map((f) => f.q) : []);
    setQueue(list);
    setResult(undefined);
    setLast(undefined);
    setInvalid(false);
    setScore(empty);
    setElapsed(0);
    setAge(0);
    pause(null);
    log.current = [];
    done.current = false;
    setQ(list[0] ?? nextQuestion(config, facts, []));
    started.current = asked.current = Date.now();
    onRunning(true);
  }
  function finish(totals = score) {
    if (done.current || !running) return;
    done.current = true;
    const now = Date.now();
    const duration = Math.max(0.01, +(((paused ?? now) - started.current) / 1000).toFixed(2));
    const row: Round = {
      mode,
      gameResult:
        game === 'Classic'
          ? undefined
          : gameEnd(rules, totals, duration) ||
            (rules.race
              ? 'Race incomplete'
              : tap
                ? goal && totals.right + totals.wrong + totals.skipped < goal
                  ? 'Round ended'
                  : 'Challenge complete'
                : 'Sector closed'),
      at: now,
      seconds,
      streak: totals.best,
      right: totals.right,
      wrong: totals.wrong,
      skipped: totals.skipped,
      elapsed: seconds ? Math.min(duration, seconds) : duration,
      missed: log.current.filter((a) => a.outcome !== 'correct').map(toQuestion),
      answers: log.current,
      config: queue.length ? challenge(config, 'Mistake revision') : config,
    };
    setSaved(!log.current.length || saveRound(id, row));
    setResult(row);
    setQ(undefined);
    onRunning(false);
    onSave();
  }
  function answer(skip = false, choice?: { entered: string; ok: boolean }) {
    if (done.current || paused !== null || !q || !input.current) return;
    const now = Date.now();
    if (seconds && now - started.current >= seconds * 1000) {
      finish();
      return;
    }
    const expired = rules.arcade && now - asked.current >= rules.fall * 1000;
    skip = skip || expired;
    const field = input.current;
    const entered = skip ? '' : (choice?.entered ?? field.value.trim());
    if (!choice && !skip && parseAnswer(entered) === null) {
      setInvalid(true);
      if (!padOnly) field.focus();
      return;
    }
    setInvalid(false);
    const ok = !skip && (choice?.ok ?? matches(q, entered));
    const next = { ...score, streak: ok ? score.streak + 1 : 0 };
    next.best = Math.max(next.streak, next.best);
    if (ok) next.right++;
    else if (skip) next.skipped++;
    else next.wrong++;
    const record: Answer = {
      ...q,
      entered,
      ms: Math.max(0, now - asked.current),
      outcome: skip ? 'skipped' : ok ? 'correct' : 'incorrect',
    };
    log.current.push(record);
    setLast(record);
    setScore(next);
    if (
      gameEnd(rules, next, (now - started.current) / 1000) ||
      (goal && count + 1 >= goal) ||
      (!queue.length && config.challenge === 'Survival' && !ok)
    ) {
      finish(next);
      return;
    }
    field.value = '';
    if (!tap && !padOnly) field.focus({ preventScroll: true });
    asked.current = now;
    setAge(0);
    setQ(
      queue[count + 1] ??
        nextQuestion(
          config,
          facts,
          log.current.slice(-3).map((a) => a.text),
        ),
    );
  }
  useEffect(() => {
    if (!running) return;
    const tick = () => {
      if (paused !== null) return;
      if (game !== 'Classic' && (document.hidden || !visible)) {
        pause(Date.now());
        return;
      }
      const now = Date.now();
      setElapsed(Math.max(0, Math.floor((now - started.current) / 1000)));
      if (game === 'Orbit guard') setAge(Math.max(0, (now - asked.current) / 1000));
    };
    if (!visible && game !== 'Classic') tick();
    const id = paused === null ? window.setInterval(tick, game === 'Orbit guard' ? 100 : 200) : undefined;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('beforeunload', guard);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running, game, paused, visible]);
  useEffect(() => {
    if (!running || !visible || paused !== null) return;
    const el = input.current;
    if (padOnly) el?.blur();
    else if (!tap) el?.focus({ preventScroll: true });
    // Launch buttons sit below setup. When setup collapses, the old scroll
    // offset can leave the question behind the sticky header.
    const frame = arenaRef.current?.closest<HTMLElement>('.revision-frame');
    const align = () => {
      if (frame?.dataset.expanded === 'true') frame.scrollTop = 0;
      else if (window.innerWidth <= 760 || window.innerHeight <= 500 || tap)
        frame?.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      else el?.scrollIntoView?.({ block: 'nearest' });
    };
    const raf = requestAnimationFrame(align);
    document.addEventListener('fullscreenchange', align);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('fullscreenchange', align);
    };
  }, [running, visible, paused, tap, padOnly]);
  useEffect(() => {
    if (!running) return;
    if (seconds && elapsed >= seconds) {
      finish();
      return;
    }
    if (
      paused === null &&
      rules.arcade &&
      age >= rules.fall &&
      Date.now() - asked.current >= rules.fall * 1000
    ) {
      answer(true);
      return;
    }
    const escape = (e: KeyboardEvent) => {
      if (
        visible &&
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        window.confirm('Finish this round and save your answers?')
      )
        finish();
    };
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  });
  function keypad(key: string) {
    const field = input.current;
    if (!field) return;
    field.value = key === '⌫' ? field.value.slice(0, -1) : (field.value + key).slice(0, 24);
    setInvalid(false);
    if (!padOnly) field.focus({ preventScroll: true });
  }
  const progress = seconds ? 1 - elapsed / seconds : goal ? count / goal : 0;
  return (
    <RevisionFrame title="speed drill" expandRef={expand}>
      {!running && !result && (
        <Settings
          config={config}
          change={setConfig}
          start={start}
          launch={() => {
            expand.current?.();
            start();
          }}
          facts={facts}
          previous={rows.find((r) => r.missed.length > 0)}
          favourite={readPreferences(id).favourite}
          shortcut={shortcut}
          setShortcut={(s) => {
            setPrefs({ ...prefs, shortcut: s });
            persistPreferences(id, { shortcut: s });
          }}
        />
      )}
      {q && (
        <>
          <div className="math-toolbar round-toolbar text-sm">
            <span className="text-muted">{game === 'Classic' ? mode : game + ' · ' + mode}</span>
            <b>
              Q {count + 1}
              {goal ? ' / ' + goal : ''}
            </b>
            <strong
              key={elapsed}
              className={
                'drill-clock ml-auto font-mono ' +
                (seconds && seconds - elapsed <= 10 ? 'text-danger' : 'text-accent')
              }
            >
              {formatClock(seconds ? Math.max(0, seconds - elapsed) : elapsed)}
            </strong>
            {game !== 'Classic' && paused === null && (
              <button className="lab-control" aria-label="Pause game" onClick={() => pause(Date.now())}>
                <Pause size={16} />
              </button>
            )}
            <button className="lab-control" onClick={() => finish()}>
              Finish
            </button>
          </div>
          {(seconds > 0 || goal > 0) && (
            <div className="bg-surface-3 rounded-full overflow-hidden h-1">
              <motion.div
                initial={false}
                className="bg-accent h-full origin-left"
                animate={{ scaleX: Math.max(0, progress) }}
                transition={{ duration: 0.25, ease: 'linear' }}
              />
            </div>
          )}
          {paused !== null && (
            <div className="lab-stage my-4">
              <p className="font-semibold">{game} paused</p>
              <button className="lab-action" onClick={resume}>
                <Play size={15} />
                Resume game
              </button>
            </div>
          )}
          <div
            ref={arenaRef}
            style={paused !== null ? { display: 'none' } : undefined}
            className={'drill-run ' + (game === 'Classic' ? '' : 'game-run')}
          >
            {tap ? (
              <TapArena
                key={count}
                q={q}
                circuit={game === 'Circuit check'}
                active={paused === null && visible}
                right={score.right}
                best={score.best}
                streak={score.streak}
                last={last}
                choose={(entered, ok) => answer(false, { entered, ok })}
                skip={() => answer(true)}
              />
            ) : game !== 'Classic' ? (
              <>
                <Arena
                  game={game}
                  q={q}
                  count={count}
                  right={score.right}
                  best={score.best}
                  lost={score.skipped + score.wrong}
                  fall={rules.fall}
                  elapsed={elapsed}
                  deadline={seconds}
                  target={rules.target}
                  last={last}
                  age={age}
                />
                {q.hint && <div className="text-sm text-muted">{q.hint}</div>}
              </>
            ) : (
              <>
                <div className="text-sm text-muted">{q.hint || 'Solve the expression'}</div>
                <motion.div
                  key={count}
                  role="status"
                  initial={{ opacity: 0.3, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16 }}
                  className="drill-question"
                >
                  {q.text}
                  {q.text.includes('□') ? '' : ' = ?'}
                </motion.div>
              </>
            )}
            <form
              className="drill-form"
              style={tap ? { display: 'none' } : undefined}
              onSubmit={(e) => {
                e.preventDefault();
                answer();
              }}
            >
              <input
                ref={input}
                className="lab-control"
                readOnly={padOnly}
                inputMode={showPad ? 'none' : 'decimal'}
                maxLength={24}
                aria-label="Answer"
                autoComplete="off"
                placeholder="Answer"
                enterKeyHint="done"
                onChange={() => setInvalid(false)}
                onKeyDown={(e) => {
                  if (padOnly && (/^[0-9./-]$/.test(e.key) || e.key === 'Backspace')) {
                    e.preventDefault();
                    keypad(e.key === 'Backspace' ? '⌫' : e.key);
                  } else if (shortcut && e.key === shortcut) {
                    e.preventDefault();
                    answer(true);
                  }
                }}
              />
              <button className="lab-action">
                {rules.arcade ? 'Fire' : rules.race ? 'Boost' : 'Check'} <Check size={16} />
              </button>
              <button className="lab-control" type="button" onClick={() => answer(true)}>
                Skip <ArrowRight size={15} />
              </button>
              <button
                type="button"
                className="lab-control"
                title="Number pad"
                aria-label="Number pad"
                aria-pressed={showPad}
                onClick={() => {
                  const keypad = !showPad;
                  setPrefs({ ...prefs, keypad });
                  persistPreferences(id, { keypad });
                  if (keypad) input.current?.blur();
                }}
              >
                <Grid2X2 size={16} />
              </button>
            </form>
            {invalid && (
              <p role="alert" className="text-sm text-danger">
                Enter a number or a fraction with a nonzero denominator.
              </p>
            )}
            {!tap && showPad && (
              <div className="drill-pad">
                {['7', '8', '9', '⌫', '4', '5', '6', '/', '1', '2', '3', '.', '-', '0'].map((key) => (
                  <button
                    key={key}
                    className="lab-control"
                    aria-label={key === '⌫' ? 'Backspace' : key}
                    onClick={() => keypad(key)}
                  >
                    {key === '⌫' ? <Delete size={17} /> : key}
                  </button>
                ))}
                <button type="button" className="lab-action pad-submit" onClick={() => answer()}>
                  {rules.arcade ? 'Fire' : rules.race ? 'Boost' : 'Check'} <Check size={16} />
                </button>
              </div>
            )}
            {last ? (
              <motion.div
                key={'a' + count}
                aria-live="polite"
                initial={{ opacity: 0.3, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className={
                  'drill-feedback ' +
                  (last.outcome === 'correct'
                    ? 'text-success'
                    : last.outcome === 'skipped'
                      ? 'text-warning'
                      : 'text-danger')
                }
              >
                <span className="capitalize">{last.outcome}</span> · {last.text}{' '}
                {last.text.includes('□') ? ' → □ = ' : ' → '}
                {expected(last)}
                {last.solution && last.outcome !== 'correct' && (
                  <details>
                    <summary className="cursor-pointer text-muted">Explanation</summary>
                    {last.solution}
                  </details>
                )}
              </motion.div>
            ) : (
              <p className="drill-key-hint text-sm text-muted">
                {tap ? 'Tap an answer or use the number keys' : 'Enter checks'}
                {!tap && shortcut ? ' · ' + (shortcut === ' ' ? 'Space' : '→') + ' skips' : ''} · Esc finishes
              </p>
            )}
          </div>
          <div className="drill-metrics">
            {[
              ['Correct', score.right],
              ['Incorrect', score.wrong],
              ['Skipped', score.skipped],
              ['Accuracy', accuracy(score)],
              ['Streak', score.streak],
              ['Best', score.best],
            ].map(([label, n]) => (
              <div key={label}>
                {label}
                <strong>
                  {n}
                  {label === 'Streak' && <Flame size={16} className="text-warning" />}
                </strong>
              </div>
            ))}
          </div>
        </>
      )}
      {result && (
        <Results
          row={result}
          rows={rows}
          saved={saved}
          id={id}
          start={(list) => start(list ?? (queue.length ? queue : undefined))}
          reset={() => setResult(undefined)}
        />
      )}
    </RevisionFrame>
  );
}
