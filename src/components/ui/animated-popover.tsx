import { focusPanelOnTouch } from './touchFocus';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface AnimatedPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: 'start' | 'center' | 'end';
  side?: 'top' | 'right' | 'bottom' | 'left';
  sideOffset?: number;
  className?: string;
  /** Optional accessible label when the popover has no visible title. */
  ariaLabel?: string;
}

/**
 * Radix Popover handles focus, collision detection and outside clicks. Motion
 * adds a short enter/exit animation that respects reduced-motion settings.
 */
export function AnimatedPopover({
  open,
  onOpenChange,
  trigger,
  children,
  align = 'end',
  side = 'bottom',
  sideOffset = 8,
  className,
  ariaLabel,
}: AnimatedPopoverProps) {
  const reduce =
    useReducedMotion() || ['Off', 'Reduced'].includes(document.documentElement.dataset.motion ?? '');
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <PopoverPrimitive.Trigger asChild>{trigger}</PopoverPrimitive.Trigger>
      <AnimatePresence>
        {open ? (
          <PopoverPrimitive.Portal forceMount>
            <PopoverPrimitive.Content
              onOpenAutoFocus={focusPanelOnTouch}
              asChild
              forceMount
              align={align}
              side={side}
              sideOffset={sideOffset}
              collisionPadding={12}
              aria-label={ariaLabel}
            >
              <motion.div
                style={{ transformOrigin: 'var(--radix-popover-content-transform-origin)' }}
                initial={{ opacity: 0, scale: reduce ? 1 : 0.965, y: reduce ? 0 : side === 'top' ? 6 : -6 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: reduce ? 1 : 0.98,
                  y: reduce ? 0 : side === 'top' ? 4 : -4,
                  transition: { duration: reduce ? 0 : 0.19 },
                }}
                transition={{ duration: reduce ? 0 : 0.35, ease: [0.22, 0.8, 0.28, 1] }}
                className={cn(
                  'z-[115] origin-[var(--radix-popover-content-transform-origin)] rounded-xl border border-line bg-surface-2/95 text-ink shadow-floating backdrop-blur-xl outline-none',
                  className,
                )}
              >
                {children}
              </motion.div>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </PopoverPrimitive.Root>
  );
}
