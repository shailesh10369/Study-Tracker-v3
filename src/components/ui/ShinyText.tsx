// Adapted from React Bits ShinyText-TS-CSS by David Haz.
// https://reactbits.dev/r/ShinyText-TS-CSS.json · See public/REACT-BITS-LICENSE.txt.
// Only the entry sweep and pointer-following effect are needed in the header.
import { useEffect, useRef } from 'react';
import './ShinyText.css';

export default function ShinyText({ text }: { text: string }) {
  const rootRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const disabled = () =>
      media.matches || ['Reduced', 'Off'].includes(document.documentElement.dataset.motion || '');
    let pos = -40,
      target = 140,
      velocity = 0,
      frame = 0,
      last = 0;
    const tick = (now: number) => {
      frame = 0;
      if (disabled()) {
        root.style.removeProperty('--shine-x');
        return;
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const stiffness = 220;
      velocity += ((target - pos) * stiffness - velocity * 2 * Math.sqrt(stiffness)) * dt;
      pos += velocity * dt;
      root.style.setProperty('--shine-x', pos.toFixed(2) + '%');
      if (Math.abs(target - pos) > 0.05 || Math.abs(velocity) > 0.05) frame = requestAnimationFrame(tick);
    };
    const wake = () => {
      if (frame || disabled()) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    const onMove = (event: PointerEvent) => {
      const rect = root.getBoundingClientRect();
      target = Math.max(0, Math.min(100, (100 * (event.clientX - rect.left)) / Math.max(1, rect.width)));
      wake();
    };
    const onLeave = () => {
      target = target < 50 ? -40 : 140;
      wake();
    };
    root.addEventListener('pointermove', onMove);
    root.addEventListener('pointerleave', onLeave);
    wake();
    return () => {
      cancelAnimationFrame(frame);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
    };
  }, [text]);
  return (
    <span ref={rootRef} className="shiny-text">
      {text}
    </span>
  );
}
