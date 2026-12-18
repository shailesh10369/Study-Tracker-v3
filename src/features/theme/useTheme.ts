import { createContext, useContext } from 'react';
import type { ThemePreference } from '@/types/database.types';
import type { PaletteId, ThemeMode as ResolvedTheme } from './palettes';
export interface ThemeContextValue {
  preference: ThemePreference;
  resolved: ResolvedTheme;
  palette: PaletteId;
  setPreference: (next: ThemePreference, options?: { transition?: boolean }) => void;
  setPalette: (next: PaletteId, options?: { transition?: boolean }) => void;
}
export const ThemeContext = createContext<ThemeContextValue | null>(null);
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
