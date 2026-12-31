// Adapted from React Bits ActivityRibbon-TS-TW. See public/REACT-BITS-LICENSE.txt.
'use client';
import { scheduleStamp, timeInSlots, type ProgressPoint } from '@/lib/scheduledProgress';
import {
  useState,
  useRef,
  useLayoutEffect,
  useId,
  useMemo,
  type CSSProperties,
  type PointerEvent,
} from 'react';

export type ActivityPoint = ProgressPoint;
export interface ActivityRibbonProps {
  data: ActivityPoint[];
  recorded?: number;
  label?: string;
  unit?: string;
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number, point: ActivityPoint) => void;
  formatValue?: (value: number) => string;
  color?: string;
  width?: number;
  height?: number;
  strokeWidth?: number;
  showGrid?: boolean;

  rounded?: boolean;
  showRange?: boolean;
  className?: string;
}
const format = new Intl.NumberFormat('en-US');
const clamp = (i: number, n: number) => Math.max(0, Math.min(n - 1, Math.round(i)));
function Readout({
  value,
  formatValue,
  instant,
}: {
  instant: boolean;
  value: number | null;
  formatValue: (n: number) => string;
}) {
  const node = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  useLayoutEffect(() => {
    const el = node.current;
    if (!el) return;
    const from = shown.current;
    if (
      instant ||
      value === null ||
      from === null ||
      value === from ||
      matchMedia('(prefers-reduced-motion: reduce)').matches ||
      document.documentElement.matches('[data-motion=Reduced],[data-motion=Off]')
    ) {
      el.textContent = value === null ? '—' : formatValue(value);
      shown.current = value;
      return;
    }
    const start = performance.now();
    const duration = Math.min(920, 95 + Math.abs(value - from) * 15);
    let frame = 0;
    const count = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / duration));
      shown.current = t === 1 ? value : from + (value - from) * t;
      el.textContent = formatValue(t === 1 ? value : Math.round(shown.current));
      if (t < 1) frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => cancelAnimationFrame(frame);
  }, [value, formatValue, instant]);
  return (
    <span className="text-[34px] leading-[40px] font-medium tracking-[-.045em] tabular-nums" ref={node} />
  );
}

const compact = new Intl.NumberFormat('en-US', {
  notation: 'compact',
  maximumFractionDigits: 2,
});
function trace(data: ActivityPoint[], rounded: boolean, slots: number) {
  const values = data.map((p) => Math.max(0, p.value));
  const top = 100;
  const last = values.length - 1;
  const y = values.map((v) => 100 - (v / top) * 100);
  const tangent = y.map((v, i) => {
    const left = v - y[i - 1],
      right = y[i + 1] - v;
    if (data[i]?.missing || data[i - 1]?.missing || data[i + 1]?.missing) return 0;
    if (i === 0) return right;
    if (i === last) return left;
    return left * right > 0 ? (2 * left * right) / (left + right) : 0;
  });
  const step = 1000 / Math.max(1, slots - 1);
  // Short handles keep the slope close to a market line and soften
  // only the turns. Equal observations and local extrema stay exact.
  const handle = 0.14;
  let d = '',
    area = '',
    segment = '',
    start = 0;
  for (let i = 0; i <= last; i++) {
    if (data[i].missing) continue;
    const v = y[i];
    if (!segment) {
      start = i * step;
      segment = `M${start} ${v}`;
    } else if (!rounded) segment += `L${i * step} ${v}`;
    else
      segment += `C${(i - 1 + handle) * step} ${y[i - 1] + tangent[i - 1] * handle} ${(i - handle) * step} ${v - tangent[i] * handle} ${i * step} ${v}`;
    if (i === last || data[i + 1].missing) {
      let end = i * step;
      if (start === end) {
        start = Math.max(0, start - 6);
        end = slots === 1 ? 1000 : Math.min(1000, end + 6);
        segment = `M${start} ${v}H${end}`;
      }
      d += segment;
      area += segment + `L${end} 100H${start}Z`;
      segment = '';
    }
  }
  return {
    // Invert the monotone x coordinate before sampling that same cubic.
    sample(x: number) {
      const i = Math.floor(x),
        offset = x - i;
      if (!offset || i >= last) return values[i];
      if (!rounded) return values[i] + (values[i + 1] - values[i]) * offset;
      let lo = 0,
        hi = 1;
      for (let step = 0; step < 16; step++) {
        const mid = (lo + hi) / 2;
        const position = 3 * (1 - mid) * mid * ((1 - mid) * handle + mid * (1 - handle)) + mid ** 3;
        if (position < offset) lo = mid;
        else hi = mid;
      }
      const t = (lo + hi) / 2,
        u = 1 - t;
      const height =
        u ** 3 * y[i] +
        3 * u * u * t * (y[i] + tangent[i] * handle) +
        3 * u * t * t * (y[i + 1] - tangent[i + 1] * handle) +
        t ** 3 * y[i + 1];
      return Math.round((100 - height) * 10) / 10;
    },
    area,
    d,
    top,
  };
}

export default function ActivityRibbon({
  data,
  recorded = data.length,
  label = 'Daily completion',
  unit = '',
  index,
  defaultIndex,
  onIndexChange,
  formatValue = format.format,
  color = '#9280ff',
  width = 388,
  height = 115,
  strokeWidth = 2.25,
  rounded = true,
  showGrid = true,

  showRange = true,
  className = '',
}: ActivityRibbonProps) {
  const n = data.length;
  const [cursor, setCursor] = useState(defaultIndex ?? Math.max(0, recorded - 1));
  const selected = clamp(index ?? cursor, n);
  const [engaged, setEngaged] = useState(false);

  const graphic = useMemo(() => trace(data.slice(0, recorded), rounded, n), [data, recorded, rounded, n]);
  const id = useId().replace(/:/g, '');
  const plot = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<number | null>(null);
  const x = engaged && hover !== null ? hover : selected;
  const fraction = n > 1 ? x / (n - 1) : 0.5;
  const choose = (i: number, pointer = false) => {
    const bounded = Math.max(0, Math.min(n - 1, i));
    setHover(pointer ? bounded : null);
    const next = clamp(bounded, n);
    if (selected === next) return;
    if (index === undefined) setCursor(next);
    onIndexChange?.(next, data[next]);
  };
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const bounds = e.currentTarget.getBoundingClientRect();
    if (bounds.width) choose(((n - 1) * (e.clientX - bounds.left)) / bounds.width, true);
  };
  const between = x < recorded - 1 && !Number.isInteger(x);
  const estimated = between && !data[Math.floor(x)]?.missing && !data[Math.ceil(x)]?.missing;
  const day = estimated ? Math.ceil(x) : selected;
  const current = data[day];
  if (!current) return null;
  const future = day >= recorded || !!current.missing;
  const percentage = estimated ? graphic.sample(x) : current.value;
  const value = future ? '—' : formatValue(percentage);
  const part = estimated ? x - Math.floor(x) : 1;
  const clock = current.slots
    ? timeInSlots(current.slots, part)
    : current.interval
      ? scheduleStamp(current.interval, part)
      : current.date
        ? current.label
        : '';
  const stamp = [current.date ?? current.label, clock].filter(Boolean).join(' · ');
  const scale = [graphic.top, graphic.top / 2, 0];
  const delta =
    !future && day > 0 && !data[day - 1].missing
      ? Number((current.value - data[day - 1].value).toFixed(1))
      : null;
  const labels = n <= 3 ? data.map((_, i) => i) : [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <div
      className={`[--ac-muted:rgb(var(--muted))] [--ac-base:rgb(var(--surface))] text-ink max-w-full text-sm tabular-nums select-none ${className}`}
      style={
        {
          width,
          '--ac-ink': color,
        } as CSSProperties
      }
    >
      <div className="flex h-7 items-center justify-between gap-2 whitespace-nowrap">
        <span className="flex items-center gap-[8px] text-[13px] font-medium leading-[22px] [&>svg]:text-[color:var(--ac-muted)]">
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M2 12V9m4 3V4m4 8V7m4 5V2" />
          </svg>
          {label}
        </span>
        {delta !== null ? (
          <span
            title={'Change in percentage points since ' + data[day - 1].label}
            className={
              'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold ' +
              (delta > 0
                ? 'bg-success/10 text-success'
                : delta < 0
                  ? 'bg-danger/10 text-danger'
                  : 'bg-surface-3 text-muted')
            }
          >
            <span aria-hidden>{delta > 0 ? '↗' : delta < 0 ? '↘' : '→'}</span>
            {delta > 0 ? '+' : ''}
            {delta} pp
          </span>
        ) : (
          current.badge && (
            <span className="truncate text-right font-medium text-xs py-1 px-2 rounded-lg text-accent bg-accent/10">
              {current.badge}
            </span>
          )
        )}
      </div>
      <div className="flex items-baseline gap-[8px] mt-[6px] mb-[22px] flex-wrap" aria-hidden="true">
        <Readout
          instant={hover !== null && engaged}
          value={future ? null : percentage}
          formatValue={formatValue}
        />
        {estimated && (
          <span
            className="text-xs text-muted"
            title="Estimated along the curve between scheduled observations"
          >
            Estimate
          </span>
        )}
        {unit && <span className="text-[color:var(--ac-muted)] text-[13px]">{unit}</span>}
      </div>
      <div className="flex gap-[13px] mb-[55px] text-[11px] leading-[14px] tracking-[-.01em]">
        <div
          role="slider"
          aria-label={label}
          aria-valuetext={future ? current.detail : stamp + ', ' + value + (estimated ? ' estimate' : '')}
          aria-valuenow={selected}
          aria-valuemin={0}
          aria-valuemax={n - 1}
          tabIndex={0}
          className="group ribbon-plot relative flex-1 min-w-0 touch-pan-y [-webkit-tap-highlight-color:transparent] rounded-[4px] focus-visible:[outline:1px_solid_#8889] outline-offset-[5px]"
          style={{ height, '--ac-x': fraction * 100 + '%' } as CSSProperties}
          ref={plot}
          data-engaged={engaged}
          onKeyDown={(e) => {
            const page = Math.max(1, Math.floor(n / 10));
            const map: Record<string, number> = {
              ArrowLeft: selected - 1,
              ArrowDown: selected - 1,
              ArrowUp: selected + 1,
              ArrowRight: selected + 1,
              Home: 0,
              End: n - 1,
              PageUp: selected + page,
              PageDown: selected - page,
            };
            if (Object.prototype.hasOwnProperty.call(map, e.key)) {
              e.preventDefault();
              choose(map[e.key]);
            }
          }}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse') {
              setEngaged(true);
              point(e);
            }
          }}
          onPointerMove={(e) => {
            if (e.pointerType === 'mouse' || e.currentTarget.hasPointerCapture(e.pointerId)) point(e);
          }}
          onPointerDown={(e) => {
            if (!e.isPrimary || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            e.currentTarget.focus({ preventScroll: true });
            setEngaged(true);
            point(e);
          }}
          onPointerLeave={(e) => {
            if (e.pointerType === 'mouse' && !e.currentTarget.hasPointerCapture(e.pointerId))
              setEngaged(false);
          }}
          onLostPointerCapture={(e) => {
            if (e.pointerType === 'mouse' && !e.currentTarget.matches(':hover')) setEngaged(false);
          }}
          onFocus={(e) => {
            if (e.currentTarget.matches(':focus-visible')) setEngaged(true);
          }}
          onBlur={() => {
            setEngaged(false);
            setHover(null);
          }}
        >
          {showGrid &&
            scale.map((_, i) => (
              <span
                aria-hidden="true"
                key={i}
                className="absolute inset-x-0 h-px opacity-[.13] bg-current"
                style={{ top: `${i * 50}%` }}
              />
            ))}
          {data.map((p, i) =>
            p.missing ? (
              <span
                aria-hidden="true"
                className="missing-day"
                key={i}
                style={{ left: (100 * i) / (n - 1) + '%', width: 85 / (n - 1) + '%' }}
              />
            ) : null,
          )}
          <svg
            aria-hidden="true"
            className="absolute inset-0 size-full block overflow-visible pointer-events-none"
            viewBox="0 0 1000 100"
            preserveAspectRatio="none"
            fill="none"
          >
            <defs>
              <linearGradient id={id} x1="0" x2="0" y1="0" y2="100" gradientUnits="userSpaceOnUse">
                <stop stopColor="var(--ac-ink)" stopOpacity=".4" />
                <stop offset="1" stopColor="var(--ac-ink)" stopOpacity=".015" />
              </linearGradient>
            </defs>
            <path
              d={graphic.d}
              vectorEffect="non-scaling-stroke"
              stroke="var(--ac-ink)"
              opacity=".87"
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <g
              style={{
                clipPath: 'inset(-10% calc(100% - var(--ac-x)) -10% -1%)',
              }}
            >
              <path d={graphic.area} fill={`url(#${id})`} />
              <path
                d={graphic.d}
                vectorEffect="non-scaling-stroke"
                stroke="var(--ac-ink)"
                strokeWidth={strokeWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </svg>
          <div
            className="absolute -top-[5px] -bottom-[6px] left-[var(--ac-x)] w-px -translate-x-1/2 bg-[linear-gradient(transparent,var(--ac-ink)_32%,var(--ac-ink)_68%,transparent)] opacity-[.64] pointer-events-none"
            aria-hidden="true"
          />
          {showRange &&
            labels.map((i) => {
              const at = n === 1 ? 0.5 : i / (n - 1);
              return (
                <span
                  aria-hidden="true"
                  data-tick={at}
                  className="absolute top-[calc(100%+13px)] py-[4px] truncate pointer-events-none text-[color:var(--ac-muted)] max-w-[26%]"
                  key={i}
                  style={{
                    left: `${at * 100}%`,
                    transform: `translateX(-${at * 100}%)`,
                    opacity: engaged ? 0 : 1,
                  }}
                >
                  {data[i].label}
                </span>
              );
            })}
          <span
            data-stamp=""
            style={{ transform: 'translateX(-' + fraction * 100 + '%)' }}
            hidden={!engaged}
            className="absolute w-max top-[calc(100%+13px)] py-[4px] truncate pointer-events-none left-[var(--ac-x)] text-[color:var(--ac-base)] bg-ink rounded-[7px] min-w-[49px] max-w-[100%] px-[7px] text-center font-[550]"
            aria-hidden="true"
          >
            {stamp}
            {future ? ' · ' + current.badge : ' · ' + value}
          </span>
        </div>
        {showGrid && (
          <div
            className="flex flex-col justify-between text-end text-[color:var(--ac-muted)] -my-[7px]"
            aria-hidden="true"
          >
            {scale.map((v, i) => (
              <span key={i}>{compact.format(v) + '%'}</span>
            ))}
          </div>
        )}
      </div>
      <p className="text-xs text-muted min-h-12 sm:min-h-9 mt-3">
        {current.detail} {current.badge?.includes('sessions done') && ' · ' + current.badge}
      </p>
    </div>
  );
}
