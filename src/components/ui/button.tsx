import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { type VariantProps } from 'class-variance-authority';
import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/utils';

import { buttonVariants } from './buttonVariants';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, loading = false, disabled, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      data-finish={variant ?? 'default'}
      onPointerMove={(e) => {
        if (e.pointerType !== 'mouse' || (variant && variant !== 'default')) return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty(
          '--mx',
          Math.max(-7, Math.min(7, (e.clientX - r.left - r.width / 2) * 0.12)) + 'px',
        );
        e.currentTarget.style.setProperty('--my', (e.clientY - r.top - r.height / 2) * 0.18 + 'px');
      }}
      type={type}
      className={cn(buttonVariants({ variant, size }), loading && 'busy-progress', className)}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
});
