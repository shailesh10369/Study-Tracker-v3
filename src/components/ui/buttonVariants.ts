import { cva } from 'class-variance-authority';
export const buttonVariants = cva(
  'focus-ring inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-all duration-200 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-accent text-[rgb(var(--on-accent))] shadow-[0_8px_22px_-10px_rgb(var(--accent)/0.85)] hover:bg-accent-strong',
        secondary: 'border border-line bg-surface-2 text-ink hover:border-faint/40 hover:bg-surface-3',
        ghost: 'text-muted hover:bg-surface-2 hover:text-ink',
        outline: 'border border-line bg-transparent text-ink hover:border-accent/40 hover:bg-accent/5',
        danger: 'bg-danger/12 text-danger hover:bg-danger/20',
        success: 'bg-success/12 text-success hover:bg-success/20',
        subtle: 'bg-accent/12 text-accent hover:bg-accent/20',
      },
      size: {
        default: 'h-10 px-4',
        sm: 'h-8 gap-1.5 rounded-md px-3 text-[13px]',
        lg: 'h-11 rounded-xl px-5',
        icon: 'h-10 w-10',
        'icon-sm': 'h-8 w-8 rounded-md',
        'icon-xs': 'h-7 w-7 rounded-md',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);
