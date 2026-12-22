import { memo, useState } from 'react';
import { Search, Eye, EyeOff, ChevronLeft, ChevronRight } from 'lucide-react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import {
  FRACTIONS,
  conversions,
  convert,
  denominatorFamily,
  explainRatio,
} from '@/features/subjects/calculationSheet';
import './fractions.css';

// Only pass validated numbers or the converter's formatted results to KaTeX.
function tex(value: string) {
  const [n, d] = value
    .trim()
    .replace('≈ ', '')
    .replace('−', '-')
    .replace(',', '.')
    .replace('%', '\\%')
    .split('/');
  return d ? '\\dfrac{' + n + '}{' + d + '}' : n;
}
function relation(value: string) {
  return value.startsWith('≈') ? '\\approx' : '=';
}
const MathText = memo(function MathText({ value }: { value: string }) {
  return (
    <span
      className="math-expression"
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(value, {
          trust: false,
          throwOnError: false,
        }),
      }}
    />
  );
});
function calculation(index: number, left: string, right: string) {
  const a = tex(left),
    b = tex(right);
  const base = a.startsWith('-') ? '(' + a + ')' : a;
  const change = b.startsWith('-') ? '(' + b + ')' : b;
  return [
    '\\dfrac{' + a + '}{' + b + '}\\times 100\\%',
    '\\dfrac{' + a + '}{100}',
    a + '\\times 100\\%',
    base + '\\times \\dfrac{' + b + '}{100}',
    base + '\\times \\left(1+\\dfrac{' + b + '}{100}\\right)',
    base + '\\times \\left(1-\\dfrac{' + b + '}{100}\\right)',
    '\\dfrac{' + change + '-' + base + '}{' + a + '}\\times 100\\%',
  ][index];
}
const formulas = [
  'Divide the numerator by the denominator, then multiply the decimal by 100 to get the percentage.',
  'Write the percentage over 100 and simplify.',
  'Multiply the decimal by 100.',
  'Multiply the number by the percentage, then divide by 100.',
  'Add the increase as a fraction of the starting value.',
  'Subtract the decrease as a fraction of the starting value.',
  'Divide the change by the starting value, then multiply by 100.',
];
const multiples = ['2/3', '3/4', '2/5', '3/5', '4/5', '5/6', '3/8', '5/8', '7/8', '3/10', '7/10', '9/10'];
export default function FractionTools() {
  const [page, go] = useState(0);
  const [detail, toggle] = useState(false);
  const [search, setSearch] = useState('');
  const [index, setIndex] = useState(0);
  const [left, setLeft] = useState<string>(conversions[0][3]);
  const [right, setRight] = useState<string>(conversions[0][4]);
  const [, first, second] = conversions[index];
  const result = convert(index, left, right);
  const [family, choose] = useState(0);
  const [recall, practice] = useState(false);
  const [revealed, reveal] = useState<string[]>([]);
  const ratio = index === 0 ? explainRatio(left, right) : null;
  const query = search.trim().replace(/\s/g, '');
  const rows = (family ? denominatorFamily(family) : FRACTIONS).filter((r) =>
    Object.values(r).some((v) => v.includes(query)),
  );
  const start = page * 20;
  return (
    <div className="fraction-lab space-y-3">
      {!recall && (
        <div className="conversion-card">
          <div className="conversion-inputs">
            <label>
              Convert
              <select
                aria-label="Conversion"
                className="lab-control"
                value={index}
                onChange={(e) => {
                  const i = +e.target.value;
                  setIndex(i);
                  setLeft(conversions[i][3]);
                  setRight(conversions[i][4]);
                }}
              >
                {conversions.map(([label], i) => (
                  <option key={i} value={i}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {first}
              <input
                aria-label={first}
                className="lab-control"
                inputMode="decimal"
                maxLength={18}
                value={left}
                onChange={(e) => setLeft(e.target.value)}
              />
            </label>
            {second && (
              <label>
                {second}
                <input
                  aria-label={second}
                  className="lab-control"
                  inputMode="decimal"
                  maxLength={18}
                  value={right}
                  onChange={(e) => setRight(e.target.value)}
                />
              </label>
            )}
          </div>
          <div className="conversion-proof">
            <output aria-label="Conversion result" className="fraction-output">
              {result ? (
                <>
                  <MathText value={calculation(index, left, right)} />
                  <span className="math-answer">
                    <MathText value={relation(result) + ' ' + tex(result)} />
                  </span>
                </>
              ) : (
                <span className="text-sm text-danger">
                  Enter valid values
                  {index === 0 ? ' and a nonzero denominator' : index === 6 ? ' and a positive start' : ''}.
                </span>
              )}
            </output>
            {result && (
              <details>
                <summary>How it works</summary>
                <p>{formulas[index]}</p>
                {ratio && (
                  <MathText
                    value={tex(ratio.simple) + ' ' + relation(ratio.decimal) + ' ' + tex(ratio.decimal)}
                  />
                )}
              </details>
            )}
          </div>
        </div>
      )}
      <div className="fraction-tools">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2" size={16} />
          <input
            aria-label="Search conversions"
            type="search"
            className="lab-control w-full !pl-9"
            value={search}
            placeholder="Search conversions"
            onChange={(e) => {
              go(0);
              setSearch(e.target.value);
            }}
          />
        </label>
        <select
          className="lab-control"
          aria-label="Denominator family"
          value={family}
          onChange={(e) => {
            choose(+e.target.value);
            go(0);
            setSearch('');
            reveal([]);
          }}
        >
          <option value={0}>Common fractions</option>
          {Array.from({ length: 19 }, (_, i) => (
            <option key={i} value={i + 2}>
              Denominator {i + 2}
            </option>
          ))}
        </select>
        <button className="lab-control" aria-pressed={detail} onClick={() => toggle(!detail)}>
          {detail ? 'Percentages only' : 'Decimals & reciprocals'}
        </button>
        <button
          className="lab-control inline-flex items-center gap-2"
          aria-pressed={recall}
          onClick={() => {
            practice(!recall);
            reveal([]);
          }}
        >
          {recall ? <Eye size={16} /> : <EyeOff size={16} />}
          {recall ? 'Show all' : 'Test yourself'}
        </button>
      </div>
      {!recall && !query && !family && (
        <section aria-label="Handy multiples">
          <h3 className="mb-2 text-sm font-semibold">Handy multiples</h3>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(118px,1fr))] gap-2">
            {multiples.map((fraction) => {
              const [a, b] = fraction.split('/');
              const exact = (+a * 100) / +b;
              const rounded = Number(exact.toFixed(2));
              return (
                <button
                  key={fraction}
                  type="button"
                  aria-pressed={index === 0 && left === a && right === b}
                  className="focus-ring flex items-center justify-center gap-2 rounded-xl border border-line bg-surface-2/40 px-2 py-3 text-sm tabular-nums transition-colors hover:border-accent/60 aria-pressed:border-accent aria-pressed:bg-accent/10"
                  onClick={(event) => {
                    setIndex(0);
                    setLeft(a);
                    setRight(b);
                    const card = event.currentTarget
                      .closest('.fraction-lab')
                      ?.querySelector('.conversion-card');
                    if (card && card.getBoundingClientRect().top < 75)
                      card.scrollIntoView({ block: 'center' });
                  }}
                >
                  <MathText value={tex(fraction)} />
                  <span className="font-semibold text-accent">
                    {exact === rounded ? '' : '≈'}
                    {rounded}%
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}
      <div className="fraction-pager">
        <span>
          <strong className="text-ink mr-2">Fraction equivalents</strong>
          {recall ? 'Tap a fraction to reveal its percentage.' : 'Select a fraction to work it out.'}
        </span>
        <div>
          <button aria-label="Previous" disabled={!page} onClick={() => go(page - 1)}>
            <ChevronLeft size={16} />
          </button>
          <span>
            {rows.length ? start + 1 : 0}–{Math.min(rows.length, start + 20)} of {rows.length}
          </span>
          <button aria-label="Next" disabled={start + 20 >= rows.length} onClick={() => go(page + 1)}>
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      {rows.length ? (
        <div
          key={page}
          className={'ratio-columns ' + (detail ? 'ratio-detail' : '')}
          aria-label="Fraction equivalents"
          role="region"
        >
          {rows.slice(start, start + 20).map((r) => {
            const [num, den] = r.fraction.split('/');
            const visible = !recall || revealed.includes(r.fraction);
            return (
              <button
                type="button"
                className="ratio-fact"
                key={r.fraction}
                aria-label={r.fraction + (visible ? ' ' + r.percent : ' reveal percentage')}
                aria-pressed={recall ? visible : index === 0 && left === num && right === den}
                onClick={(event) => {
                  if (recall) {
                    reveal((prev) =>
                      visible ? prev.filter((x) => x !== r.fraction) : [...prev, r.fraction],
                    );
                    return;
                  }
                  setIndex(0);
                  setLeft(num);
                  setRight(den);
                  const card = event.currentTarget
                    .closest('.fraction-lab')
                    ?.querySelector('.conversion-card');
                  if (card && card.getBoundingClientRect().top < 80) card.scrollIntoView({ block: 'center' });
                }}
              >
                <MathText value={tex(r.fraction)} />
                <MathText value={visible ? relation(r.percent) : '='} />
                <span className="math-answer">
                  <MathText value={visible ? tex(r.percent) : '?'} />
                </span>
                {detail && visible && (
                  <small>
                    <span>
                      Decimal{' '}
                      <MathText value={(r.decimal.startsWith('≈') ? '\\approx ' : '') + tex(r.decimal)} />
                    </span>
                    <span>
                      Reciprocal <MathText value={tex(r.reciprocal)} />
                    </span>
                  </small>
                )}
              </button>
            );
          })}
        </div>
      ) : (
        <p className="p-6 text-center text-muted">No matching conversions.</p>
      )}
      {!!rows.length && !recall && (
        <p className="text-xs text-muted">≈ means rounded to six decimal places.</p>
      )}
    </div>
  );
}
