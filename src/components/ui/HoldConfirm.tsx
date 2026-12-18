import { useEffect, useRef, useState } from 'react';
import { Archive } from 'lucide-react';

export function HoldConfirm({ action, disabled }: { action: () => void; disabled: boolean }) {
  const timer = useRef<number>();
  const [holding, set] = useState(false);
  function stop() {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    set(false);
  }
  function start() {
    if (timer.current != null || disabled) return;
    set(true);
    timer.current = window.setTimeout(() => {
      stop();
      action();
    }, 850);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className="lab-control week-hold"
      aria-label="Hold to archive template"
      data-hold={holding}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button === 0) start();
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (['Enter', ' '].includes(e.key)) {
          e.preventDefault();
          if (!e.repeat) start();
        }
      }}
      onKeyUp={stop}
      onBlur={stop}
      onClick={(e) => {
        if (e.detail === 0 && !holding && !disabled && confirm('Archive this template? You can restore it later.'))
          action();
      }}
    >
      <Archive size={15} />
      <span>Hold to archive</span>
    </button>
  );
}
