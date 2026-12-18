import { flushSync } from 'react-dom';
import { Moon, Sun } from 'lucide-react';
import { useThemePreference } from '@/features/theme/useThemePreference';

export function ThemeToggle() {
  const { resolved, toggleTheme } = useThemePreference();
  const nextLabel = resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme';
  return (
    <button
      type="button"
      onClick={(e) => {
        const root = document.documentElement;
        if (
          !document.startViewTransition ||
          ['Reduced', 'Off'].includes(root.dataset.motion || '') ||
          matchMedia('(prefers-reduced-motion: reduce)').matches
        )
          return toggleTheme();
        const rect = e.currentTarget.getBoundingClientRect();
        root.style.setProperty('--wipe', rect.left + rect.width / 2 + 'px ' + (rect.top + rect.height / 2) + 'px');
        document.startViewTransition(() => flushSync(toggleTheme));
      }}
      aria-label={nextLabel}
      title={nextLabel}
      className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface/60 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
    >
      {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
