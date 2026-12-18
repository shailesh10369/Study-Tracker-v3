import { ThemeContext, type ThemeContextValue } from './useTheme';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { ThemePreference } from '@/types/database.types';
import { DEFAULT_PALETTE, isPaletteId, paletteThemeColor, type PaletteId, type ThemeMode } from './palettes';

type ResolvedTheme = ThemeMode;

const STORAGE_KEY = 'bankprep.theme';
const PALETTE_STORAGE_KEY = 'bankprep.theme.palette';

function systemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return true;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readPreference(): ThemePreference {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'dark' || stored === 'light' || stored === 'system') return stored;
  } catch {
    // localStorage can be blocked; default to the premium dark theme.
  }
  return 'dark';
}

function readPalette(): PaletteId {
  try {
    const stored = localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isPaletteId(stored)) return stored;
  } catch {
    // localStorage can be blocked; keep the default palette.
  }
  return DEFAULT_PALETTE;
}

function applyTheme(resolved: ResolvedTheme, palette: PaletteId): void {
  const root = document.documentElement;
  root.classList.toggle('dark', resolved === 'dark');
  root.classList.toggle('light', resolved === 'light');
  root.dataset.palette = palette;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', paletteThemeColor(palette, resolved));
}

function runThemeTransition(transition?: boolean): void {
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (
    transition === false ||
    reduceMotion ||
    (CSS.supports('selector(:active-view-transition)') &&
      document.documentElement.matches(':active-view-transition'))
  )
    return;
  const root = document.documentElement;
  root.classList.add('theme-transition');
  window.setTimeout(() => root.classList.remove('theme-transition'), 320);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(readPreference);
  const [palette, setPaletteState] = useState<PaletteId>(readPalette);
  const [systemDark, setSystemDark] = useState<boolean>(systemPrefersDark);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const resolved: ResolvedTheme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useEffect(() => {
    applyTheme(resolved, palette);
    try {
      localStorage.setItem(STORAGE_KEY, preference);
      localStorage.setItem(PALETTE_STORAGE_KEY, palette);
    } catch {
      // ignore storage failures
    }
  }, [resolved, preference, palette]);

  const setPreference = useCallback((next: ThemePreference, options?: { transition?: boolean }) => {
    runThemeTransition(options?.transition);
    setPreferenceState(next);
  }, []);

  const setPalette = useCallback((next: PaletteId, options?: { transition?: boolean }) => {
    runThemeTransition(options?.transition);
    setPaletteState(next);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({ preference, resolved, palette, setPreference, setPalette }),
    [preference, resolved, palette, setPreference, setPalette],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
