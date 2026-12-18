import { createContext, useContext } from 'react';
import type { ToastOptions } from './toast';
export interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  dismiss: (id: string) => void;
}
export const ToastContext = createContext<ToastContextValue | null>(null);
export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
