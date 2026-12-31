import { prioritizeInput } from '@/lib/sceneBudget';
import { useLayoutEffect, useRef } from 'react';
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

export function useSectionGestures(openMenu: (open: boolean) => void) {
  const root = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const motion = useSceneMotion();
  const direction = useRef(0);
  useLayoutEffect(() => {
    const main = root.current;
    if (!main) return;
    prioritizeInput(360);
    main.style.setProperty('--arrive-x', direction.current * Math.min(innerWidth * 0.45, 310) + 'px');
    main.style.setProperty('--arrive-y', direction.current ? '0px' : '12px');
    main.style.translate = '';
    direction.current = 0;
    let drag = 0;
    let start: { x: number; y: number; time: number; scroll: number } | undefined;
    const blocked = () =>
      document.querySelector('[role=dialog],dialog[open],.drill-run,.game-run,.daily-wrap[data-dragging=true]');
    const begin = (event: TouchEvent) => {
      const p = event.touches[0];
      if (start) cancel();
      if (event.touches.length !== 1 || innerWidth > 1366 || ownsGesture(event.target, main) || blocked())
        return;
      drag = 0;
      start = {
        x: p.clientX,
        y: p.clientY,
        time: performance.now(),
        scroll: scrollY,
      };
    };
    // A swipe from the left of Home pulls out the drawer. A swipe
    // from the right keeps the normal Home → Timer navigation.
    const drawerSwipe = (origin: number) =>
      pathname === '/' && innerWidth < 768 && origin <= Math.min(128, innerWidth * 0.34);
    function move(e: TouchEvent) {
      if (!start) return;
      if (e.touches.length !== 1) return cancel();
      const x = e.touches[0].clientX - start.x,
        y = e.touches[0].clientY - start.y;
      if (Math.max(Math.abs(x), Math.abs(y)) < 9) return;
      if (Math.abs(y) > Math.abs(x) || Math.abs(scrollY - start.scroll) > 6) return cancel();
      if (!motion || (pathname === '/' && x > 0 && !drawerSwipe(start.x))) return;
      prioritizeInput();
      drag = Math.sign(x) * Math.min(Math.abs(x) * 0.68, innerWidth * 0.42);
      main!.style.translate = drag + 'px 0';
    }
    const cancel = () => {
      if (drag) {
        main.style.translate = '';
        main.animate([{ translate: drag + 'px 0' }, { translate: '0px 0' }], {
          duration: 230,
          easing: 'ease-out',
        });
        drag = 0;
      }
      start = undefined;
    };
    const end = (event: TouchEvent) => {
      if (!start) return;
      const from = start;
      start = undefined;
      const p = event.changedTouches[0];
      const x = p.clientX - from.x,
        y = p.clientY - from.y;
      if (Math.abs(y) > Math.abs(x)) {
        cancel();
        return;
      }
      if (
        innerWidth > 1366 ||
        Math.abs(scrollY - from.scroll) > 8 ||
        Math.abs(x) < Math.min(94, Math.max(42, innerWidth * 0.11)) ||
        Math.abs(x) < Math.abs(y) * 1.32 ||
        performance.now() - from.time > 1400 ||
        blocked()
      )
        return cancel();
      if (drawerSwipe(from.x) && x > 0) {
        cancel();
        if (event.cancelable) event.preventDefault();
        openMenu(true);
        return;
      }
      const index = NAV_ITEMS.findIndex((n) => n.to === pathname);
      const next = NAV_ITEMS[index + (x < 0 ? 1 : -1)];
      if (index >= 0 && next) {
        direction.current = x < 0 ? 1 : -1;
        prioritizeInput(420);
        if (event.cancelable) event.preventDefault();
        navigate(next.to);
      } else cancel();
    };
    main.addEventListener('touchstart', begin, {
      passive: true,
      capture: true,
    });
    main.addEventListener('touchmove', move, { passive: true });
    main.addEventListener('touchend', end, { passive: false });
    main.addEventListener('touchcancel', cancel);
    return () => {
      main.removeEventListener('touchstart', begin, true);
      main.removeEventListener('touchmove', move);
      main.removeEventListener('touchend', end);
      main.removeEventListener('touchcancel', cancel);
    };
  }, [motion, navigate, pathname, openMenu]);
  return root;
}
