import { useGlide } from '@/components/ui/useGlide';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { question, revision } from '@/features/subjects/examQuestions';
import { working } from '@/features/subjects/working';
import { practiceKey } from '@/features/subjects/drill';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { topics, type Formula } from '@/features/subjects/formulas';
import {
  ArrowLeft,
  ArrowRight,
  Calculator,
  X,
  Eye,
  EyeOff,
  History,
  Layers,
  Maximize2,
  Minimize2,
  RotateCcw,
  Search,
  Star,
} from 'lucide-react';
import './FormulaBook.css';

export const Equation = memo(function Equation({ tex }: { tex: string }) {
  return (
    <div
      className="bp-equation"
      tabIndex={0}
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(tex, { displayMode: true, trust: false }),
      }}
    />
  );
});
const catalog = Object.entries(topics).flatMap(([group, items]) => items.map((item) => ({ group, item })));
function read(key: string) {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
    if (Array.isArray(list)) return list.filter((name): name is string => typeof name === 'string');
  } catch {
    /* Allow temporary use if storage is disabled. */
  }
  return [];
}

function Example({ item }: { item: Formula }) {
  const defaults = item.example.map(String);
  const [values, setValues] = useState(defaults);
  const unchanged = values.every((v, i) => v === defaults[i]);
  const answer = values.some((v) => !v.trim()) ? null : item.solution(values.map(Number));
  return (
    <div className="bp-solution">
      <div className="exam-question">
        <strong>Question</strong>
        <p>{question(item, values)}</p>
      </div>
      <p>{item.condition}</p>
      <p className="text-xs">Change the numbers below to recalculate each step.</p>
      <div className="flex items-center justify-between gap-2">
        <h4 className="inline-flex items-center gap-2 font-semibold text-ink">
          <Calculator size={15} />
          {unchanged ? 'Solved example' : 'Your calculation'}
        </h4>
        <button
          type="button"
          disabled={unchanged}
          className="lab-tab disabled:opacity-50"
          onClick={() => setValues(defaults)}
        >
          <RotateCcw size={14} />
          Reset
        </button>
      </div>
      <div className="bp-formula-values">
        {item.inputs.map(({ name, meaning, tex }, i) => (
          <label key={name}>
            <span className="inline-flex items-baseline gap-1.5">
              <span
                className="text-accent"
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(tex, { trust: false }),
                }}
              />
              {meaning}
            </span>
            <input
              type="number"
              step="any"
              value={values[i]}
              onChange={(event) => setValues(values.map((v, j) => (i === j ? event.target.value : v)))}
              className="lab-control w-full font-mono"
            />
          </label>
        ))}
      </div>
      <div className="rounded-lg bg-accent/5 p-2 text-center text-ink" aria-live="polite">
        {answer ? (
          <>
            <ol className="worked-steps">
              {working(item, values.map(Number)).map((step, i) => (
                <li key={i}>
                  <strong>{i + 1}</strong>
                  {step}
                </li>
              ))}
            </ol>
            <strong className="text-accent">Answer</strong>
            <Equation tex={answer} />
          </>
        ) : (
          <p className="text-warning">Check each value against the conditions above.</p>
        )}
      </div>
    </div>
  );
}

type View = 'Read' | 'Recall' | 'Cards';
const modes = [
  { name: 'Read', icon: Eye },
  { name: 'Recall', icon: EyeOff },
  { name: 'Cards', icon: Layers },
] as const;
export function FormulaBook({ id }: { id: string }) {
  const starKey = practiceKey(id, 'formulas'),
    recentKey = 'bp.formulaRecent.' + id;
  const [selected, select] = useState<Formula | null>(null);
  const wide = useMediaQuery('(min-width: 768px)');
  const anchor = useRef<HTMLButtonElement>(null);
  const dropdown = useRef<HTMLDivElement>(null);
  const solution = useRef<HTMLDialogElement>(null);
  const [practice, setPractice] = useState<number | null>(null);
  useEffect(() => {
    if ((!wide && selected) || practice !== null) solution.current?.showModal();
  }, [selected, practice, wide]);

  // Anchor to the actual formula, including in the full-screen reader.
  useLayoutEffect(() => {
    const trigger = anchor.current;
    const panel = dropdown.current;
    if (!wide || !selected || !trigger || !panel) return;
    function position() {
      if (!panel || !trigger) return;
      const rect = trigger.getBoundingClientRect();
      const available = innerHeight - rect.bottom - 20;
      const above = available < 290 && rect.top > innerHeight / 2;
      panel.dataset.above = String(above);
      panel.style.maxHeight = Math.min(540, Math.max(216, above ? rect.top - 76 : available)) + 'px';
    }
    position();
    const close = (event: PointerEvent | FocusEvent) => {
      if (event.target instanceof Node && !panel.contains(event.target) && !trigger.contains(event.target))
        select(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        select(null);
        trigger.focus({ preventScroll: true });
      }
    };
    document.addEventListener('pointerdown', close, true);
    document.addEventListener('focusin', close, true);
    document.addEventListener('keydown', escape, true);
    window.addEventListener('resize', position);
    return () => {
      document.removeEventListener('pointerdown', close, true);
      document.removeEventListener('focusin', close, true);
      document.removeEventListener('keydown', escape, true);
      window.removeEventListener('resize', position);
    };
  }, [wide, selected]);
  const [stars, setStars] = useState(() => read(starKey));
  const [recent, setRecent] = useState(() => read(recentKey));
  const [error, setError] = useState('');
  const [topic, setTopic] = useState('Percentages');
  const [search, setSearch] = useState('');
  const [mode, setMode] = useState<View>('Read');
  const strip = useGlide<HTMLDivElement>(mode);
  const [shown, setShown] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const [full, setFull] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sync = () => {
      setStars(read(starKey));
      setRecent(read(recentKey));
    };
    sync();
    window.addEventListener('storage', sync);
    window.addEventListener('bp-study-restore', sync);
    return () => {
      window.removeEventListener('storage', sync);
      window.removeEventListener('bp-study-restore', sync);
    };
  }, [starKey, recentKey]);
  useEffect(() => {
    if (full) dialog.current?.showModal();
  }, [full]);

  const term = search.toLowerCase().trim();
  const matches = catalog.filter(({ group, item }) => {
    if (term)
      return [group, item.label, item.explanation, ...item.inputs.flatMap((i) => [i.meaning, i.short])]
        .join(' ')
        .toLowerCase()
        .includes(term);
    if (topic === 'Saved') return stars.includes(item.label);
    if (topic === 'Recent') return recent.includes(item.label);
    return topic === 'All' || topic === group;
  });
  if (!term && topic === 'Recent')
    matches.sort((a, b) => recent.indexOf(a.item.label) - recent.indexOf(b.item.label));
  const cards = mode === 'Cards';
  const size = cards ? 1 : 12;
  const pages = Math.ceil(matches.length / size);
  const index = Math.max(0, Math.min(page, pages - 1));
  const visible = matches.slice(index * size, (index + 1) * size);
  function reset() {
    setPage(0);
    setShown([]);
  }
  function filter(value: string) {
    setSearch('');
    setTopic(value);
    reset();
  }
  function move(delta: number) {
    if (index + delta < 0 || index + delta >= pages) return;
    setPage(index + delta);
    setShown([]);
    top.current?.scrollIntoView?.({ block: 'nearest' });
  }
  function save(key: string, value: string[]) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      window.dispatchEvent(new Event('bp-study-change'));
      setError('');
    } catch {
      setError('Browser storage is unavailable. These changes will last until you leave this page.');
    }
  }
  function bookmark(name: string) {
    const next = stars.includes(name) ? stars.filter((s) => s !== name) : [...stars, name];
    setStars(next);
    save(starKey, next);
  }
  function view(name: string) {
    if (topic === 'Recent' && !term) return;
    const next = [name, ...recent.filter((s) => s !== name)].slice(0, 20);
    setRecent(next);
    save(recentKey, next);
  }
  function reveal(name: string) {
    if (shown.includes(name)) setShown(shown.filter((s) => s !== name));
    else {
      setShown([...shown, name]);
      view(name);
    }
  }
  const pager = (
    <div className="flex items-center justify-center gap-3">
      <button
        type="button"
        className="lab-control disabled:opacity-40"
        disabled={!index}
        onClick={() => move(-1)}
        aria-label="Previous formulas"
      >
        <ArrowLeft size={16} />
      </button>
      <span className="font-mono text-sm text-muted" aria-live="polite">
        {index + 1} / {pages}
      </span>
      <button
        type="button"
        className="lab-control disabled:opacity-40"
        disabled={index + 1 >= pages}
        onClick={() => move(1)}
        aria-label="Next formulas"
      >
        <ArrowRight size={16} />
      </button>
    </div>
  );
  const content = (
    <section
      aria-label="Formula library"
      className="bp-formula-book space-y-3"
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).matches('input, select, .bp-equation')) return;
        if (event.key === 'ArrowLeft') move(-1);
        if (event.key === 'ArrowRight') move(1);
      }}
    >
      <div className="bp-formula-tools" ref={top}>
        <button className="lab-control" type="button" onClick={() => setPractice(0)}>
          Bank exam practice
        </button>
        <div className="relative min-w-0 flex-[2_1_15rem]">
          <Search
            size={16}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            aria-label="Search all formulas"
            placeholder={'Search ' + catalog.length + ' formulas'}
            className="lab-control w-full"
            style={{ paddingLeft: '2.2rem' }}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              reset();
            }}
          />
        </div>
        <select
          className="lab-control min-w-0 flex-[1_1_11rem]"
          aria-label="Formula topic"
          value={term ? 'All' : topic}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="All">All topics</option>
          <option value="Saved">Saved ({stars.length})</option>
          <option value="Recent">Recently viewed</option>
          {Object.keys(topics).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <button
          type="button"
          className="lab-control"
          aria-pressed={!term && topic === 'Saved'}
          onClick={() => filter(!term && topic === 'Saved' ? 'All' : 'Saved')}
        >
          <Star size={15} /> Saved
        </button>
        <button
          type="button"
          className="lab-control"
          aria-pressed={!term && topic === 'Recent'}
          onClick={() => filter(!term && topic === 'Recent' ? 'All' : 'Recent')}
        >
          <History size={15} /> Recent
        </button>
        <button
          type="button"
          className="lab-control"
          onClick={() => setFull(!full)}
          aria-label={full ? 'Exit full-screen reading' : 'Full-screen reading'}
        >
          {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
        </button>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          ref={strip}
          data-tab-strip
          className="inline-flex max-w-full overflow-x-auto items-center rounded-xl bg-surface-2 p-1 [&>button]:shrink-0 no-scrollbar"
          aria-label="Reading mode"
          role="group"
        >
          {modes.map(({ name, icon: Icon }) => (
            <button
              type="button"
              key={name}
              className="lab-tab"
              aria-pressed={mode === name}
              onClick={() => {
                setMode(name);
                reset();
              }}
            >
              <Icon size={15} />
              {name}
            </button>
          ))}
        </div>
        {pages > 1 ? (
          pager
        ) : (
          <span className="text-xs text-muted">
            {matches.length} {matches.length === 1 ? 'formula' : 'formulas'}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-warning">
          {error}
        </p>
      )}
      <div className={cards ? 'bp-flash-formula' : 'formula-grid items-start'}>
        {visible.map(({ item, group }) => {
          const { label } = item;
          const saved = stars.includes(label);
          const visible = mode === 'Read' || shown.includes(label);
          return (
            <article key={label} className="bp-formula">
              <div className="flex items-start justify-between gap-1.5">
                <div className="min-w-0">
                  <div className="mb-1 text-xs font-medium text-accent">{group}</div>
                  <h3 className="font-semibold text-ink">{label}</h3>
                </div>
                <button
                  type="button"
                  className="bp-star"
                  aria-label={'Save ' + label}
                  aria-pressed={saved}
                  onClick={() => bookmark(label)}
                >
                  <Star size={18} fill={saved ? 'currentColor' : 'none'} />
                </button>
              </div>
              {visible ? (
                <>
                  <div className="bp-equation-stage">
                    <Equation tex={item.tex} />
                  </div>
                  <div className="symbol-key">
                    {item.inputs.map((v) => (
                      <span key={v.name}>
                        <b>{v.short}</b> = {v.meaning}
                      </span>
                    ))}
                  </div>
                  <p className="text-[13px] leading-relaxed text-muted">{item.explanation}</p>
                  <button
                    type="button"
                    ref={selected === item ? anchor : undefined}
                    aria-haspopup={wide ? undefined : 'dialog'}
                    aria-expanded={wide ? selected === item : undefined}
                    aria-controls={wide && selected === item ? 'formula-example' : undefined}
                    onClick={() => {
                      view(label);
                      select(selected === item ? null : item);
                    }}
                    className="open-solution"
                  >
                    Step-by-step example &amp; calculator <ArrowRight size={15} />
                  </button>
                  {wide && selected === item && (
                    <div
                      id="formula-example"
                      role="region"
                      aria-label={item.label + ' example'}
                      className="formula-dropdown"
                      ref={dropdown}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <div className="sheet-body">
                        <header>
                          <h3>{item.label}</h3>
                          <button
                            type="button"
                            className="lab-control"
                            aria-label="Close solution"
                            onClick={() => {
                              anchor.current?.focus({ preventScroll: true });
                              select(null);
                            }}
                          >
                            <X size={16} />
                          </button>
                        </header>
                        <Example item={item} />
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="bp-equation-stage">
                  <button type="button" className="lab-action" onClick={() => reveal(label)}>
                    <Eye size={16} /> Reveal formula
                  </button>
                </div>
              )}
              {visible && mode !== 'Read' && (
                <button type="button" className="lab-tab mt-2" onClick={() => reveal(label)}>
                  <EyeOff size={15} /> Hide formula
                </button>
              )}
            </article>
          );
        })}
      </div>
      {!matches.length && (
        <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
          {term
            ? 'No matching formulas. Try another topic or name.'
            : topic === 'Recent'
              ? 'Open an example or reveal a formula to add it here.'
              : 'Star a formula to save it here.'}
        </p>
      )}
      {pages > 1 && !cards && pager}
      {((selected && !wide) || practice !== null) && (
        <dialog
          aria-label={selected?.label ?? 'Bank exam practice'}
          className="solution-sheet"
          ref={solution}
          onClose={() => {
            select(null);
            setPractice(null);
          }}
          onKeyDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (e.target === e.currentTarget) solution.current?.close();
          }}
        >
          <div className="sheet-body">
            <header>
              <h3>{selected?.label ?? 'Bank exam practice'}</h3>
              <button
                type="button"
                aria-label="Close solution"
                className="lab-control"
                onClick={() => solution.current?.close()}
              >
                <X size={17} />
              </button>
            </header>
            {selected && (
              <>
                <Equation tex={selected.tex} />
                <Example item={selected} />
              </>
            )}
            {practice !== null && (
              <div key={practice} className="practice-reader">
                <div className="text-xs font-semibold text-accent">
                  {practice + 1} / {revision.length} · {revision[practice][0]}
                </div>
                <p className="exam-question">{revision[practice][1]}</p>
                <details>
                  <summary>Show working</summary>
                  <p>{revision[practice][2]}</p>
                  <strong>{revision[practice][3]}</strong>
                </details>
                <div className="flex justify-between">
                  <button
                    type="button"
                    className="lab-control"
                    disabled={!practice}
                    onClick={() => setPractice(practice - 1)}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="lab-action"
                    onClick={() => setPractice((practice + 1) % revision.length)}
                  >
                    {practice === revision.length - 1 ? 'Restart' : 'Next question'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </dialog>
      )}
    </section>
  );
  return (
    <>
      {!full && content}
      {full && (
        <dialog
          ref={dialog}
          className="bp-formula-reader"
          aria-label="Full-screen reading"
          onClose={() => setFull(false)}
        >
          {content}
        </dialog>
      )}
    </>
  );
}
