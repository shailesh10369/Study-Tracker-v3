import TimeWheel from './TimeWheel';
import { forwardRef, useRef, useState, type InputHTMLAttributes } from 'react';
import { DayPicker } from 'react-day-picker';
import 'react-day-picker/style.css';
import { CalendarDays, Clock3 } from 'lucide-react';
import './picker.css';
import { getTodayKey, isValidDateKey } from '@/lib/date-utils';
import { AnimatedPopover } from './animated-popover';
function date(value: string) {
  return value ? new Date(value + 'T12:00:00') : undefined;
}
function pad(n: number) {
  return String(n).padStart(2, '0');
}

export const Picker = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & { compact?: boolean; showDate?: boolean }
>(function Picker({ compact, showDate, type, ...props }, ref) {
  const node = useRef<HTMLInputElement | null>(null);
  const [open, show] = useState(false);
  const [value, set] = useState('');
  const time = type === 'time';
  const [hour, minute] = time ? value.split(':') : ['', ''];
  const [error, report] = useState('');
  function update(next: string) {
    report('');
    set(next);
  }
  function shift(minutes: number) {
    const current = ((Number(hour) || 0) * 60 + (Number(minute) || 0) + minutes + 1440) % 1440;
    update(pad(Math.floor(current / 60)) + ':' + pad(current % 60));
  }
  const validTime = /^([01]?\d|2[0-3]):[0-5]?\d$/.test(value);
  function submit() {
    if (time) {
      if (!validTime) return report('Use hours 00–23 and minutes 00–59.');
      return commit(pad(+hour) + ':' + pad(+minute));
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
      <input
        {...props}
        type={type}
        tabIndex={compact ? -1 : props.tabIndex}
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
                <strong>
                  {validTime ? (+hour % 12 || 12) + ':' + pad(+minute) + (+hour >= 12 ? ' PM' : ' AM') : '—'}
                </strong>
              </div>
              <TimeWheel
                value={validTime ? pad(+hour) + ':' + pad(+minute) : '00:00'}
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
                <span>Type in 24h</span>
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
                            if (/^\d{1,2}:\d{2}$/.test(pasted)) {
                              e.preventDefault();
                              update(pasted);
                            }
                          }}
                          onChange={(e) => {
                            const n = e.target.value.replace(/\D/g, '');
                            update(i ? hour + ':' + n : n + ':' + minute);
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
