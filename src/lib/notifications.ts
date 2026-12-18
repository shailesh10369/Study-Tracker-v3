import { defaults, type Preferences } from '@/features/records/usePreferences';
import { timeToMinutes, getKolkataMinutes } from './date-utils';
let prefs = defaults;
export function configureAlerts(value: Preferences) {
  prefs = value;
}
export function isQuiet(p: Preferences, time: number) {
  const a = timeToMinutes(p.quietStart),
    b = timeToMinutes(p.quietEnd);
  return a > b ? time >= a || time < b : time >= a && time < b;
}
export type NotificationPermissionState = NotificationPermission | 'unsupported';

export function browserNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (!browserNotificationsSupported()) return 'unsupported';
  return Notification.permission;
}

/** Must only be called from a direct user action (for example, a button). */
export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (!browserNotificationsSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

/**
 * Shows a browser notification when permission is already granted. This only
 * works while the browser is running; no push service is used.
 */
export function notifyBrowser(title: string, body: string, tag?: string): boolean {
  if (isQuiet(prefs, getKolkataMinutes())) return false;
  if (prefs.sound && typeof AudioContext !== 'undefined') {
    try {
      const context = new AudioContext(),
        osc = context.createOscillator(),
        vol = context.createGain();
      vol.gain.value = 0.09;
      vol.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.4);
      osc.frequency.value = 740;
      osc.connect(vol);
      vol.connect(context.destination);
      osc.onended = () => void context.close();
      osc.start();
      osc.stop(context.currentTime + 0.41);
    } catch {
      /* Sound may require a gesture. */
    }
  }
  if (!browserNotificationsSupported() || Notification.permission !== 'granted') return false;
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') return false;
  try {
    const icon = new URL('icons/icon-192.png', document.baseURI).href;
    const options = { body, icon, badge: icon, tag, silent: !prefs.sound };
    if (navigator.serviceWorker?.controller) {
      void navigator.serviceWorker.ready.then((r) => r.showNotification(title, options)).catch(() => undefined);
      return true;
    }
    const notification = new Notification(title, options);
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
    return true;
  } catch {
    return false;
  }
}
