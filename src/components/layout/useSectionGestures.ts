import { prioritizeInput } from '@/lib/sceneBudget';
import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { NAV_ITEMS } from './navItems';
import { useSceneMotion } from '@/hooks/useSceneMotion';

const interactive =
  'input,textarea,select,button,a,[role=slider],[role=spinbutton],[role=dialog],[role=tablist],[contenteditable=true],[draggable=true],.recharts-wrapper,.game-run,.racing-track,.task-face,.math-tabs';
function ownsGesture(target: EventTarget | null, main: HTMLElement) {
  if (!(target instanceof Element) || target.closest(interactive)) return true;
  for (let node: Element | null = target; node && node !== main; node = node.parentElement) {
    if (node.scrollWidth <= node.clientWidth + 2 && node.scrollHeight <= node.clientHeight + 2) continue;
    const style = getComputedStyle(node);
    if (
      (node.scrollWidth > node.clientWidth + 2 && /auto|scroll/.test(style.overflowX)) ||
      (node.scrollHeight > node.clientHeight + 2 && /auto|scroll/.test(style.overflowY))
    )
      return true;
  }
  return false;
}

export function useSectionGestures() {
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
    let lastWheel = 0;
    let until = 0;
    let start: { x: number; y: number; time: number; scroll: number } | undefined;
    let spring: Animation | undefined;
    let lastBounce = -Infinity;
    function bounce(delta: number) {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (!motion || max <= 0 || Math.abs(delta) < 3 || performance.now() - lastBounce < 520) return;
      if (delta < 0 ? scrollY > 1 : scrollY < max - 1) return;
      lastBounce = performance.now();
      const d = -Math.sign(delta) * Math.min(34, 10 + Math.sqrt(Math.abs(delta)) * 1.65);
      spring = main!.animate(
        [0, d, -d * 0.17, 0].map((y) => ({ translate: '0 ' + y + 'px' })),
        { duration: 410, easing: 'ease-in-out' },
      );
    }
    function atEdge() {
      if (performance.now() < until) bounce(lastWheel);
    }
    const wheel = (e: WheelEvent) => {
      if (
        e.ctrlKey ||
        Math.abs(e.deltaY) <= Math.abs(e.deltaX) ||
        !(e.target instanceof Element) ||
        e.target.closest('textarea,select,[role=dialog],[role=spinbutton],.recharts-tooltip-wrapper')
      )
        return;
      if (scrollY > 1 && scrollY + innerHeight < document.documentElement.scrollHeight - 1) {
        lastWheel = e.deltaY;
        until = performance.now() + 180;
        return;
      }
      lastWheel = e.deltaY;
      until = performance.now() + 180;
      bounce(e.deltaY);
    };
    const begin = (event: TouchEvent) => {
      const p = event.touches[0];
      start = undefined;
      if (
        event.touches.length !== 1 ||
        p.clientX < 22 ||
        p.clientX > innerWidth - 22 ||
        ownsGesture(event.target, main) ||
        document.querySelector('[role=dialog],.game-run')
      )
        return;
      drag = 0;
      start = { x: p.clientX, y: p.clientY, time: performance.now(), scroll: scrollY };
    };
    function move(e: TouchEvent) {
      if (!start || !motion || e.touches.length !== 1 || innerWidth > 1366) return;
      const x = e.touches[0].clientX - start.x,
        y = e.touches[0].clientY - start.y;
      if (Math.abs(y) > Math.abs(x) || Math.abs(scrollY - start.scroll) > 6) {
        lastWheel = -y;
        until = performance.now() + 350;
        if (Math.abs(y) > 28) bounce(-y);
        if (drag) cancel();
        return;
      }
      if (Math.abs(x) < 8 && !drag) return;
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
        if (Math.abs(y) > 36) bounce(-y);
        return;
      }
      if (
        innerWidth > 1366 ||
        Math.abs(scrollY - from.scroll) > 8 ||
        Math.abs(x) < Math.max(56, innerWidth * 0.12) ||
        Math.abs(x) < Math.abs(y) * 1.8 ||
        performance.now() - from.time > 1400 ||
        document.querySelector('[role=dialog],.game-run')
      )
        return cancel();
      const index = NAV_ITEMS.findIndex((n) => n.to === pathname);
      const next = NAV_ITEMS[index + (x < 0 ? 1 : -1)];
      if (index >= 0 && next) {
        direction.current = x < 0 ? 1 : -1;
        prioritizeInput(420);
        navigate(next.to);
      } else cancel();
    };
    main.addEventListener('touchstart', begin, { passive: true });
    main.addEventListener('touchmove', move, { passive: true });
    window.addEventListener('scroll', atEdge, { passive: true });
    main.addEventListener('touchend', end, { passive: true });
    main.addEventListener('touchcancel', cancel);
    main.addEventListener('wheel', wheel, { passive: true });
    return () => {
      spring?.cancel();
      main.removeEventListener('wheel', wheel);
      main.removeEventListener('touchstart', begin);
      main.removeEventListener('touchmove', move);
      window.removeEventListener('scroll', atEdge);
      main.removeEventListener('touchend', end);
      main.removeEventListener('touchcancel', cancel);
    };
  }, [motion, navigate, pathname]);
  return root;
}
