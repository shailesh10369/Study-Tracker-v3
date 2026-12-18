import { motion } from 'motion/react';
import { NavLink } from 'react-router-dom';
import { MOBILE_NAV_ITEMS } from './navItems';
import { cn } from '@/lib/utils';

export function MobileNav() {
  return (
    <nav
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-2 pt-1 backdrop-blur-xl md:hidden"
      aria-label="Primary navigation"
    >
      <div className="mx-auto grid max-w-lg grid-cols-6">
        {MOBILE_NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'focus-ring relative flex h-[54px] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition-colors min-[400px]:text-[10.5px]',
                isActive ? 'text-accent' : 'text-faint active:text-muted',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive ? (
                  <motion.span
                    layoutId="mobile-nav-active"
                    className="absolute inset-x-2 inset-y-1.5 rounded-xl bg-accent/10"
                    transition={{ type: 'spring', stiffness: 520, damping: 38, mass: 0.6 }}
                  />
                ) : null}
                <item.icon className="relative z-10 h-[19px] w-[19px]" strokeWidth={isActive ? 2.2 : 1.8} />
                <span className="relative z-10 leading-none">{item.shortLabel}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
