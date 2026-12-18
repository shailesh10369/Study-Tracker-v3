import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Bookmark,
  Check,
  ChevronDown,
  Clock,
  Eye,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Timer,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useToast } from '@/components/ui/useToast';
import { useStudyRecords } from '@/features/records/useStudyRecords';
import { usePreferences } from '@/features/records/usePreferences';
import { useDay, useMocks, useSubjectData } from '@/hooks/useStudyData';
import { addDaysKey, formatMonthYear, formatShortDate, getTodayKey, isWeekendKey } from '@/lib/date-utils';
import { CardDetails, CardEditor, ImportDialog } from './CardEditor';
import { categories, newCard, review, type Book, type Card } from './notebooks';
import { PracticeLog } from './PracticeLog';
import './notebooks.css';

function EnglishTools() {
  const { data: mocks } = useMocks();
  const { data } = useSubjectData();
  const { data: day } = useDay(getTodayKey());
  const english = data?.subjects.find((s) => s.slug === 'english');
  const task = english && day?.tasks.find((t) => t.subject_id === english.id && !t.is_break);
  const weekend =
    mocks
      ?.filter((m) => isWeekendKey(m.test_date))
      .flatMap((m) =>
        m.sections
          .filter((s) => /\benglish\b/i.test(s.name))
          .map((s) => ({ ...s, date: m.test_date, test: m.name })),
      )
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5) ?? [];
  return (
    <div className="nb-line nb-separator">
      <details className="min-w-0 flex-[1_1_16rem]">
        <summary>
          Weekend English results <ChevronDown size={15} />
        </summary>
        {weekend.map((s) => (
          <div className="nb-row" key={s.id}>
            <div>
              <h3>
                {s.test} · {formatShortDate(s.date)}
              </h3>
              <p className="nb-hint">
                {s.attempted_questions} attempted · {s.correct_answers} correct
                {s.attempted_questions > 0
                  ? ' · ' + Math.round((s.correct_answers * 100) / s.attempted_questions) + '% accuracy'
                  : ''}
              </p>
            </div>
            {s.score !== null && (
              <span>
                {s.score}
                {s.max_marks !== null ? ' / ' + s.max_marks : ''} marks
              </span>
            )}
          </div>
        ))}
        {!weekend.length && (
          <p className="nb-hint">Save a weekend mock with an English section to see its score here.</p>
        )}
        <Link to="/mocks" className="lab-tab text-accent">
          Open mocks
        </Link>
      </details>
      <Link className="lab-control" to={task ? '/timer?task=' + encodeURIComponent(task.id) : '/timer'}>
        <Timer size={15} />
        {task ? 'English revision timer' : 'Open focus timer'}
      </Link>
    </div>
  );
}
function English({ id }: { id: string }) {
  const [book, setBook] = useState<'grammar' | 'vocabulary'>('vocabulary');
  return (
    <section className="surface-card nb-book" aria-label="English notebook">
      <div className="flex flex-wrap items-center gap-2">
        <button className="lab-control" onClick={() => setBook('vocabulary')} aria-pressed={book === 'vocabulary'}>
          Vocabulary
        </button>
        <button className="lab-control" onClick={() => setBook('grammar')} aria-pressed={book === 'grammar'}>
          Grammar mistakes
        </button>
      </div>
      <Notebook book={book} key={book} id={id} />
      <EnglishTools />
    </section>
  );
}

function Flashcards({
  deck,
  intervals,
  close,
  save,
}: {
  deck: Card[];
  intervals: number[];
  close: () => void;
  save: (c: Card) => Promise<boolean>;
}) {
  const [i, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const current = deck[i];
  async function grade(recalled: boolean) {
    if (busy) return;
    setBusy(true);
    if (await save(review(current, recalled, intervals))) {
      setRevealed(false);
      setIndex(i + 1);
    }
    setBusy(false);
  }
  return (
    <div className="nb-flash">
      <div className="nb-line">
        <span className="nb-hint">
          {Math.min(i + 1, deck.length)} / {deck.length} cards
        </span>
        <button className="lab-tab" onClick={close} disabled={busy}>
          <X size={16} /> Close
        </button>
      </div>
      {current ? (
        <div key={current.id} className="space-y-4">
          <h3>
            {current.title === current.detail
              ? 'Recall a fact from ' + formatShortDate(current.date)
              : current.title}
          </h3>
          {revealed ? (
            <>
              <CardDetails card={current} />
              <div className="flex flex-wrap justify-center gap-2">
                {[false, true].map((recalled) => (
                  <button
                    type="button"
                    key={String(recalled)}
                    disabled={busy}
                    className={recalled ? 'lab-action' : 'lab-control'}
                    onClick={() => void grade(recalled)}
                  >
                    {recalled ? <Check size={16} /> : <RotateCcw size={16} />}
                    {recalled ? 'Remembered' : 'Again'} ·{' '}
                    {formatShortDate(review(current, recalled, intervals).due)}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <button type="button" className="lab-action" onClick={() => setRevealed(true)}>
              <Eye size={16} />
              Reveal answer
            </button>
          )}
        </div>
      ) : (
        <>
          <h3>Review complete</h3>
          <p className="nb-hint">Your next review dates are saved with the cards.</p>
          <button className="lab-action" onClick={close}>
            Back to notebook
          </button>
        </>
      )}
    </div>
  );
}

function Notebook({ id, book }: { id: string; book: Book }) {
  const { rows, save, remove, error, isLoading } = useStudyRecords<Card>(id, book);
  const { prefs } = usePreferences(id);
  const { toast } = useToast();
  const today = getTodayKey();
  const news = book === 'awareness';
  const words = book === 'vocabulary';
  const [draft, setDraft] = useState<Card>();
  const [importing, setImporting] = useState(false);
  const [deck, setDeck] = useState<Card[]>([]);
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState('All');
  const [category, setCategory] = useState('');
  const [month, setMonth] = useState('');
  const [limit, setLimit] = useState(8);
  const months = useMemo(
    () =>
      Array.from(new Set(rows.map((r) => r.date.slice(0, 7))))
        .sort()
        .reverse(),
    [rows],
  );
  const due = rows.filter((r) => r.due <= today);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows
      .filter((c) => {
        if (category && c.category !== category) return false;
        if (month && !c.date.startsWith(month)) return false;
        if (scope === 'Saved' && !c.bookmarked) return false;
        if (scope === 'Due' && c.due > today) return false;
        if (scope === 'Important' && !c.important) return false;
        if (scope === 'Unread' && c.read) return false;
        if (
          term &&
          ![c.title, c.detail, c.example, c.synonyms, c.antonyms, c.explanation, c.hinglish, c.url]
            .join(' ')
            .toLowerCase()
            .includes(term)
        )
          return false;
        return true;
      })
      .sort((a, b) => (scope === 'Due' ? a.due.localeCompare(b.due) : b.date.localeCompare(a.date)));
  }, [search, rows, scope, today, category, month]);

  function clear() {
    setLimit(8);
    setCategory('');
    setSearch('');
    setScope('All');
    setMonth('');
  }
  function errorToast() {
    toast({
      title: 'Could not save this change',
      description: 'Check available space and try again.',
      variant: 'error',
    });
  }
  async function persist(value: Card) {
    try {
      await save(value);
      return true;
    } catch {
      errorToast();
      return false;
    }
  }
  function revise(period: 'week' | 'month') {
    const selected =
      period === 'week'
        ? rows.filter((c) => c.date >= addDaysKey(today, -6) && c.date <= today)
        : rows.filter((c) => c.date.startsWith(month || today.slice(0, 7)));
    if (!selected.length) {
      toast({ title: 'No notes from this period yet.' });
      return;
    }
    setDeck(selected.sort((a, b) => a.due.localeCompare(b.due)));
  }
  if (error)
    return (
      <p role="alert" className="text-danger">
        Could not open the notebook. Check your browser storage and reload.
      </p>
    );
  if (isLoading)
    return (
      <div role="status" className="nb-hint">
        Opening notebook…
      </div>
    );
  if (deck.length)
    return <Flashcards deck={deck} intervals={prefs.intervals} close={() => setDeck([])} save={persist} />;
  return (
    <>
      <div className="nb-line">
        <div>
          <h2>{news ? 'Reading notebook' : words ? 'Vocabulary notebook' : 'Grammar corrections'}</h2>
          <p className="nb-hint">
            {rows.length} entries · {due.length} due {news && ' · ' + rows.filter((r) => r.read).length + ' read'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {book !== 'grammar' && (
            <button className="lab-control" onClick={() => setImporting(true)}>
              <Upload size={15} />
              Import {news ? 'text' : 'CSV'}
            </button>
          )}
          <button
            className="lab-action"
            onClick={() => setDraft({ ...newCard(), category: news ? category || categories[0] : undefined })}
          >
            <Plus size={16} />
            Add {news ? 'note' : words ? 'word' : 'correction'}
          </button>
        </div>
      </div>
      {draft && (
        <CardEditor
          book={book}
          card={draft}
          close={() => setDraft(undefined)}
          save={async (c) => {
            const ok = await persist(c);
            if (ok) {
              clear();
              toast({ title: 'Entry saved', variant: 'success' });
            }
            return ok;
          }}
        />
      )}
      {importing && book !== 'grammar' && (
        <ImportDialog
          rows={rows}
          book={book}
          close={() => {
            setImporting(false);
            clear();
          }}
          save={persist}
        />
      )}
      {!rows.length ? (
        <p className="nb-hint">
          {news
            ? 'Add a fact and its source to build your monthly revision folders.'
            : 'Save your first card to start spaced revision. Review dates follow the intervals in Settings.'}
        </p>
      ) : (
        <>
          <div className="nb-line nb-separator">
            <div className="flex flex-wrap gap-2">
              <button
                className="lab-control"
                onClick={() => setDeck(due.sort((a, b) => a.due.localeCompare(b.due)))}
                disabled={!due.length}
              >
                <Clock size={15} /> Review due ({due.length})
              </button>
              <button className="lab-control" disabled={!filtered.length} onClick={() => setDeck(filtered)}>
                <Layers size={15} />
                Flashcards ({filtered.length})
              </button>
            </div>
            {news && (
              <div className="flex flex-wrap gap-2">
                <button className="lab-tab" onClick={() => revise('week')}>
                  Review last 7 days
                </button>
                <button className="lab-tab" onClick={() => revise('month')}>
                  Review {formatMonthYear((month || today.slice(0, 7)) + '-01')}
                </button>
              </div>
            )}
          </div>
          <div className="nb-tools">
            <div className="relative min-w-0 flex-[2_1_12rem]">
              <Search size={16} className="pointer-events-none absolute left-3 top-3 text-muted" />
              <input
                type="search"
                aria-label="Search notebook"
                className="field"
                style={{ paddingLeft: '2.25rem' }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notebook"
              />
            </div>
            <select
              className="field"
              value={scope}
              onChange={(e) => setScope(e.target.value)}
              aria-label="Show entries"
            >
              {['All', 'Due', 'Saved', ...(news ? ['Important', 'Unread'] : [])].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            {news && (
              <>
                <select
                  className="field"
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                  aria-label="Month folder"
                >
                  <option value="">All months</option>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      {formatMonthYear(m + '-01')}
                    </option>
                  ))}
                </select>
                <select
                  className="field"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  aria-label="Filter category"
                >
                  <option value="">All categories</option>
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </>
            )}
          </div>
          <div>
            {filtered.slice(0, limit).map((card) => (
              <article className="nb-row" key={card.id}>
                <details className="min-w-0 flex-[1_1_14rem]">
                  <summary>
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{card.title}</span>
                      <span className="nb-hint">
                        {card.category && card.category + ' · '}
                        {formatShortDate(card.date)}
                        {card.important && <span className="text-warning"> · Important</span>}
                        <span className={card.due <= today ? 'text-accent' : ''}>
                          {' '}
                          · {card.due <= today ? 'Due' : 'Review'} {formatShortDate(card.due)}
                        </span>
                      </span>
                    </span>
                    <ChevronDown size={15} />
                  </summary>
                  <CardDetails card={card} />
                </details>
                <div className="flex flex-wrap gap-1">
                  {news && (
                    <button
                      className="lab-control"
                      aria-pressed={!!card.read}
                      onClick={() => void persist({ ...card, read: !card.read })}
                    >
                      {card.read ? <Check size={15} /> : <BookOpen size={15} />}
                      {card.read ? 'Read' : 'Mark read'}
                    </button>
                  )}
                  <button
                    className="lab-tab"
                    aria-label={'Bookmark ' + card.title}
                    aria-pressed={card.bookmarked}
                    onClick={() => void persist({ ...card, bookmarked: !card.bookmarked })}
                  >
                    <Bookmark size={16} fill={card.bookmarked ? 'currentColor' : 'none'} />
                  </button>
                  <button className="lab-tab" aria-label={'Edit ' + card.title} onClick={() => setDraft(card)}>
                    <Pencil size={16} />
                  </button>
                  <button
                    className="lab-tab"
                    aria-label={'Delete ' + card.title}
                    onClick={() => {
                      if (window.confirm('Remove this entry and its review schedule?'))
                        void remove(card.id).catch(errorToast);
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </article>
            ))}
            {!filtered.length && (
              <div className="nb-line">
                <p className="nb-hint">No entries match.</p>
                <button className="lab-tab" onClick={clear}>
                  Clear filters
                </button>
              </div>
            )}
            {filtered.length > limit && (
              <button className="lab-control" onClick={() => setLimit(limit + 8)}>
                Show more
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
export function SubjectNotebook({ slug, id }: { slug: string; id: string }) {
  if (slug === 'reasoning' || slug === 'data-interpretation') return <PracticeLog slug={slug} id={id} />;
  if (slug === 'english') return <English id={id} />;
  if (slug === 'general-awareness')
    return (
      <section className="surface-card nb-book" aria-label="General Awareness notebook">
        <Notebook id={id} book="awareness" />
      </section>
    );
  return null;
}
