import { useGlide } from '@/components/ui/useGlide';
import { useMemo, useState, type KeyboardEvent } from 'react';
import { ArrowUpRight, Dices, Eye, EyeOff, ListChecks, Shuffle, Star } from 'lucide-react';
import { persistPreferences, readPreferences, type DrillConfig } from '@/features/subjects/drill';
import { RevisionFrame } from './RevisionFrame';

type ToolProps = { id: string; open: (c: Partial<DrillConfig>) => void };
const span = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const presets = [
  [2, 10],
  [11, 20],
  [21, 30],
  [31, 40],
  [41, 50],
];
function pairSelector(lo: number, hi: number, max: number, onChange: (a: number, b: number) => void) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-muted">
      <select
        className="lab-control"
        aria-label="First value"
        value={lo}
        onChange={(e) => onChange(+e.target.value, Math.max(+e.target.value, hi))}
      >
        {span(1, max).map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
      to
      <select
        className="lab-control"
        aria-label="Last value"
        value={hi}
        onChange={(e) => onChange(Math.min(+e.target.value, lo), +e.target.value)}
      >
        {span(1, max).map((n) => (
          <option key={n}>{n}</option>
        ))}
      </select>
    </span>
  );
}
function locate(e: KeyboardEvent<HTMLButtonElement>) {
  const cell = e.currentTarget.closest('td')!;
  const row = cell.parentElement as HTMLTableRowElement;
  const table = row.parentElement as HTMLTableSectionElement;
  let y = row.sectionRowIndex,
    x = cell.cellIndex;
  switch (e.key) {
    case 'ArrowUp':
      y--;
      break;
    case 'ArrowDown':
      y++;
      break;
    case 'ArrowLeft':
      x--;
      break;
    case 'ArrowRight':
      x++;
      break;
    case 'Home':
      x = 1;
      break;
    case 'End':
      x = row.cells.length - 1;
      break;
    default:
      return;
  }
  e.preventDefault();
  let button = table.rows[y]?.cells[x]?.querySelector('button');
  if (!button && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))
    button = table.rows[y]?.cells[x + (e.key === 'ArrowRight' ? 1 : -1)]?.querySelector('button');
  if (!button && e.key === 'End') button = row.cells[x - 1]?.querySelector('button');
  if (!button) return;
  button.focus({ preventScroll: true });
  button.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
type Mask = 'none' | 'all' | 'random';
const blank = () => new Set<number>();
export function Tables({ id, open }: ToolProps) {
  const [prefs] = useState(() => readPreferences(id));
  const [[lo, hi, multiplier], setRange] = useState<[number, number, number]>(prefs.matrix ?? [2, 10, 10]);
  const [custom, setCustom] = useState(!presets.some(([a, b]) => a === lo && b === hi));
  const [size, setSize] = useState(prefs.size ?? 15);
  const [selected, select] = useState<[number, number]>([Math.min(hi, Math.max(lo, 6)), 7]);
  const [focus, setFocus] = useState([lo, 1]);
  const [equations, showEquations] = useState(false);
  const [mask, setMask] = useState<Mask>('none');
  const [missing, setMissing] = useState(blank);
  const [revealed, reveal] = useState(blank);
  const columns = span(lo, hi),
    rows = span(1, multiplier);
  const [x, y] = selected;
  const bands = columns.flatMap((a) =>
    multiplier > 10
      ? [
          { a, offset: 0 },
          { a, offset: 10 },
        ]
      : [{ a, offset: 0 }],
  );
  const strip = useGlide<HTMLDivElement>(custom ? 'custom' : String(lo));
  function hide(value: Mask) {
    setMask(value);
    select([0, 0]);
    reveal(blank());
    if (value === 'random') {
      const cells = rows.flatMap((b) => columns.map((a) => 1000 * b + a));
      const hidden = new Set(cells.filter(() => Math.random() < 0.3));
      if (!hidden.size) hidden.add(cells[0]);
      setMissing(hidden);
    }
  }
  function change(a: number, b: number, m = multiplier) {
    const matrix: [number, number, number] = [a, b, m];
    setRange(matrix);
    setFocus([a, 1]);
    hide('none');
    persistPreferences(id, { matrix });
  }
  return (
    <RevisionFrame title="tables">
      <div className="math-toolbar">
        <div ref={strip} data-tab-strip className="matrix-ranges" aria-label="Table range">
          {presets.map(([a, b]) => (
            <button
              key={a}
              aria-pressed={!custom && lo === a && hi === b}
              onClick={() => {
                setCustom(false);
                change(a, b);
              }}
            >
              {a}–{b}
            </button>
          ))}
          <button aria-pressed={custom} onClick={() => setCustom(true)}>
            Custom
          </button>
        </div>
        {custom && pairSelector(lo, hi, 100, change)}
        <select
          className="lab-control"
          aria-label="Multiplier"
          value={multiplier}
          onChange={(e) => change(lo, hi, +e.target.value)}
        >
          {[10, 12, 20].map((n) => (
            <option key={n} value={n}>
              ×{n}
            </option>
          ))}
        </select>
        <select
          className="lab-control"
          aria-label="Text size"
          value={size}
          onChange={(e) => {
            setSize(+e.target.value);
            persistPreferences(id, { size: +e.target.value });
          }}
        >
          {[13, 15, 18, 21].map((n) => (
            <option key={n} value={n}>
              Aa {n}
            </option>
          ))}
        </select>
        <button
          className="lab-control"
          title="Hide products"
          aria-label="Hide products"
          aria-pressed={mask === 'all'}
          onClick={() => hide(mask === 'all' ? 'none' : 'all')}
        >
          {mask === 'all' ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
        <button
          className="lab-control"
          title="Random missing cells"
          aria-label="Random missing cells"
          aria-pressed={mask === 'random'}
          onClick={() => hide(mask === 'random' ? 'none' : 'random')}
        >
          <Dices size={16} />
        </button>
        <button
          className="lab-action ml-auto"
          onClick={() => open({ mode: 'Tables', level: 'Custom', min: lo, max: hi, multiplier })}
        >
          Practise range <ArrowUpRight size={15} />
        </button>
      </div>
      <button className="lab-control mb-3" aria-pressed={equations} onClick={() => showEquations(!equations)}>
        {equations ? 'Compact matrix' : 'Show full equations'}
      </button>
      <div className="matrix-scroll" key={lo + '-' + hi + '-' + multiplier}>
        <table
          className="lab-grid"
          aria-label="Multiplication grid"
          style={{
            fontSize: size,
            minWidth: (bands.length + 1) * (equations ? size * 9 : Math.max(42, size * 3.5)),
          }}
        >
          <thead>
            <tr>
              <th scope="col">×</th>
              {bands.map(({ a, offset }) => (
                <th key={a + '-' + offset} scope="col" data-active={a === x}>
                  {a}
                  {multiplier > 10 && (
                    <small className="block text-[10px]">
                      ×{offset + 1}–{Math.min(multiplier, offset + 10)}
                    </small>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 10).map((row) => (
              <tr key={row}>
                <th scope="row" data-active={row === y || row + 10 === y}>
                  {row}
                </th>
                {bands.map(({ a, offset }) => {
                  const b = row + offset;
                  if (b > multiplier) return <th key={a + '-pad'} aria-hidden="true" />;
                  const key = 1000 * b + a;
                  const hidden =
                    (mask === 'all' || (mask === 'random' && missing.has(key))) && !revealed.has(key);
                  return (
                    <td key={key} data-cross={a === x || b === y}>
                      <button
                        aria-pressed={x === a && y === b}
                        aria-label={a + ' times ' + b + (hidden ? '' : ' equals ' + a * b)}
                        tabIndex={a === focus[0] && b === focus[1] ? 0 : -1}
                        onFocus={() => setFocus([a, b])}
                        onKeyDown={locate}
                        onClick={() => {
                          if (hidden) reveal(new Set(revealed).add(key));
                          select([a, b]);
                        }}
                      >
                        {multiplier > 10 && !equations && (
                          <small className="block text-faint text-[10px]">×{b}</small>
                        )}
                        {equations && a + ' × ' + b + ' = '}
                        {hidden ? '·' : a * b}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="matrix-footer">
        <output aria-label="Selected equation" className="font-mono text-lg font-semibold text-accent">
          {x ? x + ' × ' + y + ' = ' + x * y : 'Select a cell'}
        </output>
        {mask === 'none' ? (
          <span>Use arrow keys to move and Enter to select.</span>
        ) : (
          <button className="lab-control" onClick={() => hide(mask)}>
            {mask === 'all' ? 'Hide again' : 'Shuffle blanks'}
          </button>
        )}
      </div>
    </RevisionFrame>
  );
}

function toggle(items: number[], n: number) {
  return items.includes(n) ? items.filter((x) => x !== n) : [...items, n];
}
function shuffled(list: number[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
export function Powers({ id, open, category }: { category: 'Squares' | 'Cubes' } & ToolProps) {
  const square = category === 'Squares';
  const max = square ? 100 : 50;
  const [[lo, hi], setRange] = useState([1, square ? 40 : 30]);
  const [reverse, setReverse] = useState(false);
  const [only, setOnly] = useState(false);
  const [difficult, setDifficult] = useState(() => readPreferences(id)[category] ?? []);
  const [hide, setHide] = useState(false);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selected, select] = useState<number[]>([]);
  const [order, setOrder] = useState<number[]>();
  const values = (order ?? span(lo, hi)).filter((n) => !only || difficult.includes(n));
  const practice = selecting ? values.filter((n) => selected.includes(n)) : values;
  return (
    <RevisionFrame title={category}>
      <div className="math-toolbar">
        {pairSelector(lo, hi, max, (a, b) => {
          setRange([a, b]);
          setOrder(undefined);
          setRevealed([]);
        })}
        <button
          className="lab-control"
          onClick={() => {
            setHide(!hide);
            setRevealed([]);
          }}
          aria-pressed={hide}
        >
          {hide ? <EyeOff size={15} /> : <Eye size={15} />} {hide ? 'Show answers' : 'Hide answers'}
        </button>
        <button
          className="lab-control"
          aria-pressed={reverse}
          onClick={() => {
            setReverse(!reverse);
            setRevealed([]);
          }}
        >
          Reverse
        </button>
        <button
          className="lab-control"
          onClick={() => {
            setOrder(order ? undefined : shuffled(span(lo, hi)));
            setRevealed([]);
          }}
        >
          <Shuffle size={15} /> {order ? 'Sort in order' : 'Shuffle'}
        </button>
        <button className="lab-control" aria-pressed={only} onClick={() => setOnly(!only)}>
          <Star size={15} /> Difficult
        </button>
        <button className="lab-control" aria-pressed={selecting} onClick={() => setSelecting(!selecting)}>
          <ListChecks size={15} /> Select
        </button>
        <button
          disabled={!practice.length}
          className="lab-action ml-auto"
          onClick={() =>
            open({
              mode: reverse ? (square ? 'Square roots' : 'Cube roots') : category,
              level: 'Custom',
              min: lo,
              max: hi,
              selected: practice,
            })
          }
        >
          Practise {practice.length}
          <ArrowUpRight size={15} />
        </button>
      </div>
      <p className="mb-3 text-sm text-muted">
        {selecting
          ? 'Pick the values to include in your drill.'
          : hide
            ? 'Tap a value to reveal its answer.'
            : 'Tap a value to hide its answer.'}{' '}
        Star difficult values to revisit.
      </p>
      {!values.length && <p className="py-8 text-center text-muted">No stars in this range.</p>}
      <div className="power-columns" role="region" tabIndex={0} aria-label={category + ' in columns of ten'}>
        {values.map((n) => {
          const value = n ** (square ? 2 : 3);
          const visible = hide === revealed.includes(n);
          const hard = difficult.includes(n);
          return (
            <div key={n} className="power-cell">
              <button
                aria-pressed={selecting ? selected.includes(n) : undefined}
                onClick={() => (selecting ? select(toggle(selected, n)) : setRevealed(toggle(revealed, n)))}
              >
                <span>{reverse ? (square ? '√' : '∛') + value : n + (square ? '²' : '³')}</span>
                <span className="text-muted">=</span>
                <strong>{visible ? (reverse ? n : value) : '?'}</strong>
              </button>
              <button
                className="text-muted"
                aria-pressed={hard}
                aria-label={'Mark ' + n + ' difficult'}
                onClick={() => {
                  const next = toggle(difficult, n);
                  setDifficult(next);
                  persistPreferences(id, { [category]: next });
                }}
              >
                <Star size={15} fill={hard ? 'currentColor' : 'none'} />
              </button>
            </div>
          );
        })}
      </div>
    </RevisionFrame>
  );
}

export function Roots({ open }: Pick<ToolProps, 'open'>) {
  const [cube, setCube] = useState(false);
  const [raw, setRaw] = useState('146');
  const n = Number(raw);
  const valid = !!raw && Number.isSafeInteger(n) && n >= 0 && n <= 1000000;
  const floor = Math.floor(Math.sqrt(n));
  const nearest = n - floor ** 2 <= (floor + 1) ** 2 - n ? floor : floor + 1;
  const exact = Number.isInteger(Math.sqrt(n));
  const values = useMemo(() => span(1, cube ? 30 : 40), [cube]);
  return (
    <RevisionFrame title="roots">
      <div className="math-toolbar">
        <button className="lab-control" aria-pressed={!cube} onClick={() => setCube(false)}>
          √ Perfect squares
        </button>
        <button className="lab-control" aria-pressed={cube} onClick={() => setCube(true)}>
          ∛ Perfect cubes
        </button>
        <button
          className="lab-action ml-auto"
          onClick={() =>
            open({ mode: cube ? 'Cube roots' : 'Square roots', level: 'Custom', min: 1, max: cube ? 30 : 40 })
          }
        >
          Practise roots <ArrowUpRight size={15} />
        </button>
      </div>
      <div className="rounded-xl border border-line bg-surface-2/40 p-4 mb-4 text-sm">
        <label className="flex flex-wrap gap-2 items-center">
          <strong>Estimate a square root</strong>
          <input
            aria-label="Radicand"
            type="number"
            min="0"
            max="1000000"
            className="lab-control w-28"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
          {valid && (
            <output className="font-mono text-lg text-accent">
              √{n} {exact ? '= ' + floor : '≈ ' + Math.sqrt(n).toFixed(4)}
            </output>
          )}
        </label>
        <p className="mt-2 text-muted">
          {valid ? (
            <>
              Nearest square{' '}
              <b className="text-ink">
                {nearest}² = {nearest ** 2}
              </b>
              .
              {exact ? (
                ' This is an exact square.'
              ) : (
                <>
                  {' '}
                  For a quick estimate near a nonzero square, divide the gap by twice its root and add the
                  signed result.
                  <span className="block mt-2 font-mono text-ink">
                    √{n} ≈ {nearest} {n > nearest ** 2 ? '+' : '−'} {Math.abs(n - nearest ** 2)} ÷{' '}
                    {2 * nearest} ≈ {(nearest + (n - nearest ** 2) / (2 * nearest)).toFixed(4)}
                  </span>
                </>
              )}
            </>
          ) : (
            'Enter a whole number from 0 to 1,000,000.'
          )}
        </p>
        {cube && (
          <p className="mt-2 text-muted">
            For perfect cubes, group digits in threes from the right. In 12,167 the left group lies between 2³
            and 3³, so start with 2. Only 3³ ends in 7 among single digits, giving ∛12167 = 23.
          </p>
        )}
      </div>
      <div className="power-columns root-columns">
        {values.map((n) => (
          <div key={n} className="power-cell justify-around p-2 font-mono">
            <span>
              {cube ? '∛' : '√'}
              {n ** (cube ? 3 : 2)}
            </span>
            <span className="text-muted">=</span>
            <b>{n}</b>
          </div>
        ))}
      </div>
    </RevisionFrame>
  );
}
