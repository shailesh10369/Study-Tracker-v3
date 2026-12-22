import { useEffect, useRef } from 'react';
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
  useEffect(() => {
    const main = root.current;
    if (!main) return;
    let start: { x: number; y: number; time: number; scroll: number } | undefined;
    let spring: Animation | undefined;
    let lastBounce = -Infinity;
    function bounce(delta: number) {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (!motion || max <= 0 || Math.abs(delta) < 3 || performance.now() - lastBounce < 520) return;
      if (delta < 0 ? scrollY > 1 : scrollY < max - 1) return;
      lastBounce = performance.now();
      const d = -Math.sign(delta) * Math.min(22, Math.sqrt(Math.abs(delta)) * 1.8);
      spring = main!.animate(
        [0, d, -d * 0.17, 0].map((y) => ({ translate: '0 ' + y + 'px' })),
        { duration: 440, easing: 'cubic-bezier(.22,.75,.35,1)' },
      );
    }
    const wheel = (event: WheelEvent) => {
      if (
        !event.ctrlKey &&
        Math.abs(event.deltaY) > Math.abs(event.deltaX) &&
        !ownsGesture(event.target, main)
      )
        bounce(event.deltaY);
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
      start = { x: p.clientX, y: p.clientY, time: performance.now(), scroll: scrollY };
    };
    const cancel = () => {
      start = undefined;
    };
    const end = (event: TouchEvent) => {
      if (!start) return;
      const from = start;
      cancel();
      const p = event.changedTouches[0];
      const x = p.clientX - from.x,
        y = p.clientY - from.y;
      if (Math.abs(y) > Math.abs(x)) {
        if (Math.abs(y) > 36) bounce(-y);
        return;
      }
      if (
        innerWidth > 1366 ||
        Math.abs(scrollY - from.scroll) > 8 ||
        Math.abs(x) < Math.max(56, innerWidth * 0.12) ||
        Math.abs(x) < Math.abs(y) * 1.8 ||
        performance.now() - from.time > 800 ||
        document.querySelector('[role=dialog],.game-run')
      )
        return;
      const index = NAV_ITEMS.findIndex((n) => n.to === pathname);
      const next = NAV_ITEMS[index + (x < 0 ? 1 : -1)];
      if (index >= 0 && next) navigate(next.to);
    };
    main.addEventListener('touchstart', begin, { passive: true });
    main.addEventListener('touchend', end, { passive: true });
    main.addEventListener('touchcancel', cancel);
    main.addEventListener('wheel', wheel, { passive: true });
    return () => {
      spring?.cancel();
      main.removeEventListener('wheel', wheel);
      main.removeEventListener('touchstart', begin);
      main.removeEventListener('touchend', end);
      main.removeEventListener('touchcancel', cancel);
    };
  }, [motion, navigate, pathname]);
  return root;
}
