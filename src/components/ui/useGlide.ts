import { useRef, useLayoutEffect } from 'react';

// Keep the highlight in content coordinates. Move only the strip, never the page.
export function useGlide<T extends HTMLElement>(value: string) {
  const root = useRef<T>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const buttons = Array.from(node.querySelectorAll<HTMLElement>(':scope > button'));
    const first = buttons[0],
      last = buttons.at(-1);
    if (!first || !last) return;
    function fades() {
      if (!node || !last) return;
      node.toggleAttribute('data-fade-start', first.offsetLeft < node.scrollLeft - 1);
      node.toggleAttribute(
        'data-fade-end',
        last.offsetLeft + last.offsetWidth > node.scrollLeft + node.clientWidth + 1,
      );
    }
    const align = () => {
      const active = buttons.find((el) => el.matches('[aria-selected=true],[aria-pressed=true]'));
      if (!active || !active.offsetWidth) return;
      const left = active.offsetLeft;
      node.style.setProperty('--pill-left', left + 'px');
      node.style.setProperty('--pill-top', active.offsetTop + 'px');
      node.style.setProperty('--pill-width', active.offsetWidth + 'px');
      node.style.setProperty('--pill-height', active.offsetHeight + 'px');
      if (node.scrollWidth > node.clientWidth + 1) {
        const instant =
          matchMedia('(prefers-reduced-motion: reduce)').matches ||
          document.documentElement.matches('[data-motion=Reduced],[data-motion=Off]');
        node.scrollTo({
          left: Math.max(
            0,
            Math.min(node.scrollWidth - node.clientWidth, left - (node.clientWidth - active.offsetWidth) / 2),
          ),
          behavior: instant ? 'instant' : 'smooth',
        });
      }
      fades();
    };
    const measure = align;
    const click = (event: MouseEvent) => {
      const target = (event.target as Element).closest('button');
      if (target?.parentElement === node && target.matches('[aria-selected=true],[aria-pressed=true]'))
        align();
    };
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    observer?.observe(node);
    for (const child of buttons) observer?.observe(child);
    node.addEventListener('scroll', fades, { passive: true });
    node.addEventListener('click', click);
    return () => {
      observer?.disconnect();
      node.removeEventListener('scroll', fades);
      node.removeEventListener('click', click);
    };
  }, [value]);
  return root;
}
