import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  Maximize,
  Minimize,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock3,
  Flag,
  ListChecks,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';
import { getTodayKey } from '@/lib/date-utils';
import { readRounds, saveRound } from '@/features/subjects/drill';
import {
  begin,
  deadline,
  makePaper,
  marks,
  defaultConfig,
  splitSet,
  validMix,
  type Mix,
  type Difficulty,
  MOCK_SIZE,
  type MockConfig,
  type Problem,
  move,
  result,
  setLabel,
  type Paper,
} from '@/features/subjects/simplification';
import './simplification.css';

const modes = ['Simplification', 'Approximation', 'Number series', 'Mixed'] as const;
const levels = ['Easy', 'Moderate', 'Hard'] as const;
const sections = ['simple', 'approx', 'series'] as const;
const statuses = {
  new: 'Not visited',
  visited: 'Visited',
  saved: 'Saved',
  review: 'For review',
  both: 'Saved + review',
};
function status(p: Paper, j: number) {
  if (p.marked[j]) return p.picks[j] === null ? 'review' : 'both';
  if (p.picks[j] !== null) return 'saved';
  return p.visited[j] ? 'visited' : 'new';
}
const sizes = [10, 15, 20, 25];

function Setup({
  initial,
  start,
  cancel,
}: {
  initial: MockConfig;
  start: (config: MockConfig) => void;
  cancel?: () => void;
}) {
  const [mode, choose] = useState(initial.mode);

  const [preset, count] = useState(sizes.includes(initial.size) ? initial.size : MOCK_SIZE);
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty ?? 'Moderate');
  const [counts, setCounts] = useState<Record<keyof Mix, number | ''>>(() =>
    splitSet({ ...initial, mode: 'Mixed' }),
  );
  const mix = { simple: Number(counts.simple), approx: Number(counts.approx), series: Number(counts.series) };
  const size = mode === 'Mixed' ? mix.simple + mix.approx + mix.series : preset;
  const ready = mode !== 'Mixed' || (validMix(mix, size) && sections.every((k) => counts[k] !== ''));
  const [minutes, time] = useState(String(initial.seconds / 60));
  const valid = Number.isInteger(Number(minutes)) && Number(minutes) >= 1 && Number(minutes) <= 120;
  const config = {
    mode,
    size,
    difficulty,
    mix: mode === 'Mixed' ? mix : undefined,
    seconds: Number(minutes) * 60,
  };
  const { simple, approx, series } = splitSet(config);
  return (
    <section className="smock smock-setup" aria-label="Mock setup">
      <header>
        <div>
          <div className="smock-label">
            <ListChecks size={16} /> Banking maths
          </div>
          <h3>Build a practice mock</h3>
        </div>
        {cancel && (
          <button onClick={cancel}>
            <ArrowLeft size={14} /> Last result
          </button>
        )}
      </header>
      <div className="smock-setup-grid">
        <div className="smock-question">
          <fieldset>
            <legend>Question type</legend>
            <div className="smock-types">
              {modes.map((name, index) => (
                <button key={name} onClick={() => choose(name)} aria-pressed={mode === name}>
                  <span aria-hidden="true">{['÷', '≈', '…', '±'][index]}</span>
                  {name}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{mode === 'Mixed' ? 'Quick presets' : 'Questions'}</legend>
            <div className="smock-size">
              {sizes.map((n) => (
                <button
                  key={n}
                  aria-pressed={
                    size === n &&
                    (mode !== 'Mixed' ||
                      sections.every(
                        (k) => splitSet({ ...config, size: n, mix: undefined })[k] === counts[k],
                      ))
                  }
                  onClick={() => {
                    count(n);
                    setCounts(splitSet({ ...config, mode: 'Mixed', size: n, mix: undefined }));
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Difficulty</legend>
            <div className="smock-size smock-level">
              {levels.map((level) => (
                <button key={level} onClick={() => setDifficulty(level)} aria-pressed={difficulty === level}>
                  {level}
                </button>
              ))}
            </div>
          </fieldset>
          {mode === 'Mixed' && (
            <fieldset>
              <legend>Custom mix · up to {MOCK_SIZE} per topic</legend>
              <div className="smock-counts">
                {sections.map((key, i) => (
                  <label key={key}>
                    <span>{modes[i]}</span>
                    <input
                      aria-label={modes[i] + ' questions'}
                      className="field"
                      type="number"
                      min={0}
                      max={MOCK_SIZE}
                      step={1}
                      inputMode="numeric"
                      value={counts[key]}
                      onChange={(e) =>
                        setCounts({ ...counts, [key]: e.target.value === '' ? '' : Number(e.target.value) })
                      }
                    />
                  </label>
                ))}
              </div>
              {!ready && <p role="alert">Enter 0–25 whole questions per topic and at least one in total.</p>}
            </fieldset>
          )}
          <fieldset>
            <legend>Time limit in minutes</legend>
            <div className="smock-size">
              {[5, 10, 15, 20].map((n) => (
                <button key={n} aria-pressed={Number(minutes) === n} onClick={() => time(String(n))}>
                  {n}m
                </button>
              ))}
            </div>
            <label className="smock-custom">
              <span>Custom minutes</span>
              <input
                className="field"
                type="number"
                inputMode="numeric"
                min="1"
                max="120"
                step="1"
                value={minutes}
                onChange={(e) => time(e.target.value)}
                aria-invalid={!valid}
              />
            </label>
            {!valid && <p role="alert">Enter a whole number from 1 to 120.</p>}
          </fieldset>
        </div>
        <aside>
          <strong>Your set{ready ? ' · ' + size + ' questions' : ''}</strong>
          <div className="smock-allocation" aria-label="Question mix">
            {[
              [simple, 'Simplification'],
              [approx, 'Approximation'],
              [series, 'Number series'],
            ].map(([amount, name]) =>
              amount ? (
                <div key={name}>
                  <span>{name}</span>
                  <b>{amount}</b>
                </div>
              ) : null,
            )}
          </div>
          <div className="smock-caption">
            <Clock3 size={15} className="inline mr-1" />{' '}
            {!ready
              ? 'Check your mix'
              : valid
                ? minutes + ' min · ' + Math.round(config.seconds / size) + ' sec per question on average'
                : 'Choose your time limit'}
          </div>
          <p>+1 correct · −0.25 wrong · 0 skipped</p>
          <button className="smock-go" disabled={!valid || !ready} onClick={() => start(config)}>
            <Play size={16} />
            Start mock
          </button>
          <p>New questions each attempt. The timer keeps running if you leave.</p>
        </aside>
      </div>
    </section>
  );
}

function instruction(q: Problem) {
  if (q.category === 'Approximation') return 'Approximation · Choose the closest value.';
  if (q.category === 'Number series')
    return q.kind === 'Wrong term'
      ? 'Number series · Which term breaks the pattern?'
      : 'Number series · Find the missing term.';
  return 'Simplification · Find the value of ?';
}

function breakdown(questions: Problem[], p: Paper) {
  return modes.slice(0, 3).map((name) => {
    const items = questions.flatMap((q, i) =>
      q.category === name ? [{ right: q.answer === p.picks[i], skipped: p.picks[i] === null }] : [],
    );
    return items.length ? (
      <div key={name}>
        <b>{name}</b>
        <span>
          {items.filter((item) => item.right).length}/{items.length} correct ·{' '}
          {items.filter((item) => item.skipped).length} skipped
        </span>
      </div>
    ) : null;
  });
}

function restore(key: string): Paper | null {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null');
    const size = saved?.config?.size;
    if (
      !saved?.config ||
      !modes.includes(saved.config.mode) ||
      (saved.config.difficulty && !levels.includes(saved.config.difficulty))
    )
      return null;
    if (saved.config.mode === 'Mixed' ? !validMix(splitSet(saved.config), size) : !sizes.includes(size))
      return null;
    if (!saved.visited && Array.isArray(saved.picks))
      saved.visited = saved.picks.map(
        (v: number | null, i: number) =>
          i === saved.current || v !== null || saved.spent?.[i] > 0 || !!saved.marked?.[i],
      );
    return saved.visited?.length === size &&
      modes.includes(saved.config.mode) &&
      Number.isInteger(saved.config.seconds) &&
      saved.config.seconds > 0 &&
      saved.config.seconds <= 7200 &&
      Number.isInteger(saved.current) &&
      saved.current >= 0 &&
      saved.current < size &&
      saved?.picks?.length === size &&
      saved.marked?.length === size &&
      saved.spent?.length === size &&
      Number.isFinite(saved.started) &&
      saved.number > 0 &&
      /^\d{4}-\d{2}-\d{2}$/.test(saved.day)
      ? saved
      : null;
  } catch {
    return null;
  }
}

function displayTime(total: number) {
  return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0');
}

export default function SimplificationMock({ id }: { id: string }) {
  const key = 'bp.simplification.v1.' + id;
  const [paper, setPaper] = useState<Paper | null>(() => restore(key));
  const [confirming, confirm] = useState(false);
  const [error, setError] = useState('');
  const [now, tick] = useState(Date.now);
  const location = useLocation();
  const navigate = useNavigate();
  const [setup, showSetup] = useState(() => Boolean(location.state?.launchSimplification));
  const panel = useRef<HTMLElement>(null);
  const [expanded, expand] = useState(false);
  const native = useRef(false);
  const palette = useRef<HTMLElement>(null);
  const immersive = expanded && !!paper && !paper.submitted;
  function toggleScreen() {
    if (immersive) {
      expand(false);
      return;
    }
    expand(true);
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      native.current = true;
      document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {
        native.current = false;
      });
    }
  }
  useEffect(() => {
    if (!immersive) return;
    function onChange() {
      if (native.current && !document.fullscreenElement) expand(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') expand(false);
    }
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('keydown', onKey);
      if (native.current && document.fullscreenElement === document.documentElement)
        void document.exitFullscreen().catch(() => {});
      native.current = false;
    };
  }, [immersive]);
  useEffect(() => {
    if (paper?.submitted) expand(false);
  }, [paper?.submitted]);
  const bringIntoView = useCallback(
    () =>
      requestAnimationFrame(() => {
        const node = panel.current;
        if (node?.dataset.expanded === 'true') {
          node.scrollTop = 0;
          return;
        }
        if (node && node.getBoundingClientRect().top < 60)
          node.scrollIntoView({
            block: 'start',
            behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
          });
      }),
    [],
  );
  const config = paper?.config;
  const day = paper?.day,
    number = paper?.number;
  const questions = useMemo(
    () => (day && number ? makePaper(day, number, config) : []),
    [day, number, config],
  );
  const summary = useMemo(() => (paper?.submitted ? result(paper) : null), [paper]);

  const store = useCallback(
    (p: Paper) => {
      setPaper(p);
      try {
        localStorage.setItem(key, JSON.stringify(p));
      } catch {
        setError('Storage is full. Keep this page open to finish.');
      }
    },
    [key],
  );

  const start = (settings: MockConfig) => {
    showSetup(false);
    const today = getTodayKey();
    const prefix = setLabel(today);
    const count = readRounds(id).reduce(
      (n, r) =>
        r.gameResult?.startsWith(prefix) ? Math.max(n, Number(r.gameResult.slice(prefix.length)) || 0) : n,
      0,
    );
    const previous = restore(key);
    if (previous && !previous.submitted) {
      setPaper(previous);
      return;
    }
    const attempt = Math.max(count, previous?.day === today ? previous.number : 0) + 1;
    const time = Date.now();
    tick(time);
    confirm(false);
    setError('');
    store(begin(today, attempt, time, settings));
    bringIntoView();
  };
  useEffect(() => {
    if (location.state?.launchSimplification)
      navigate(location.pathname + location.search, { replace: true, state: null });
  }, [location, navigate]);

  const finish = useCallback(
    (p: Paper) => {
      const latest = restore(key);
      if (latest?.submitted && latest.started === p.started) {
        setPaper(latest);
        return;
      }
      const timed = move(p, 0, Date.now());
      const done = { ...timed, submitted: timed.changed };
      store(done);
      bringIntoView();
      confirm(false);
      if (!saveRound(id, result(done)))
        setError('Could not save this result in Maths history. Check browser storage.');
    },
    [id, key, store, bringIntoView],
  );
  useEffect(() => {
    if (!paper || paper.submitted) return;
    function refresh() {
      const t = Date.now();
      tick(t);
      if (paper && t >= deadline(paper)) finish(paper);
    }
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => clearInterval(timer);
  }, [paper, finish]);

  useEffect(() => {
    function sync(e: StorageEvent) {
      if (e.key === key) {
        setPaper(restore(key));
        confirm(false);
      }
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [key]);

  if (!paper || (setup && paper.submitted))
    return (
      <Setup
        initial={paper?.config ?? defaultConfig}
        start={start}
        cancel={paper ? () => showSetup(false) : undefined}
      />
    );
  const size = paper.config.size;
  const p = paper;
  const i = p.current;
  const q = questions[i];
  const answered = p.picks.filter((v) => v !== null).length;
  const flagged = p.marked.filter(Boolean).length;
  const remaining = Math.max(0, Math.ceil((deadline(p) - now) / 1000));
  function update(change: Partial<Paper> = {}, next = i) {
    if (!p.submitted && Date.now() >= deadline(p)) {
      finish(p);
      return;
    }
    store({ ...move(p, next, Date.now()), ...change, current: next });
  }
  const selected = summary || p.draft === undefined ? p.picks[i] : p.draft;
  const dirty = selected !== p.picks[i];
  const states = p.picks.map((_, j) => status(p, j));
  function save(review: boolean) {
    const picks = [...p.picks],
      marked = [...p.marked];
    picks[i] = selected;
    marked[i] = review;
    update({ picks, marked }, Math.min(i + 1, size - 1));
    if (i === size - 1) confirm(true);
    bringIntoView();
  }
  function clear() {
    const picks = [...p.picks];
    picks[i] = null;
    update({ picks });
  }
  const legend = (
    <div className="smock-legend">
      {Object.entries(statuses).map(([k, label]) => (
        <span key={k}>
          <b data-status={k}>{states.filter((v) => v === k).length}</b>
          {label}
        </span>
      ))}
    </div>
  );
  const content = (
    <section
      ref={panel}
      className="smock"
      data-running={!summary}
      data-expanded={immersive}
      aria-label="Banking maths mock"
    >
      <header>
        <div>
          <div className="smock-label">
            {p.config.mode} · {p.config.difficulty ?? 'Moderate'} · Set {number}
          </div>
          <h3>
            {summary
              ? 'Mock results'
              : confirming
                ? 'Ready to submit?'
                : 'Question ' + (i + 1) + ' of ' + size}
          </h3>
        </div>
        {summary ? (
          <button
            className="smock-go"
            onClick={() => {
              showSetup(true);
              bringIntoView();
            }}
          >
            <RotateCcw size={15} /> New set
          </button>
        ) : (
          <div className="smock-controls">
            <strong className="smock-time" data-low={remaining <= 60}>
              <Clock3 size={17} />
              {displayTime(remaining)}
            </strong>
            <button onClick={toggleScreen} aria-label={immersive ? 'Exit full screen' : 'Full screen'}>
              {immersive ? <Minimize size={17} /> : <Maximize size={17} />}
            </button>
          </div>
        )}
      </header>
      {error && <p role="alert">{error}</p>}
      {summary ? (
        <div className="smock-score">
          <span>
            Score
            <b>
              {marks(summary)} / {size}
            </b>
          </span>
          <span>
            Correct<b>{summary.right}</b>
          </span>
          <span>
            Incorrect<b>{summary.wrong}</b>
          </span>
          <span>
            Skipped<b>{summary.skipped}</b>
          </span>
          <span>
            Accuracy<b>{answered ? Math.round((summary.right * 100) / answered) + '%' : '—'}</b>
          </span>
          <span>
            Time used<b>{displayTime(summary.elapsed)}</b>
          </span>
        </div>
      ) : (
        <>
          {!confirming && (
            <button
              className="smock-jump"
              onClick={() => {
                palette.current?.scrollIntoView({ block: 'center' });
                palette.current?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true });
              }}
            >
              <ListChecks size={14} />
              Question palette
              <span>
                {answered} / {size} saved
              </span>
            </button>
          )}
          <div className="smock-meter">
            <div style={{ width: (answered / size) * 100 + '%' }} />
          </div>
          <div className="smock-caption">
            {answered} answered · {size - answered} left · {flagged} marked for review
          </div>
        </>
      )}
      {summary && p.config.mode === 'Mixed' && (
        <div className="smock-allocation">{breakdown(questions, p)}</div>
      )}
      {confirming && !summary ? (
        <div className="smock-question">
          <p>
            Submit all {size} questions? Marked answers count too. Each wrong answer costs 0.25 marks. Skipped
            questions score zero.
          </p>
          {legend}
          {dirty && (
            <p role="alert">
              Question {i + 1} has an unsaved choice. Only saved answers count. Go back to save it.
            </p>
          )}
          <footer>
            <button onClick={() => confirm(false)}>Keep working</button>
            <button className="smock-go" onClick={() => finish(p)}>
              Submit mock
            </button>
          </footer>
        </div>
      ) : (
        <div className="smock-grid">
          <div className="smock-question">
            <div className="smock-caption">
              {summary ? 'Review ' + (i + 1) + ' · ' + q.kind : instruction(q)}
            </div>
            <div className="smock-expression">{q.text}</div>
            <div className="smock-choices">
              {q.options.map((v, j) => (
                <button
                  key={v}
                  aria-pressed={selected === v}
                  disabled={!!summary}
                  data-status={
                    summary
                      ? v === q.answer
                        ? 'correct'
                        : p.picks[i] === v
                          ? 'incorrect'
                          : undefined
                      : undefined
                  }
                  onClick={() => update({ draft: v })}
                >
                  <span>{'ABCDE'[j]}</span>
                  {v}
                  {summary && v === q.answer ? (
                    <Check size={16} />
                  ) : summary && p.picks[i] === v ? (
                    <X size={16} />
                  ) : null}
                </button>
              ))}
            </div>
            {summary ? (
              <div className="smock-solution">
                <strong>
                  {p.picks[i] === null ? 'Skipped' : p.picks[i] === q.answer ? 'Correct' : 'Incorrect'} ·
                  Answer {q.answer}
                </strong>
                <ol>
                  {q.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
              </div>
            ) : (
              <>
                <p className="smock-hint" aria-live="polite">
                  {dirty
                    ? 'Choice selected. Save or mark for review before leaving this question.'
                    : p.marked[i]
                      ? 'Marked for review. Save to remove the flag.'
                      : 'Use Save & next to record your choice.'}
                </p>
                <div className="smock-tools">
                  <button onClick={() => save(true)} className="smock-flag">
                    <Flag size={14} /> Mark for review & next
                  </button>
                  <button disabled={selected === null} onClick={clear}>
                    Clear answer
                  </button>
                </div>
              </>
            )}
            <footer>
              <button disabled={i === 0} onClick={() => update({}, i - 1)}>
                <ArrowLeft size={15} /> Previous
              </button>
              {(!summary || i < size - 1) && (
                <button className="smock-go" onClick={() => (summary ? update({}, i + 1) : save(false))}>
                  {summary ? 'Next' : i === size - 1 ? 'Save & finish' : 'Save & next'}
                  <ArrowRight size={15} />
                </button>
              )}
            </footer>
          </div>
          <aside ref={palette}>
            <strong>{summary ? 'Review answers' : 'Questions'}</strong>
            {!summary && legend}
            <div className="smock-palette">
              {p.picks.map((_, j) => (
                <button
                  key={j}
                  aria-label={
                    'Question ' +
                    (j + 1) +
                    ', ' +
                    (summary ? summary.answers?.[j]?.outcome : statuses[states[j]])
                  }
                  aria-current={i === j ? 'step' : undefined}
                  data-status={summary ? summary.answers?.[j]?.outcome : states[j]}
                  onClick={() => {
                    if (j !== i) update({}, j);
                    bringIntoView();
                  }}
                >
                  {j + 1}
                  {!summary && states[j] === 'both' && <Check size={12} aria-hidden="true" />}
                </button>
              ))}
            </div>
            <p>
              {summary
                ? 'Green is correct, red is incorrect and grey is skipped.'
                : 'Jumping to a number does not save a new choice. Saved answers count even when marked.'}
            </p>
            {!summary && (
              <>
                <p>+1 correct · −0.25 incorrect</p>
                <button
                  className="smock-submit"
                  onClick={() => {
                    confirm(true);
                    bringIntoView();
                  }}
                >
                  Finish mock
                </button>
              </>
            )}
          </aside>
        </div>
      )}
    </section>
  );
  return immersive
    ? createPortal(
        <dialog
          className="smock-screen"
          aria-label="Full screen mock"
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => expand(false)}
        >
          {content}
        </dialog>,
        document.body,
      )
    : content;
}
