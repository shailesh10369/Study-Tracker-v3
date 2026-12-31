import { focusPanelOnTouch } from './touchFocus';
import { AnimatePresence, motion } from 'motion/react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Mobile bottom sheet with a spring slide-up animation, drag-style handle,
 * safe-area padding and a scrollable body. Built on Radix Dialog for focus
 * trapping, Escape handling and screen-reader semantics.
 */
export function BottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
}: BottomSheetProps) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <AnimatePresence>
        {open ? (
          <DialogPrimitive.Portal forceMount>
            <DialogPrimitive.Overlay asChild forceMount>
              <motion.div
                className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: { duration: 0.16 } }}
              />
            </DialogPrimitive.Overlay>
            <DialogPrimitive.Content
              onOpenAutoFocus={focusPanelOnTouch}
              asChild
              forceMount
              aria-describedby={description ? undefined : undefined}
            >
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%', transition: { duration: 0.2, ease: [0.4, 0, 1, 1] } }}
                transition={{ type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }}
                className={cn(
                  'fixed inset-x-0 bottom-0 z-[91] flex max-h-[88dvh] flex-col rounded-t-3xl border border-b-0 border-line bg-surface shadow-floating outline-none',
                  className,
                )}
              >
                <div
                  className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-surface-3"
                  aria-hidden="true"
                />
                <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-3">
                  <div className="min-w-0">
                    <DialogPrimitive.Title className="text-[15px] font-semibold tracking-[-0.01em] text-ink">
                      {title}
                    </DialogPrimitive.Title>
                    {description ? (
                      <DialogPrimitive.Description className="mt-1 text-xs leading-relaxed text-muted">
                        {description}
                      </DialogPrimitive.Description>
                    ) : (
                      <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
                    )}
                  </div>
                  <DialogPrimitive.Close asChild>
                    <button
                      type="button"
                      aria-label="Close"
                      className="focus-ring -mr-1 -mt-1 rounded-lg p-2 text-faint transition-colors hover:bg-surface-2 hover:text-ink"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </DialogPrimitive.Close>
                </div>
                <div className="safe-bottom no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pb-5">
                  {children}
                </div>
              </motion.div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        ) : null}
      </AnimatePresence>
    </DialogPrimitive.Root>
  );
}
