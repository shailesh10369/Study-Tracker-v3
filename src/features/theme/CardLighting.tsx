import { lazy, Suspense, useEffect } from 'react';
import { useTheme } from './useTheme';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import './card-lighting.css';
const Aurora = lazy(() => import('@/components/ui/Aurora'));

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
  const { palette, resolved } = useTheme();
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let active: HTMLElement | null = null;
    let control: HTMLElement | null = null;
    let x = 0,
      y = 0,
      last = 0;
    let pending = 0;
    let pointer: PointerEvent | null = null;

    function clear() {
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      pointer = null;
      control?.removeAttribute('data-track');
      control = null;
      active?.removeAttribute('data-lit');
      active = null;
    }

    function disabled() {
      return media.matches || ['Reduced', 'Off'].includes(document.documentElement.dataset.motion ?? '');
    }

    function light(now: number) {
      pending = 0;
      if (!pointer || disabled()) {
        clear();
        return;
      }
      const { target, clientX, clientY } = pointer;
      const card = target instanceof Element ? target.closest<HTMLElement>(cards) : null;
      const button =
        target instanceof Element
          ? target.closest<HTMLElement>(
              'button.lab-control,button[data-finish=secondary],button.picker-trigger,button[data-glide],button.lab-tab',
            )
          : null;
      const rect = button?.getBoundingClientRect();
      if (control !== button) {
        control?.removeAttribute('data-track');
        control = button;
        control?.setAttribute('data-track', '');
      }
      if (button && rect) {
        button.style.setProperty('--track-x', clientX - rect.left + 'px');
        button.style.setProperty('--track-y', clientY - rect.top + 'px');
      }
      if (active !== card) {
        last = 0;
        active?.removeAttribute('data-lit');
        active = card;
      }
      if (!card) return;
      if (!card.hasAttribute('data-card-light')) card.setAttribute('data-card-light', '');
      const bounds = card.getBoundingClientRect();
      const tx = clientX - bounds.left + card.scrollLeft,
        ty = clientY - bounds.top + card.scrollTop;
      const follow = last ? 1 - Math.exp(-(now - last) / 42) : 1;
      x += (tx - x) * follow;
      y += (ty - y) * follow;
      last = now;
      card.style.setProperty('--spot-x', x.toFixed(1) + 'px');
      card.style.setProperty('--spot-y', y.toFixed(1) + 'px');
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.7) pending = requestAnimationFrame(light);
      if (!card.hasAttribute('data-lit')) card.setAttribute('data-lit', '');
    }

    function move(event: PointerEvent) {
      if (event.pointerType === 'touch' || event.buttons) return;
      pointer = event;
      if (!pending) pending = requestAnimationFrame(light);
    }
    document.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', clear);
    window.addEventListener('blur', clear);
    window.addEventListener('scroll', clear, true);
    return () => {
      clear();
      document.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', clear);
      window.removeEventListener('blur', clear);
      window.removeEventListener('scroll', clear, true);
    };
  }, []);
  if (palette !== 'live' || reduced) return null;
  return (
    <div className="live-aurora" aria-hidden="true">
      <Suspense fallback={null}>
        <Aurora
          colorStops={['#36e6c6', '#5962ff', '#975bea']}
          layers={2}
          speed={0.48}
          mouseInteraction
          lightMode={resolved === 'light'}
          opacity={resolved === 'light' ? 0.27 : 0.48}
          dpr={0.7}
        />
      </Suspense>
    </div>
  );
}
