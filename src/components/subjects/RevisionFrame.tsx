import { useImperativeHandle, type Ref, useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize, Minimize } from 'lucide-react';

/** A persistent container keeps the revision / drill state when entering focus mode. */
export function RevisionFrame({
  children,
  title,
  expandRef,
}: {
  children: ReactNode;
  title: string;
  expandRef?: Ref<() => void>;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const root = ref.current!;
    // A top-layer viewport avoids Android's mandatory native fullscreen
    // toast, and escapes transforms on the animated page and theme cards.
    const touchGame = title === 'speed drill' && matchMedia('(pointer: coarse), (max-width: 768px)').matches;
    if (touchGame && root.showPopover) {
      root.popover = 'manual';
      root.showPopover();
    }
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const sync = () => {
      if (!touchGame && document.fullscreenElement !== root) setExpanded(false);
    };
    const exit = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (document.fullscreenElement === root) void document.exitFullscreen();
        else setExpanded(false);
      }
      if (e.key === 'Tab') {
        const buttons = Array.from(
          root.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,summary,[tabindex="0"]'),
        ).filter((el) => el.tabIndex >= 0 && el.getClientRects().length);
        if (e.shiftKey && document.activeElement === buttons[0]) {
          e.preventDefault();
          buttons.at(-1)?.focus();
        } else if (!e.shiftKey && document.activeElement === buttons.at(-1)) {
          e.preventDefault();
          buttons[0]?.focus();
        }
      }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('keydown', exit, true);
    return () => {
      if (root.popover === 'manual') {
        root.hidePopover();
        root.removeAttribute('popover');
      }
      document.body.style.overflow = oldOverflow;
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('keydown', exit, true);
    };
  }, [expanded, title]);
  const toggle = () => {
    const el = ref.current!;
    if (expanded && document.fullscreenElement === el) void document.exitFullscreen();
    // iOS and embedded WebViews may lack or deny the native fullscreen API.
    else if (
      !expanded &&
      el.requestFullscreen &&
      !(title === 'speed drill' && matchMedia('(pointer: coarse), (max-width: 768px)').matches)
    )
      void el.requestFullscreen().catch(() => undefined);
    el.scrollTop = 0;
    setExpanded(!expanded);
  };
  useImperativeHandle(expandRef, () => () => {
    if (!expanded) toggle();
  });
  const label = expanded ? 'Exit full screen' : 'Full screen ' + title;
  return (
    <div
      ref={ref}
      className="revision-frame"
      data-expanded={expanded}
      aria-label={title}
      role={expanded ? 'dialog' : 'region'}
      aria-modal={expanded || undefined}
    >
      <button aria-label={label} title={label} className="lab-control revision-toggle" onClick={toggle}>
        {expanded ? <Minimize size={16} /> : <Maximize size={16} />}
      </button>
      {children}
    </div>
  );
}
