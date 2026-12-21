import { useEffect } from 'react';
import './card-lighting.css';

// Magic Bento's moving rim and spotlight, shared by cards outside its grid.
// Keep scroll, drag, form controls and the chart's own hit targets intact.
const cards = [
  '.surface-card',
  '.shadow-card',
  '.game-tile',
  '.bp-formula',
  '.conversion-card',
  'div.rounded-xl.border:not([role])',
  'li.rounded-xl.border',
  'div.rounded-2xl.border',
  '.task-face',
  '.week-picker',
  '.alpine',
  'article.rounded-xl',
  'article.rounded-2xl',
  'section.rounded-2xl',
  'section.rounded-3xl',
  '.rounded-2xl.border.bg-surface',
].join(',');

export function CardLighting() {
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let active: HTMLElement | null = null;
    let pending = 0;
    let pointer: PointerEvent | null = null;

    function clear() {
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      pointer = null;
      active?.removeAttribute('data-lit');
      active = null;
    }

    function disabled() {
      return media.matches || ['Reduced', 'Off'].includes(document.documentElement.dataset.motion ?? '');
    }

    function wave(event: MouseEvent) {
      if (typeof KeyframeEffect === 'undefined' || !('pseudoElement' in KeyframeEffect.prototype)) return;
      if (disabled() || !event.detail || !(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLElement>(cards);
      if (!card || card.classList.contains('hairline-top') || event.target.closest('.magic-bento__card'))
        return;
      const bounds = card.getBoundingClientRect();
      card.setAttribute('data-card-light', '');
      card.style.setProperty('--wave-x', event.clientX - bounds.left + card.scrollLeft + 'px');
      card.style.setProperty('--wave-y', event.clientY - bounds.top + card.scrollTop + 'px');
      card.animate(
        [
          { clipPath: 'circle(0px at var(--wave-x) var(--wave-y))', opacity: 0.13 },
          { clipPath: 'circle(320px at var(--wave-x) var(--wave-y))', opacity: 0 },
        ],
        { pseudoElement: '::before', duration: 620, easing: 'ease-out' },
      );
    }

    function light() {
      pending = 0;
      if (!pointer || disabled()) {
        clear();
        return;
      }
      const { target, clientX, clientY } = pointer;
      const card = target instanceof Element ? target.closest<HTMLElement>(cards) : null;
      if (active !== card) {
        active?.removeAttribute('data-lit');
        active = card;
      }
      if (!card) return;
      if (!card.hasAttribute('data-card-light')) card.setAttribute('data-card-light', '');
      const bounds = card.getBoundingClientRect();
      card.style.setProperty('--spot-x', clientX - bounds.left + card.scrollLeft + 'px');
      card.style.setProperty('--spot-y', clientY - bounds.top + card.scrollTop + 'px');
      card.setAttribute('data-lit', '');
    }

    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.buttons) return;
      pointer = event;
      if (!pending) pending = requestAnimationFrame(light);
    }
    document.addEventListener('click', wave, true);
    document.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', clear);
    window.addEventListener('blur', clear);
    window.addEventListener('scroll', clear, true);
    return () => {
      clear();
      document.removeEventListener('click', wave, true);
      document.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', clear);
      window.removeEventListener('blur', clear);
      window.removeEventListener('scroll', clear, true);
    };
  }, []);
  return null;
}
