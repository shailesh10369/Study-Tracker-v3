import TimeWheel from './TimeWheel';
import { forwardRef, useRef, useState, type InputHTMLAttributes } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { CalendarDays, Clock3 } from 'lucide-react';
import './picker.css';
import { formatTime12h, getTodayKey, isValidDateKey } from '@/lib/date-utils';
import { AnimatedPopover } from './animated-popover';
function date(value: string) {
  return value ? new Date(value + 'T12:00:00') : undefined;
}
function pad(n: number) {
  return String(n).padStart(2, '0');
}

// All forms keep HH:mm values. Only the editor and labels use local 12-hour notation.
function parseClock(text: string, fallback: string) {
  const parts = /^(0?[1-9]|1[0-2]):([0-5]?\d)\s*(AM|PM)?$/i.exec(text.trim());
  if (!parts) return null;
  const period = parts[3]?.toUpperCase() ?? fallback;
  return pad((+parts[1] % 12) + (period === 'PM' ? 12 : 0)) + ':' + pad(+parts[2]);
}

export const Picker = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { compact?: boolean; showDate?: boolean }
>(function Picker({ compact, showDate, type, ...props }, ref) {
  const editor = useRef<HTMLInputElement>(null);
  const node = useRef<HTMLInputElement | null>(null);
  const [open, show] = useState(false);
  const [value, set] = useState('');
  const time = type === 'time';
  const [hour, minute] = time ? value.split(':') : ['', ''];
  const [period, setPeriod] = useState('AM');
  const [typed, setTyped] = useState<string | null>(null);
  const [error, report] = useState('');
  const savedTime = String(props.value ?? '');
  const canonical = parseClock(value, period);
  function update(next: string) {
    report('');
    if (time) {
      const [clock, suffix] = formatTime12h(next).split(' ');
      setPeriod(suffix);
      set(clock);
    } else set(next);
  }
  function shift(minutes: number) {
    if (!canonical) return report('Enter an hour from 1 to 12 and minutes from 00 to 59.');
    const [h, m] = canonical.split(':').map(Number);
    const current = (h * 60 + m + minutes + 1440) % 1440;
    update(pad(Math.floor(current / 60)) + ':' + pad(current % 60));
  }
  function submit() {
    if (time) {
      if (!canonical) return report('Enter an hour from 1 to 12 and minutes from 00 to 59.');
      return commit(canonical);
    }
    const parts = value.trim().split(/[./-]/);
    const [day, month, year] = parts[0].length === 4 ? parts.reverse() : parts;
    const next = year + '-' + pad(Number(month)) + '-' + pad(Number(day));
    if (parts.length !== 3 || !/^\d{1,2}$/.test(day) || !/^\d{1,2}$/.test(month) || !isValidDateKey(next))
      return report('Enter a valid date as DD/MM/YYYY.');
    commit(next);
  }
  const today = getTodayKey();
  function commit(next: string) {
    if (next && ((props.min && next < props.min) || (props.max && next > props.max)))
      return report('Choose a value in the allowed range.');
    editor.current?.setCustomValidity('');
    setTyped(null);
    const input = node.current!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    show(false);
  }
  const min = date(String(props.min ?? '')),
    max = date(String(props.max ?? ''));
  return (
    <span className={'picker-wrap' + (compact ? ' compact-picker' : '') + (showDate ? ' exam-date' : '')}>
      {time && !compact && (
        <input
          ref={editor}
          type="text"
          className={props.className}
          aria-label={props['aria-label']}
          disabled={props.disabled}
          required={props.required}
          placeholder="h:mm AM"
          value={typed ?? (savedTime ? formatTime12h(savedTime) : '')}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const text = e.currentTarget.value;
            setTyped(text);
            e.currentTarget.setCustomValidity(
              parseClock(text, 'AM') || (!text && !props.required) ? '' : 'Use a time like 2:30 PM.',
            );
          }}
          onBlur={(e) => {
            if (typed === null) return;
            const next = parseClock(typed, +savedTime.split(':')[0] >= 12 ? 'PM' : 'AM');
            if (next || (!typed && !props.required)) commit(next ?? '');
            else e.currentTarget.setCustomValidity('Use a time like 2:30 PM.');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.currentTarget.blur();
            }
            if (e.key === 'Escape') {
              setTyped(null);
              e.currentTarget.setCustomValidity('');
            }
          }}
        />
      )}
      <input
        {...props}
        hidden={time || props.hidden}
        aria-hidden={time || undefined}
        type={type}
        tabIndex={compact || time ? -1 : props.tabIndex}
        ref={(el) => {
          node.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
      />
      <AnimatedPopover
        open={open}
        onOpenChange={(v) => {
          if (v) {
            const initial = node.current?.value ?? '';
            update(time ? initial.slice(0, 5) || '09:00' : initial.split('-').reverse().join('/'));
          }
          show(v);
        }}
        align="end"
        className="picker-panel !z-[130]"
        ariaLabel={time ? 'Choose a time' : 'Choose a date'}
        trigger={
          <button
            type="button"
            className="picker-trigger"
            disabled={props.disabled}
            aria-label={
              showDate ? 'Choose ' + props['aria-label'] : time ? 'Open time picker' : 'Open calendar'
            }
          >
            {showDate &&
              props.value &&
              date(String(props.value))?.toLocaleDateString('en-GB', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            {time ? <Clock3 size={17} /> : <CalendarDays size={17} />}
          </button>
        }
      >
        <div
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
              e.preventDefault();
              e.stopPropagation();
              submit();
            }
          }}
        >
          {time ? (
            <div className="time-editor">
              <div className="time-caption">
                <Clock3 size={16} />
                Choose time
                <strong>{canonical ? formatTime12h(canonical) : '—'}</strong>
              </div>
              <TimeWheel
                value={canonical ?? '00:00'}
                onChange={update}
                rowHeight={32}
                visibleRows={5}
                fontSize={16}
                surfaceColor="rgb(var(--surface-2))"
                selectionColor="rgb(var(--accent)/.18)"
                inkColor="rgb(var(--ink))"
                className="mx-auto justify-center"
              />
              <div className="manual-time">
                <button
                  type="button"
                  className="lab-control"
                  aria-label="Switch AM or PM"
                  onClick={() => setPeriod(period === 'AM' ? 'PM' : 'AM')}
                >
                  {period}
                </button>
                <div className="clock-editor">
                  {['Hour', 'Minute'].map((field, i) => {
                    const unit = i ? 1 : 60;
                    return (
                      <div key={field}>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={field}
                          maxLength={2}
                          placeholder={i ? 'MM' : 'HH'}
                          value={(i ? minute : hour) ?? ''}
                          onFocus={(e) => e.currentTarget.select()}
                          onKeyDown={(e) => {
                            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                              e.preventDefault();
                              shift(e.key === 'ArrowUp' ? unit : -unit);
                            }
                          }}
                          onPaste={(e) => {
                            const pasted = e.clipboardData.getData('text').trim();
                            const parsed = parseClock(pasted, period);
                            if (parsed) {
                              e.preventDefault();
                              update(parsed);
                            }
                          }}
                          onChange={(e) => {
                            const n = e.target.value.replace(/\D/g, '');
                            report('');
                            set(i ? hour + ':' + n : n + ':' + minute);
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
              <div className="quick-minutes">
                {[-15, 15, 30].map((n) => (
                  <button type="button" key={n} onClick={() => shift(n)}>
                    {n > 0 ? '+' : ''}
                    {n} min
                  </button>
                ))}
              </div>
              <button type="button" className="lab-action w-full" onClick={submit}>
                Set time
              </button>
            </div>
          ) : (
            <>
              <div className="date-editor">
                <input
                  type="text"
                  placeholder="DD/MM/YYYY"
                  aria-label="Type date"
                  className="field"
                  value={value}
                  onFocus={(e) => e.currentTarget.select()}
                  onChange={(e) => update(e.target.value)}
                />
                <button type="button" className="lab-action" onClick={submit}>
                  Apply
                </button>
              </div>
              <DayPicker
                mode="single"
                today={date(today)}
                defaultMonth={date(node.current?.value || today)}
                selected={date(node.current?.value ?? '')}
                weekStartsOn={1}
                disabled={[...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])]}
                onSelect={(_, d) =>
                  commit(d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()))
                }
              />
              <div className="flex justify-between border-t border-line pt-2 mt-1">
                <button
                  type="button"
                  className="lab-control"
                  disabled={!!((props.min && today < props.min) || (props.max && today > props.max))}
                  onClick={() => commit(today)}
                >
                  Today
                </button>
                {!props.required && (!compact || showDate) && (
                  <button type="button" className="lab-control" onClick={() => commit('')}>
                    Clear
                  </button>
                )}
              </div>
            </>
          )}
          {error && (
            <p className="mt-2 text-xs text-danger" role="alert">
              {error}
            </p>
          )}
        </div>
      </AnimatedPopover>
    </span>
  );
});
