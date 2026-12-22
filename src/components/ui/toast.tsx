import { ToastContext, type ToastContextValue } from './useToast';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

type ToastVariant = 'default' | 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  title: string;
  description?: string;
  variant?: ToastVariant;
  action?: { label: string; onClick: () => void | Promise<void> };
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: string;
}

const VARIANT_STYLES: Record<ToastVariant, { icon: typeof Info; className: string }> = {
  default: { icon: Info, className: 'text-accent' },
  success: { icon: CheckCircle2, className: 'text-success' },
  error: { icon: XCircle, className: 'text-danger' },
  warning: { icon: AlertTriangle, className: 'text-warning' },
  info: { icon: Info, className: 'text-info' },
};

let toastCounter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    setToasts((items) => items.filter((item) => item.id !== id));
    const timer = timers.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const toast = useCallback(
    (options: ToastOptions) => {
      toastCounter += 1;
      const id = `toast-${Date.now()}-${toastCounter}`;
      const item: ToastItem = { ...options, id };
      setToasts((items) => [...items.slice(-3), item]);
      const duration = options.duration ?? 3800;
      const timer = window.setTimeout(() => dismiss(id), duration);
      timers.current.set(id, timer);
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((timer) => window.clearTimeout(timer));
      map.clear();
    };
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ toast, dismiss }), [toast, dismiss]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-[100] flex flex-col items-stretch gap-2 md:inset-x-auto md:bottom-5 md:right-5 md:w-[380px]"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const variant = item.variant ?? 'default';
            const style = VARIANT_STYLES[variant];
            const Icon = style.icon;
            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 14, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97, transition: { duration: 0.15 } }}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
                className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line bg-surface-2/95 p-3.5 shadow-floating backdrop-blur-xl"
                data-notice={variant}
                role="status"
              >
                <div className={`mt-0.5 shrink-0 ${style.className}`}>
                  <Icon className="h-[18px] w-[18px]" strokeWidth={2.1} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold leading-5 text-ink">{item.title}</p>
                  {item.description ? (
                    <p className="mt-0.5 text-xs leading-[1.45] text-muted">{item.description}</p>
                  ) : null}
                  {item.action ? (
                    <button
                      type="button"
                      onClick={() => {
                        void item.action?.onClick();
                        dismiss(item.id);
                      }}
                      className="mt-2 inline-flex h-7 items-center rounded-md bg-accent/15 px-2.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
                    >
                      {item.action.label}
                    </button>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Dismiss notification"
                  className="rounded-md p-1 text-faint transition-colors hover:bg-surface-3 hover:text-ink"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}
