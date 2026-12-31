import { DeleteAccount } from './DeleteAccount';
import { ScheduleSettings } from './ScheduleSettings';
import { Personal, Storage } from './Personal';
import { supabaseConfig } from '@/lib/supabase';
import { useEffect, useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Bell, BellOff, LogOut, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PillTabs } from '@/components/ui/pill-tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { useSync } from '@/features/sync/useSync';
import { PaletteGrid } from '@/components/theme/PalettePicker';
import { useThemePreference } from '@/features/theme/useThemePreference';
import { useProfile, useSettings } from '@/hooks/useStudyData';
import { queryKeys, updateDisplayName, updateSettings } from '@/lib/database';
import { formatTimestampKolkata } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermissionState,
} from '@/lib/notifications';
import { cn, pluralize } from '@/lib/utils';
import type { Profile, ThemePreference, UserSettings } from '@/types/database.types';
import { DataPanel } from './DataPanel';
import { MigrationPanel } from './MigrationPanel';

type SettingsTab = 'account' | 'timetable' | 'study' | 'preferences' | 'backup' | 'migration';

const TABS: { value: SettingsTab; label: string }[] = [
  { value: 'account', label: 'Account' },
  { value: 'timetable', label: 'Timetable' },
  { value: 'study', label: 'Study & alerts' },
  { value: 'preferences', label: 'Preferences' },
  { value: 'backup', label: 'Backup & data' },
  { value: 'migration', label: 'Migration' },
];

const THEME_OPTIONS: {
  value: ThemePreference;
  label: string;
  icon: LucideIcon;
}[] = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
];

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const { user, signOut } = useAuth();
  const sync = useSync();
  const { toast } = useToast();
  const [tab, setTab] = useState<SettingsTab>('account');
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const queued = sync.pendingCount + sync.failedCount;

  useEffect(() => {
    if (!open) {
      setConfirmSignOut(false);
      setTab('account');
    }
  }, [open]);

  const doSignOut = async () => {
    setSigningOut(true);
    try {
      await signOut();
      onOpenChange(false);
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not sign out',
        description: toAppError(error).userMessage,
      });
    } finally {
      setSigningOut(false);
    }
  };

  const handleSignOutClick = () => {
    if (queued > 0) {
      setConfirmSignOut(true);
      return;
    }
    void doSignOut();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="!max-w-6xl settings-frame">
        <DialogHeader className="settings-heading">
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>Manage your profile, study goals, display and backups.</DialogDescription>
        </DialogHeader>

        <div className="settings-nav">
          <PillTabs
            options={TABS}
            value={tab}
            onChange={setTab}
            layoutId="settings-tab-pill"
            ariaLabel="Settings sections"
            className="self-start"
          />
        </div>
        <div key={tab} className="settings-view min-h-0 min-w-0">
          <div className="settings-inner" data-panel={tab}>
            {tab === 'timetable' && <ScheduleSettings />}
            {tab === 'account' ? (
              <AccountPanel
                userId={user?.id ?? ''}
                email={user?.email ?? ''}
                queued={queued}
                confirmSignOut={confirmSignOut}
                signingOut={signingOut}
                onSignOutClick={handleSignOutClick}
                onCancelSignOut={() => setConfirmSignOut(false)}
                onConfirmSignOut={() => void doSignOut()}
              />
            ) : null}
            {tab === 'study' && <Personal />}
            {tab === 'preferences' ? <PreferencesPanel /> : null}
            {tab === 'backup' ? (
              <>
                <Storage />
                <DataPanel />
              </>
            ) : null}
            {tab === 'migration' ? <MigrationPanel /> : null}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------
interface AccountPanelProps {
  userId: string;
  email: string;
  queued: number;
  confirmSignOut: boolean;
  signingOut: boolean;
  onSignOutClick: () => void;
  onCancelSignOut: () => void;
  onConfirmSignOut: () => void;
}

function AccountPanel({
  userId,
  email,
  queued,
  confirmSignOut,
  signingOut,
  onSignOutClick,
  onCancelSignOut,
  onConfirmSignOut,
}: AccountPanelProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: profile } = useProfile();
  const [displayName, setDisplayName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDisplayName(profile?.display_name ?? '');
  }, [profile?.display_name]);

  const { requestPasswordReset } = useAuth();
  const [resetState, setResetState] = useState<'idle' | 'sending' | 'sent'>('idle');
  async function sendReset() {
    if (!email || resetState !== 'idle') return;
    setResetState('sending');
    try {
      await requestPasswordReset(email);
      setResetState('sent');
    } catch (error) {
      setResetState('idle');
      toast({
        variant: 'error',
        title: 'Could not send reset link',
        description: toAppError(error).userMessage,
      });
    }
  }

  const saveName = async (event: FormEvent) => {
    event.preventDefault();
    if (displayName.trim().length > 60) {
      toast({
        variant: 'warning',
        title: 'Keep your name under 60 characters.',
      });
      return;
    }
    setSaving(true);
    try {
      const updated = await updateDisplayName(userId, displayName);
      queryClient.setQueryData<Profile | null>(queryKeys.profile(userId), updated);
      toast({ variant: 'success', title: 'Name updated' });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not update your name',
        description: toAppError(error).userMessage,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <h3 className="text-[13px] font-semibold text-ink">Your account</h3>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
          {supabaseConfig.configured ? 'Signed in as ' + email : 'Local profile · saved in this browser.'}
        </p>
        <form onSubmit={saveName} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <label className="min-w-0 flex-1">
            <span className="label">Display name</span>
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              maxLength={60}
              placeholder="How should Study Tracker greet you?"
              className="field"
              autoComplete="name"
            />
          </label>
          <Button type="submit" variant="secondary" loading={saving} className="sm:mb-[1px]">
            Save name
          </Button>
        </form>
        {supabaseConfig.configured && email && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
            <div className="min-w-0 flex-1 basis-44">
              <h3 className="text-sm font-semibold">Forgot password?</h3>
              <p role="status" className="mt-1 break-words text-xs text-muted">
                {resetState === 'sent'
                  ? 'Check your inbox and spam folder for the reset link.'
                  : 'Send a password reset link to ' + email + '.'}
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              loading={resetState === 'sending'}
              disabled={resetState !== 'idle'}
              onClick={sendReset}
            >
              {resetState === 'sent' ? 'Link sent' : 'Send reset link'}
            </Button>
          </div>
        )}
      </section>

      {supabaseConfig.configured && (
        <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
          <h3 className="text-[13px] font-semibold text-ink">Sign out</h3>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
            Signing out removes the saved login from this browser. Your study data stays in Supabase and comes
            back when you sign in again.
          </p>
          {confirmSignOut ? (
            <div className="mt-3 rounded-xl border border-warning/30 bg-warning/[0.07] p-3">
              <p className="text-[12px] font-medium text-ink">
                {queued} {pluralize(queued, 'change')} {queued === 1 ? 'has' : 'have'} not synced yet.
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                Queued changes stay on this device and sync only after you sign in again as the same user in
                this browser. Sync them first if you are signing out on a shared device.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="secondary" onClick={onCancelSignOut} disabled={signingOut}>
                  Stay signed in
                </Button>
                <Button size="sm" variant="danger" loading={signingOut} onClick={onConfirmSignOut}>
                  <LogOut className="h-3.5 w-3.5" /> Sign out anyway
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="secondary" className="mt-3" onClick={onSignOutClick} loading={signingOut}>
              {!signingOut ? <LogOut className="h-4 w-4" /> : null} Sign out
            </Button>
          )}
        </section>
      )}
      {supabaseConfig.configured && email && userId && (
        <DeleteAccount key={userId} email={email} userId={userId} queued={queued} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------
type NumericKey =
  | 'pomodoro_focus_minutes'
  | 'pomodoro_short_break_minutes'
  | 'pomodoro_long_break_minutes'
  | 'default_mock_duration_minutes'
  | 'default_analysis_minutes'
  | 'notify_before_minutes';

const NUMBER_FIELDS: {
  key: NumericKey;
  label: string;
  hint: string;
  min: number;
  max: number;
}[] = [
  {
    key: 'pomodoro_focus_minutes',
    label: 'Pomodoro focus',
    hint: '5–90 minutes',
    min: 5,
    max: 90,
  },
  {
    key: 'pomodoro_short_break_minutes',
    label: 'Short break',
    hint: '1–30 minutes',
    min: 1,
    max: 30,
  },
  {
    key: 'pomodoro_long_break_minutes',
    label: 'Long break',
    hint: '5–60 minutes',
    min: 5,
    max: 60,
  },
  {
    key: 'default_mock_duration_minutes',
    label: 'Mock duration',
    hint: '10–300 minutes',
    min: 10,
    max: 300,
  },
  {
    key: 'default_analysis_minutes',
    label: 'Mock analysis',
    hint: '10–300 minutes',
    min: 10,
    max: 300,
  },
  {
    key: 'notify_before_minutes',
    label: 'Remind before activity',
    hint: '1–60 minutes',
    min: 1,
    max: 60,
  },
];

function PreferencesPanel() {
  const { user } = useAuth();
  const userId = user?.id ?? '';
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data: settings, isLoading } = useSettings();
  const { preference, changeTheme } = useThemePreference();

  const [values, setValues] = useState<Record<NumericKey, string>>({
    pomodoro_focus_minutes: '25',
    pomodoro_short_break_minutes: '5',
    pomodoro_long_break_minutes: '15',
    default_mock_duration_minutes: '60',
    default_analysis_minutes: '90',
    notify_before_minutes: '10',
  });
  const [weekStartsOn, setWeekStartsOn] = useState('1');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [permission, setPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermission(),
  );
  const [initializedFor, setInitializedFor] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!settings || initializedFor === settings.updated_at) return;
    setValues({
      pomodoro_focus_minutes: String(settings.pomodoro_focus_minutes),
      pomodoro_short_break_minutes: String(settings.pomodoro_short_break_minutes),
      pomodoro_long_break_minutes: String(settings.pomodoro_long_break_minutes),
      default_mock_duration_minutes: String(settings.default_mock_duration_minutes),
      default_analysis_minutes: String(settings.default_analysis_minutes),
      notify_before_minutes: String(settings.notify_before_minutes),
    });
    setWeekStartsOn(String(settings.week_starts_on));
    setNotificationsEnabled(Boolean(settings.notifications_enabled));
    setPermission(getNotificationPermission());
    setInitializedFor(settings.updated_at);
  }, [settings, initializedFor]);

  const handleNotificationsToggle = async (checked: boolean) => {
    if (!checked) {
      setNotificationsEnabled(false);
      return;
    }
    const current = getNotificationPermission();
    if (current === 'granted') {
      setNotificationsEnabled(true);
      return;
    }
    if (current === 'unsupported') {
      toast({
        variant: 'warning',
        title: 'This browser does not support notifications.',
      });
      return;
    }
    if (current === 'denied') {
      toast({
        variant: 'warning',
        title: 'Notifications are blocked in this browser',
        description: 'Allow notifications for this site in your browser settings, then try again.',
      });
      setPermission(current);
      return;
    }
    const next = await requestNotificationPermission();
    setPermission(next);
    if (next === 'granted') {
      setNotificationsEnabled(true);
    } else {
      setNotificationsEnabled(false);
      toast({
        variant: 'info',
        title: 'Notification permission was not granted',
        description: 'In-app reminders still work while Study Tracker is open.',
      });
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const parsed: Partial<Record<NumericKey, number>> = {};
    for (const field of NUMBER_FIELDS) {
      const raw = values[field.key].trim();
      const number = Number(raw);
      if (!raw || !Number.isInteger(number) || number < field.min || number > field.max) {
        toast({
          variant: 'warning',
          title: `${field.label} must be a whole number between ${field.min} and ${field.max}.`,
        });
        return;
      }
      parsed[field.key] = number;
    }
    if (notificationsEnabled && getNotificationPermission() !== 'granted') {
      setPermission(getNotificationPermission());
      toast({
        variant: 'warning',
        title: 'Allow browser notifications before enabling them.',
        description: 'Turn the switch off to save without browser notifications.',
      });
      return;
    }
    setSaving(true);
    try {
      const updated = await updateSettings(userId, {
        ...(parsed as Required<typeof parsed>),
        week_starts_on: Number(weekStartsOn),
        notifications_enabled: notificationsEnabled,
      } satisfies Partial<UserSettings>);
      queryClient.setQueryData<UserSettings>(queryKeys.settings(userId), updated);
      setInitializedFor(updated.updated_at);
      toast({ variant: 'success', title: 'Preferences saved' });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not save preferences',
        description: toAppError(error).userMessage,
      });
    } finally {
      setSaving(false);
    }
  };

  if (isLoading && !settings) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-24 rounded-2xl" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    );
  }
  if (!settings) {
    return (
      <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-faint">
        Settings could not be loaded. Close and open this window to try again.
      </p>
    );
  }

  return (
    <form onSubmit={save} className="space-y-4" noValidate>
      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <h3 className="text-[13px] font-semibold text-ink">Appearance</h3>
        <p className="mt-0.5 text-[11.5px] text-muted">
          Dark, light and auto sync to your account. The color theme is saved on this device.
        </p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {THEME_OPTIONS.map((option) => {
            const active = preference === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                onClick={() => void changeTheme(option.value)}
                className={cn(
                  'focus-ring flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-[12.5px] font-medium transition-colors',
                  active
                    ? 'border-accent/40 bg-accent/10 text-accent'
                    : 'border-line bg-surface text-muted hover:border-faint/40 hover:text-ink',
                )}
              >
                <option.icon className="h-4 w-4" />
                {option.label}
              </button>
            );
          })}
        </div>
        <div className="mt-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-faint">Color theme</p>
            <span className="text-[10.5px] text-faint">6 palettes · works in dark and light</span>
          </div>
          <PaletteGrid columns={3} className="mt-2" />
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <h3 className="text-[13px] font-semibold text-ink">Timer & mock defaults</h3>
        <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
          These only prefill new timers and mocks. They never change saved sessions or existing records.
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {NUMBER_FIELDS.slice(0, 5).map((field) => (
            <label key={field.key} className="block">
              <span className="label">{field.label}</span>
              <div className="relative">
                <input
                  type="number"
                  inputMode="numeric"
                  min={field.min}
                  max={field.max}
                  value={values[field.key]}
                  onChange={(event) =>
                    setValues((prev) => ({
                      ...prev,
                      [field.key]: event.target.value,
                    }))
                  }
                  className="field pr-10 font-mono tabular-nums"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-faint">
                  min
                </span>
              </div>
              <span className="mt-1 block text-[10px] text-faint">{field.hint}</span>
            </label>
          ))}
          <label className="block">
            <span className="label">Week starts on</span>
            <select
              value={weekStartsOn}
              onChange={(event) => setWeekStartsOn(event.target.value)}
              className="field"
            >
              <option value="1">Monday</option>
              <option value="0">Sunday</option>
            </select>
            <span className="mt-1 block text-[10px] text-faint">Used by weekly totals</span>
          </label>
        </div>
      </section>

      <section className="rounded-2xl border border-line bg-surface-2/30 p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
              {notificationsEnabled ? (
                <Bell className="h-4 w-4 text-accent" />
              ) : (
                <BellOff className="h-4 w-4 text-faint" />
              )}
              Reminders
            </h3>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              In-app reminders appear while Study Tracker is open. Browser notifications are optional and only
              work while the browser is running. No push service or paid messaging service is used.
            </p>
          </div>
          <Switch
            checked={notificationsEnabled}
            onCheckedChange={(checked) => void handleNotificationsToggle(checked)}
            ariaLabel="Enable reminders"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="block w-[190px]">
            <span className="label">Remind me before</span>
            <div className="relative">
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={60}
                value={values.notify_before_minutes}
                onChange={(event) =>
                  setValues((prev) => ({
                    ...prev,
                    notify_before_minutes: event.target.value,
                  }))
                }
                className="field pr-10 font-mono tabular-nums"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-faint">
                min
              </span>
            </div>
          </label>
          <div className="flex-1 basis-[200px] space-y-1 text-[11px] leading-relaxed">
            <p className="text-muted">
              Browser permission:{' '}
              <span
                className={cn(
                  'font-medium',
                  permission === 'granted'
                    ? 'text-success'
                    : permission === 'denied'
                      ? 'text-danger'
                      : 'text-muted',
                )}
              >
                {permission === 'granted'
                  ? 'Allowed'
                  : permission === 'denied'
                    ? 'Blocked in browser settings'
                    : permission === 'unsupported'
                      ? 'Not supported in this browser'
                      : 'Not requested yet'}
              </span>
            </p>
            {notificationsEnabled ? (
              <p className="text-faint">
                {permission === 'granted'
                  ? 'In-app toasts and browser notifications (when the tab is hidden) will be used.'
                  : 'Reminders are on, but the browser permission is not granted yet.'}
              </p>
            ) : (
              <p className="text-faint">Reminders are off. Only in-app confirmations will appear.</p>
            )}
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between gap-3">
        <p className="text-[10.5px] text-faint">
          Saved {settings.updated_at ? formatTimestampKolkata(settings.updated_at) : '—'} · theme is saved
          instantly
        </p>
        <Button type="submit" loading={saving}>
          Save preferences
        </Button>
      </div>
    </form>
  );
}
