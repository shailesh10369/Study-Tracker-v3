import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/useToast';
import { useTheme } from '@/features/theme/useTheme';
import type { PaletteId } from '@/features/theme/palettes';
import { useSettings } from '@/hooks/useStudyData';
import { queryKeys, updateSettings } from '@/lib/database';
import { toAppError } from '@/lib/errors';
import type { ThemePreference, UserSettings } from '@/types/database.types';

/** Theme actions shared by the header picker, toggle and Settings. The
 *  dark/light/system mode syncs to user_settings. The color palette is saved
 *  on this device so it works with the existing settings schema. */
export function useThemePreference() {
  const { user } = useAuth();
  const { preference, resolved, palette, setPreference, setPalette } = useTheme();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const changeTheme = useCallback(
    async (next: ThemePreference) => {
      const previous = preference;
      setPreference(next);
      if (!user) return;
      try {
        const updated = await updateSettings(user.id, { theme: next });
        queryClient.setQueryData<UserSettings>(queryKeys.settings(user.id), updated);
      } catch (error) {
        setPreference(previous, { transition: false });
        toast({
          variant: 'error',
          title: 'Theme preference was not saved',
          description: toAppError(error).userMessage,
        });
      }
    },
    [preference, queryClient, setPreference, toast, user],
  );

  const changePalette = useCallback(
    (next: PaletteId) => {
      setPalette(next);
    },
    [setPalette],
  );

  const toggleTheme = useCallback(() => {
    void changeTheme(resolved === 'dark' ? 'light' : 'dark');
  }, [changeTheme, resolved]);

  return { preference, resolved, palette, changeTheme, changePalette, toggleTheme };
}

/** Applies the light/dark mode saved in user_settings once after login. */
export function ThemeHydrator() {
  const { data: settings } = useSettings();
  const { setPreference } = useTheme();
  const appliedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!settings?.user_id || appliedFor.current === settings.user_id) return;
    appliedFor.current = settings.user_id;
    const stored = settings.theme;
    if (stored === 'dark' || stored === 'light' || stored === 'system') {
      setPreference(stored, { transition: false });
    }
  }, [settings, setPreference]);

  return null;
}
