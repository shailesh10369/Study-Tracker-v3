import { Picker } from '@/components/ui/Picker'
import { useState, type FormEvent } from 'react';
import { Check, Upload } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { categories, importCards, validSource, type Book, type Card } from './notebooks';

const vocabFields = {
  explanation: 'Simple English explanation',
  hinglish: 'Hinglish explanation',
  example: 'Example sentence',
  synonyms: 'Synonyms',
  antonyms: 'Antonyms',
};
export function CardDetails({ card }: { card: Card }) {
  return (
    <div className="nb-answer">
      <p>{card.detail}</p>
      {Object.entries(vocabFields).map(([key, label]) => {
        const value = card[key as keyof typeof vocabFields];
        return value ? (
          <div key={key}>
            <h4>{label}</h4>
            <p>{value}</p>
          </div>
        ) : null;
      })}
      {card.url && validSource(card.url) && (
        <a href={card.url} target="_blank" rel="noopener noreferrer" className="text-accent underline">
          Source · {new URL(card.url).hostname}
        </a>
      )}
    </div>
  );
}
export function CardEditor({
  card,
  book,
  close,
  save,
}: {
  card: Card;
  book: Book;
  close: () => void;
  save: (value: Card) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');
  const news = book === 'awareness';
  const words = book === 'vocabulary';
  const front = words ? 'Word' : news ? 'Title or question' : 'Original sentence or error';
  const back = words ? 'Meaning' : news ? 'Notes or answer' : 'Correction and rule';
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = new FormData(e.currentTarget);
    const read = (key: string) => String(data.get(key) ?? '').trim();
    const title = read('title'),
      detail = read('detail'),
      url = read('url');
    if (!title || !detail) {
      setIssue('Enter both the prompt and its answer.');
      return;
    }
    if (url && !validSource(url)) {
      setIssue('Use a complete http or https link.');
      return;
    }
    const extra = words
      ? Object.fromEntries(Object.keys(vocabFields).map((k) => [k, read(k)]))
      : news
        ? { category: read('category'), url, important: data.has('important'), read: data.has('read') }
        : {};
    setBusy(true);
    const ok = await save({
      ...card,
      ...extra,
      title,
      detail,
      date: read('date'),
      due: read('due'),
      bookmarked: data.has('bookmarked'),
    });
    if (ok) close();
    else {
      setIssue('Could not save to this device. Check browser storage.');
      setBusy(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="nb-dialog">
        <DialogHeader>
          <DialogTitle>
            {card.title ? 'Edit' : 'New'} {words ? 'word' : news ? 'reading note' : 'grammar correction'}
          </DialogTitle>
          <DialogDescription>
            Use the first field as the prompt for revision. You can change the next review date.
          </DialogDescription>
        </DialogHeader>
        <form className="nb-book" onSubmit={submit}>
          {news && (
            <label>
              Category
              <select className="field" name="category" defaultValue={card.category}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            {front}
            <input className="field" required maxLength={500} name="title" defaultValue={card.title} />
          </label>
          <label>
            {back}
            <textarea
              className="field"
              rows={news ? 5 : 3}
              maxLength={8000}
              required
              name="detail"
              defaultValue={card.detail}
            />
          </label>
          {words && (
            <div className="nb-fields">
              {Object.entries(vocabFields).map(([name, label]) => (
                <label key={name} className={name === 'example' ? 'nb-double' : ''}>
                  {label}
                  <input
                    className="field"
                    maxLength={1000}
                    name={name}
                    defaultValue={card[name as keyof typeof vocabFields]}
                  />
                </label>
              ))}
            </div>
          )}
          {news && (
            <label>
              Source link
              <input
                type="url"
                name="url"
                className="field"
                maxLength={2048}
                placeholder="https://"
                defaultValue={card.url}
              />
            </label>
          )}
          <div className="nb-fields">
            <label>
              Date
              <Picker className="field" type="date" name="date" defaultValue={card.date} required />
            </label>
            <label>
              Next review
              <Picker className="field" type="date" name="due" defaultValue={card.due} required />
            </label>
          </div>
          <div className="flex flex-wrap gap-x-5">
            <label className="nb-check">
              <input type="checkbox" name="bookmarked" defaultChecked={card.bookmarked} /> Bookmark
            </label>
            {news && (
              <>
                <label className="nb-check">
                  <input type="checkbox" name="important" defaultChecked={card.important} /> Important
                </label>
                <label className="nb-check">
                  <input type="checkbox" name="read" defaultChecked={card.read} /> Read
                </label>
              </>
            )}
          </div>
          {issue && (
            <p role="alert" className="text-danger">
              {issue}
            </p>
          )}
          <button disabled={busy} className="lab-action">
            <Check size={16} /> Save {words ? 'word' : news ? 'note' : 'correction'}
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ImportDialog({
  book,
  rows,
  close,
  save,
}: {
  book: 'vocabulary' | 'awareness';
  rows: Card[];
  close: () => void;
  save: (card: Card) => Promise<boolean>;
}) {
  const [raw, setRaw] = useState('');
  const [category, setCategory] = useState(categories[0]);
  const [issue, setIssue] = useState('');
  const [preview, setPreview] = useState<ReturnType<typeof importCards>>();
  const [busy, setBusy] = useState(false);
  const csv = book === 'vocabulary';
  function update(value: string) {
    setRaw(value);
    setPreview(undefined);
    setIssue('');
  }
  function parse() {
    try {
      setPreview(importCards(raw, book, rows, category));
      setIssue('');
    } catch (error) {
      setIssue(error instanceof Error ? error.message : 'Could not read this data.');
    }
  }
  async function submit() {
    if (busy || !preview) return;
    setBusy(true);
    let done = 0;
    for (const card of preview.cards) {
      if (!(await save(card))) {
        setPreview(undefined);
        setBusy(false);
        setIssue(
          'Saved ' +
            done +
            ' entries before a storage error. Check available space and preview again to skip saved entries.',
        );
        return;
      }
      done++;
    }
    close();
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent className="nb-dialog">
        <DialogHeader>
          <DialogTitle>Import {csv ? 'vocabulary CSV' : 'reading notes'}</DialogTitle>
          <DialogDescription>
            {csv
              ? 'Use a UTF-8 CSV with Word and Meaning columns. Optional columns include Explanation, Hinglish, Example, Synonyms and Antonyms.'
              : 'Use one fact per line. Separate question and answer with a vertical bar (|) to create a flashcard.'}
          </DialogDescription>
        </DialogHeader>
        <div className="nb-book">
          {!csv && (
            <label>
              Category
              <select
                disabled={busy}
                className="field"
                value={category}
                onChange={(e) => {
                  setCategory(e.target.value);
                  setPreview(undefined);
                }}
              >
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          )}
          <label>
            Upload a file or paste below
            <input
              type="file"
              disabled={busy}
              accept={csv ? '.csv,text/csv' : '.txt,text/plain'}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                update('');
                if (file.size > 1000000) {
                  setIssue('Choose a file under 1 MB.');
                  return;
                }
                try {
                  update(await file.text());
                } catch {
                  setIssue('File could not be read. Try pasting the text instead.');
                }
              }}
            />
          </label>
          <textarea
            className="field"
            rows={6}
            disabled={busy}
            maxLength={1000000}
            aria-label="Import text"
            value={raw}
            placeholder={csv ? 'Word,Meaning,Example' : 'Question | Answer'}
            onChange={(e) => update(e.target.value)}
          />
          {preview && (
            <div>
              <p>
                {preview.cards.length} new · {preview.skipped} duplicates skipped
              </p>
              {preview.cards.slice(0, 3).map((c) => (
                <p key={c.id} className="nb-hint truncate">
                  {c.title} · {c.detail}
                </p>
              ))}
            </div>
          )}
          {issue && (
            <p role="alert" className="text-danger">
              {issue}
            </p>
          )}
          {preview ? (
            <button disabled={busy || !preview.cards.length} onClick={submit} className="lab-action">
              <Upload size={16} />
              {busy ? 'Importing…' : 'Import ' + preview.cards.length + ' entries'}
            </button>
          ) : (
            <button disabled={!raw.trim()} onClick={parse} className="lab-action">
              Preview import
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
