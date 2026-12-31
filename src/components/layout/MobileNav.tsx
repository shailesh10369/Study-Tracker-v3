import { motion } from 'motion/react';
import { useLayoutEffect, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { NAV_GROUPS } from './navItems';
import { cn } from '@/lib/utils';
import { useSceneMotion } from '@/hooks/useSceneMotion';

export function MobileNav() {
  const { pathname } = useLocation();
  const rail = useRef<HTMLDivElement>(null);
  const motionEnabled = useSceneMotion();
  const active = Math.max(
    0,
    NAV_GROUPS.findIndex((group) => group.items.some((item) => item.to === pathname)),
  );
  const [page, setPage] = useState(active);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    const el = rail.current;
    if (!el) return;
    el.scrollTo({
      left: active * el.clientWidth,
      behavior: mounted.current && motionEnabled ? 'smooth' : 'instant',
    });
    mounted.current = true;
  }, [active, pathname, motionEnabled]);
  useLayoutEffect(() => {
    const el = rail.current;
    if (!el) return;
    // Align the current group after device rotation or returning from the desktop sidebar.
    const observer = new ResizeObserver(() => {
      const selected = el.querySelector<HTMLElement>('[aria-current="page"]');
      if (el.clientWidth && selected)
        el.scrollLeft = selected.closest<HTMLElement>('.section-links')?.offsetLeft ?? 0;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <nav
      className="mobile-nav safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pt-1 backdrop-blur-xl md:hidden"
      aria-label="Primary navigation"
    >
      <div
        ref={rail}
        className="section-rail no-scrollbar"
        onScroll={(e) => {
          const { scrollLeft, clientWidth } = e.currentTarget;
          if (clientWidth) setPage(Math.round(scrollLeft / clientWidth));
        }}
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="section-links" role="group" aria-label={group.label}>
            {group.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'focus-ring relative flex min-w-0 flex-1 h-[51px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition-colors min-[400px]:text-[10.5px]',
                    isActive ? 'text-accent' : 'text-faint active:text-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId={'mobile-nav-active-' + group.label}
                        className="absolute inset-x-0.5 inset-y-0.5 rounded-xl bg-accent/10"
                        transition={{
                          type: 'spring',
                          stiffness: 520,
                          damping: 38,
                          mass: 0.6,
                        }}
                      />
                    )}
                    <item.icon
                      className="relative z-10 h-[19px] w-[19px]"
                      strokeWidth={isActive ? 2.2 : 1.8}
                    />
                    <span className="relative z-10 leading-none">{item.shortLabel}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </div>
      <div className="rail-position" aria-hidden="true">
        {NAV_GROUPS.map((g, i) => (
          <span key={g.label} data-visible={i === page} />
        ))}
      </div>
    </nav>
  );
}
