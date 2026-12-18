import { useEffect } from 'react';

// Native dragover events arrive slowly. Scroll the closest panel between events.
export function usePlannerScroll(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let y = 0,
      frame = 0,
      last = 0;
    let panel: HTMLElement | null = null;
    function scroll(now: number) {
      if (!panel) return;
      const box = panel.getBoundingClientRect();
      const page = panel === document.scrollingElement;
      const top = page ? 65 : Math.max(0, box.top);
      const bottom = page ? innerHeight : Math.min(innerHeight, box.bottom);
      const distance = Math.max(-1, Math.min(1, (Math.max(0, y - bottom + 70) - Math.max(0, top + 70 - y)) / 70));
      if (distance) panel.scrollBy({ top: distance * Math.min(28, now - last) * 0.62, behavior: 'instant' });
      last = now;
      frame = requestAnimationFrame(scroll);
    }
    function over(event: DragEvent) {
      y = event.clientY;
      if (!panel) {
        panel = document.querySelector('.slot-lift')?.parentElement ?? null;
        while (
          panel &&
          !(panel.scrollHeight > panel.clientHeight && /auto|scroll/.test(getComputedStyle(panel).overflowY))
        )
          panel = panel.parentElement;
        panel = panel ?? document.documentElement;
        last = performance.now();
        frame = requestAnimationFrame(scroll);
      }
    }
    function stop() {
      cancelAnimationFrame(frame);
      panel = null;
    }
    function leave(e: DragEvent) {
      if (!e.relatedTarget && !e.clientX && !e.clientY) stop();
    }
    window.addEventListener('dragover', over);
    window.addEventListener('dragleave', leave);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      window.removeEventListener('dragover', over);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('blur', stop);
    };
  }, [active]);
}
