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
      // The extra space needed to centre the end tabs isn't another option.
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
          left: left - (node.clientWidth - active.offsetWidth) / 2,
          behavior: instant ? 'instant' : 'smooth',
        });
      }
      fades();
    };
    // On the first tap leave room for either end button to reach the middle.
    // Compensate the scroll offset to keep the existing buttons stationary.
    const space = () => {
      const width = node.clientWidth;
      if (!width || !node.hasAttribute('data-center-tabs')) return;
      const before = first.offsetLeft;
      const scroll = node.scrollLeft;
      const fits = last.offsetLeft + last.offsetWidth - before + 12 <= width;
      node.style.setProperty(
        '--strip-start',
        fits ? '0px' : Math.max(0, (width - first.offsetWidth) / 2) + 'px',
      );
      node.style.setProperty(
        '--strip-end',
        fits ? '0px' : Math.max(0, (width - last.offsetWidth) / 2) + 'px',
      );
      const delta = first.offsetLeft - before;
      if (delta) node.scrollTo({ left: scroll + delta, behavior: 'instant' });
    };
    const measure = () => {
      space();
      align();
    };
    const click = (event: MouseEvent) => {
      const target = (event.target as Element).closest('button');
      if (!target || target.parentElement !== node) return;
      if (node.scrollWidth > node.clientWidth + 1 && first.offsetTop === last.offsetTop) {
        node.toggleAttribute('data-center-tabs', true);
        space();
      }
      // The layout effect handles new selections. Also re-centre on a repeat tap.
      if (target.matches('[aria-selected=true],[aria-pressed=true]')) align();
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
