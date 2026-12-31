import { prioritizeInput } from '@/lib/sceneBudget';
import { lazy, Suspense, useEffect } from 'react';
import { useTheme } from './useTheme';
import { useLightEffects, useSceneMotion } from '@/hooks/useSceneMotion';
import './card-lighting.css';
const MagicRings = lazy(() => import('@/components/ui/MagicRings'));
const Particles = lazy(() => import('@/components/ui/Particles'));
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
  '.study-week-day',
  '.alpine',
  'article.rounded-xl',
  'article.rounded-2xl',
  'section.rounded-2xl',
  'section.rounded-3xl',
  '.rounded-2xl.border.bg-surface',
].join(',');

export function CardLighting() {
  const { palette, resolved } = useTheme();
  const lite = useLightEffects();
  const motion = useSceneMotion();
  useEffect(() => {
    if (lite) return;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const cursor = document.createElement('span');
    cursor.className = 'study-pointer';
    cursor.hidden = true;
    cursor.setAttribute('aria-hidden', 'true');
    document.body.append(cursor);
    let active: HTMLElement | null = null;
    let control: HTMLElement | null = null;
    let x = 0,
      y = 0,
      last = 0;
    let pending = 0;
    let pointer: PointerEvent | null = null;

    function releaseLighting() {
      if (pending) cancelAnimationFrame(pending);
      pending = 0;
      pointer = null;
      control?.removeAttribute('data-track');
      control = null;
      active?.removeAttribute('data-lit');
      active = null;
    }

    function clear() {
      releaseLighting();
      cursor.hidden = true;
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
      cursor.hidden = false;
      cursor.style.transform = 'translate3d(' + clientX + 'px,' + clientY + 'px,0)';
      cursor.classList.toggle(
        'pointing',
        target instanceof Element && !!target.closest('button,a,[role=tab]'),
      );

      const chart = target instanceof Element && !!target.closest('.ribbon-plot,.recharts-wrapper');
      if (chart) prioritizeInput();
      const card = !chart && target instanceof Element ? target.closest<HTMLElement>(cards) : null;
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
      if (event.pointerType !== 'mouse') {
        clear();
        return;
      }
      pointer = event;
      if (!pending) pending = requestAnimationFrame(light);
    }
    document.addEventListener('pointermove', move, { passive: true, capture: true });
    document.documentElement.addEventListener('pointerleave', clear);
    window.addEventListener('blur', clear);
    const scroll = () => {
      prioritizeInput();
      if (active || control) releaseLighting();
    };
    window.addEventListener('scroll', scroll, true);
    return () => {
      clear();
      cursor.remove();
      document.removeEventListener('pointermove', move, true);
      document.documentElement.removeEventListener('pointerleave', clear);
      window.removeEventListener('blur', clear);
      window.removeEventListener('scroll', scroll, true);
    };
  }, [lite]);
  if (!motion) return null;
  if (lite)
    return (
      <div
        className={'sky-layer mobile-sky ' + (palette === 'live' ? 'mobile-aurora' : '')}
        aria-hidden="true"
      />
    );
  const light = resolved === 'light';
  if (palette !== 'live')
    return (
      <div className="sky-layer magic-rings" aria-hidden="true">
        <Suspense fallback={null}>
          <MagicRings
            theme={resolved}
            color="#7859ff"
            colorTwo="#359dff"
            motion="breathe"
            ringCount={7}
            maxDevicePixelRatio={0.52}
            lineThickness={2}
            followMouse
            mouseInfluence={0.12}
            speed={0.6}
            intro={false}
          />
        </Suspense>
      </div>
    );
  return (
    <div className="sky-layer live-aurora" aria-hidden="true">
      <Suspense fallback={null}>
        <Aurora
          colorStops={['#164872', '#26879B', '#43529F']}
          layers={1}
          speed={0.48}
          mouseInteraction
          lightMode={resolved === 'light'}
          opacity={light ? 0.25 : 0.54}
          dpr={0.42}
        />
        <div className="absolute inset-0">
          <Particles
            particleCount={145}
            shape="sparkle"
            particleColors={light ? ['#6249d3', '#1568b4'] : ['#87eaff', '#c5adff', '#ffffff']}
            particleBaseSize={185}
            speed={0.22}
            pixelRatio={0.65}
            moveParticlesOnHover
            twinkle={0.65}
            lightMode={light}
          />
        </div>
      </Suspense>
    </div>
  );
}
