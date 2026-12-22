import { useRef, useLayoutEffect } from 'react';

// A single persistent highlight can reverse mid-transition without remounting.
export function useGlide<T extends HTMLElement>(value: string) {
  const root = useRef<T>(null);
  useLayoutEffect(() => {
    const node = root.current;
    const active = node?.querySelector<HTMLElement>(
      ':scope > button:is([aria-selected=true],[aria-pressed=true])',
    );
    if (!node || !active) return;
    function measure() {
      if (!node || !active || !active.offsetWidth) return;
      node.style.setProperty('--pill-left', active.offsetLeft + 'px');
      node.style.setProperty('--pill-top', active.offsetTop + 'px');
      node.style.setProperty('--pill-width', active.offsetWidth + 'px');
      node.style.setProperty('--pill-height', active.offsetHeight + 'px');
    }
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    for (const child of node.children) observer.observe(child);
    const edge = active.offsetLeft - node.scrollLeft;
    if (edge < 0 || edge + active.offsetWidth > node.clientWidth) {
      const instant =
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.matches('[data-motion=Reduced],[data-motion=Off]');
      node.scrollTo({
        left: active.offsetLeft - (node.clientWidth - active.offsetWidth) / 2,
        behavior: instant ? 'instant' : 'smooth',
      });
    }
    return () => observer.disconnect();
  }, [value]);
  return root;
}
