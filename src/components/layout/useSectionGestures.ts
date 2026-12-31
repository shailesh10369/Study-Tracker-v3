import { prioritizeInput } from '@/lib/sceneBudget';
import { useLayoutEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';
import { useSceneMotion } from '@/hooks/useSceneMotion';

// Vertical lists and ordinary buttons still allow section swipes. Only
// genuinely horizontal controls, editing and gameplay own the gesture.
function ownsGesture(target: EventTarget | null, main: HTMLElement) {
  if (
    !(target instanceof Element) ||
    target.closest(
      'input,textarea,[role=slider],[role=spinbutton],[contenteditable=true],.recharts-wrapper,.task-grip,.drill-run,.game-run,.solution-sheet',
    )
  )
    return true;
  for (let node: Element | null = target; node && node !== main; node = node.parentElement) {
    if (node.scrollWidth > node.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(node).overflowX))
      return true;
  }
  return false;
}

type Origin = { x: number; y: number; scroll: number; time: number };
const duration = 220;
const threshold = (width: number) => Math.min(100, Math.max(46, width * 0.23));

export function useSectionGestures(menu: boolean, openMenu: (open: boolean) => void) {
  const root = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const motion = useSceneMotion();
  const [preview, setPreview] = useState<string | null>(null);
  const [arrived, setArrived] = useState<string | null>(null);
  const repaint = useRef<() => void>();
  useLayoutEffect(() => {
    repaint.current?.();
  }, [preview]);

  useLayoutEffect(() => {
    const main = root.current;
    if (!main || menu) return;
    prioritizeInput(360);
    const current = main.querySelector<HTMLElement>('[data-pane=current]')!;
    const index = NAV_ITEMS.findIndex((n) => n.to === pathname);
    setPreview(null);
    setArrived((last) => (last === pathname ? last : null));
    let start: Origin | undefined;
    let target = '';
    let x = 0;
    let width = 0;
    let sign = 1;
    let settling = false;
    const rail = document.querySelector<HTMLElement>('.section-rail');
    let railFrom = 0,
      railTo = 0;
    let finishTimer = 0;
    const blocked = () =>
      document.querySelector(
        '[role=dialog],dialog[open],.smock[data-running=true],.drill-run,.game-run,.daily-wrap[data-dragging=true],.revision-frame[data-expanded=true]',
      );
    const position = (el: HTMLElement | null, value: number) => {
      if (!el) return;
      el.style.transition = settling ? 'translate ' + duration + 'ms cubic-bezier(.2,.75,.27,1)' : 'none';
      el.style.translate = value + 'px 0';
    };
    const paint = () => {
      if (!motion || !target) return;
      if (target === 'drawer') {
        const shade = main.querySelector<HTMLElement>('.drawer-shadow');
        if (shade) {
          shade.style.opacity = String(Math.abs(x) / width);
          shade.style.transition = settling ? 'opacity ' + duration + 'ms' : 'none';
        }
        position(main.querySelector('.drawer-face'), Math.abs(x) - width);
      } else {
        if (rail && railFrom !== railTo) {
          rail.scrollTo({
            left: railFrom + ((railTo - railFrom) * Math.abs(x)) / width,
            behavior: settling ? 'smooth' : 'instant',
          });
        }
        position(current, x);
        position(main.querySelector('[data-pane=preview]'), x - sign * width);
      }
    };
    repaint.current = paint;
    const reset = () => {
      start = undefined;
      target = '';
      settling = false;
      current.style.removeProperty('transition');
      current.style.removeProperty('translate');
      rail?.removeAttribute('data-follow');
      railFrom = railTo = 0;
      main.removeAttribute('data-sliding');
      main.style.removeProperty('--slide-left');
      main.style.removeProperty('--slide-width');
    };
    const settle = (commit: boolean) => {
      start = undefined;
      if (!target || settling) return;
      settling = true;
      x = commit ? sign * width : 0;
      paint();
      const done = () => {
        if (commit && target !== 'drawer') {
          setArrived(target);
          window.scrollTo({ top: 0, behavior: 'instant' });
          navigate(target);
        } else {
          if (commit) {
            document.documentElement.dataset.swipedDrawer = 'true';
            openMenu(true);
          }
          reset();
          setPreview(null);
        }
      };
      if (motion) finishTimer = window.setTimeout(done, duration);
      else done();
    };
    const cancel = () => settle(false);
    const begin = (e: TouchEvent) => {
      if (
        settling ||
        index < 0 ||
        e.touches.length !== 1 ||
        innerWidth > 1366 ||
        blocked() ||
        !(e.target instanceof Element) ||
        (!main.contains(e.target) && !(innerWidth < 768 && e.target.closest('.study-topbar'))) ||
        ownsGesture(e.target, main)
      )
        return;
      const finger = e.touches[0];
      start = {
        x: finger.clientX,
        y: finger.clientY,
        time: performance.now(),
        scroll: scrollY,
      };
    };
    const move = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) return cancel();
      const dx = e.touches[0].clientX - start.x,
        dy = e.touches[0].clientY - start.y;
      if (!target) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
        if (Math.abs(dx) < Math.abs(dy) * 1.25 || Math.abs(scrollY - start.scroll) > 5 || blocked())
          return cancel();
        sign = Math.sign(dx);
        const mobile = innerWidth < 768;
        const drawer = mobile && index === 0 && sign === -1;
        target = drawer ? 'drawer' : (NAV_ITEMS[index + (mobile ? sign : -sign)]?.to ?? '');
        if (!target) return cancel();
        const box = main.getBoundingClientRect();
        width = drawer ? Math.min(innerWidth * 0.86, 340) : box.width;
        if (motion) {
          main.dataset.sliding = drawer ? 'drawer' : 'section';
          main.style.setProperty('--slide-left', box.left + 'px');
          main.style.setProperty('--slide-width', box.width + 'px');
          if (!drawer && rail?.clientWidth) {
            railFrom = rail.scrollLeft;
            railTo = target.startsWith('/subjects/') ? rail.clientWidth : 0;
            if (railFrom !== railTo) rail.dataset.follow = 'true';
          }
          setPreview(target);
        }
        prioritizeInput(420);
      }
      if (Math.abs(scrollY - start.scroll) > 8) return cancel();
      x = sign * Math.min(width, Math.max(0, sign * dx));
      paint();
    };
    const end = (e: TouchEvent) => {
      if (!start) return;
      const last = e.changedTouches[0];
      if (target && last) x = sign * Math.min(width, Math.max(0, sign * (last.clientX - start.x)));
      const elapsed = performance.now() - start.time;
      const speed = Math.abs(x) / Math.max(1, elapsed);
      const commit =
        !!target && !blocked() && (Math.abs(x) >= threshold(width) || (Math.abs(x) > 38 && speed > 0.58));
      if (target && e.cancelable) e.preventDefault();
      settle(commit);
    };
    document.addEventListener('touchstart', begin, {
      passive: true,
      capture: true,
    });
    document.addEventListener('touchmove', move, { passive: true });
    document.addEventListener('touchend', end, { passive: false });
    document.addEventListener('touchcancel', cancel);
    window.addEventListener('resize', cancel);
    return () => {
      clearTimeout(finishTimer);
      repaint.current = undefined;
      reset();
      document.removeEventListener('touchstart', begin, true);
      document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end);
      document.removeEventListener('touchcancel', cancel);
      window.removeEventListener('resize', cancel);
    };
  }, [motion, navigate, pathname, openMenu, menu]);

  useLayoutEffect(() => {
    if (!menu) {
      delete document.documentElement.dataset.swipedDrawer;
      return;
    }
    let origin: Touch | undefined;
    let offset = 0;
    let timer = 0;
    const begin = (event: TouchEvent) => {
      if (event.touches.length !== 1 || timer) return;
      origin = event.touches[0];
      offset = 0;
    };
    const move = (event: TouchEvent) => {
      const panel = document.querySelector<HTMLElement>('.section-drawer');
      if (!origin || !panel || event.touches.length !== 1) return;
      const dx = event.touches[0].clientX - origin.clientX,
        dy = event.touches[0].clientY - origin.clientY;
      if (!offset && Math.max(Math.abs(dx), Math.abs(dy)) < 9) return;
      if (!offset && Math.abs(dy) > Math.abs(dx)) {
        origin = undefined;
        return;
      }
      // The drawer is anchored left. Swiping either way dismisses it towards that edge.
      offset = Math.min(panel.offsetWidth, Math.abs(dx));
      if (motion) {
        panel.style.animation = 'none';
        panel.style.transition = 'none';
        panel.style.translate = -offset + 'px 0';
      }
    };
    const end = (event: TouchEvent) => {
      const panel = document.querySelector<HTMLElement>('.section-drawer');
      if (!panel || !origin || !offset) {
        origin = undefined;
        return;
      }
      if (event.changedTouches[0]) offset = Math.abs(event.changedTouches[0].clientX - origin.clientX);
      origin = undefined;
      const close = event.type === 'touchend' && offset > 48;
      if (event.cancelable) event.preventDefault();
      panel.style.transition = motion ? 'translate 190ms ease-out' : 'none';
      panel.style.translate = (close ? -panel.offsetWidth : 0) + 'px 0';
      if (close) timer = window.setTimeout(() => openMenu(false), motion ? 190 : 0);
    };
    document.addEventListener('touchstart', begin, {
      capture: true,
      passive: true,
    });
    document.addEventListener('touchmove', move, {
      capture: true,
      passive: true,
    });
    document.addEventListener('touchend', end, {
      capture: true,
      passive: false,
    });
    document.addEventListener('touchcancel', end, true);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('touchstart', begin, true);
      document.removeEventListener('touchmove', move, true);
      document.removeEventListener('touchend', end, true);
      document.removeEventListener('touchcancel', end, true);
    };
  }, [menu, motion, openMenu]);
  return { root, preview, arrived };
}
