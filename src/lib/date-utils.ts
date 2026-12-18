// All study dates, day boundaries and wall-clock helpers use Asia/Kolkata.
export const STUDY_TIMEZONE = 'Asia/Kolkata';

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns today's local study date in Asia/Kolkata as YYYY-MM-DD. */
export function getTodayKey(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: STUDY_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export function isValidDateKey(value: string | null | undefined): value is string {
  if (!value || !DATE_KEY_RE.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Date-only helpers use noon UTC so timezone offsets can never shift the day. */
export function dateKeyToUtcNoon(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function utcDateToKey(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysKey(dateKey: string, days: number): string {
  const date = dateKeyToUtcNoon(dateKey);
  date.setUTCDate(date.getUTCDate() + days);
  return utcDateToKey(date);
}

/** 0 = Sunday, 1 = Monday ... 6 = Saturday (same as PostgreSQL extract(dow)). */
export function getDayOfWeek(dateKey: string): number {
  return dateKeyToUtcNoon(dateKey).getUTCDay();
}

export function isWeekendKey(dateKey: string): boolean {
  const day = getDayOfWeek(dateKey);
  return day === 0 || day === 6;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function dayName(dateKey: string, short = false): string {
  const dow = getDayOfWeek(dateKey);
  return short ? DAY_SHORT[dow] : DAY_NAMES[dow];
}

export function formatShortDate(dateKey: string): string {
  const d = dateKeyToUtcNoon(dateKey);
  return `${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

export function formatMonthYear(dateKey: string): string {
  const d = dateKeyToUtcNoon(dateKey);
  return `${MONTH_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "Tuesday, 15 December 2026" */
export function formatLongDate(dateKey: string): string {
  const d = dateKeyToUtcNoon(dateKey);
  return `${DAY_NAMES[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_LONG[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function formatDayAndDate(dateKey: string): string {
  const d = dateKeyToUtcNoon(dateKey);
  return `${DAY_SHORT[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTH_SHORT[d.getUTCMonth()]}`;
}

export type RelativeDayLabel = 'Today' | 'Yesterday' | 'Tomorrow' | null;

export function relativeDayLabel(dateKey: string, todayKey = getTodayKey()): RelativeDayLabel {
  if (dateKey === todayKey) return 'Today';
  if (dateKey === addDaysKey(todayKey, -1)) return 'Yesterday';
  if (dateKey === addDaysKey(todayKey, 1)) return 'Tomorrow';
  return null;
}

export function dateKeyRange(startKey: string, endKey: string): string[] {
  const out: string[] = [];
  if (startKey > endKey) return out;
  let cur = startKey;
  let guard = 0;
  while (cur <= endKey && guard < 3700) {
    out.push(cur);
    cur = addDaysKey(cur, 1);
    guard += 1;
  }
  return out;
}

/** Monday-based week range (or Sunday when weekStartsOn = 0). */
export function getWeekRange(dateKey: string, weekStartsOn = 1): { start: string; end: string } {
  const dow = getDayOfWeek(dateKey);
  const diff = (dow - weekStartsOn + 7) % 7;
  const start = addDaysKey(dateKey, -diff);
  return { start, end: addDaysKey(start, 6) };
}

export function getMonthRange(dateKey: string): { start: string; end: string } {
  const [y, m] = dateKey.split('-').map(Number);
  const start = `${y}-${String(m).padStart(2, '0')}-01`;
  const endDate = new Date(Date.UTC(y, m, 0, 12));
  return { start, end: utcDateToKey(endDate) };
}

export function shiftMonth(dateKey: string, delta: number): string {
  const [y, m] = dateKey.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1, 12));
  return utcDateToKey(d);
}

/** Minutes since local midnight in Asia/Kolkata. */
export function getKolkataMinutes(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: STUDY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  return h * 60 + m;
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(total: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(total)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

/** "13:15:00" -> "1:15 PM" */
export function formatTime12h(time: string): string {
  const mins = timeToMinutes(time);
  const h24 = Math.floor(mins / 60) % 24;
  const m = mins % 60;
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatDuration(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`;
}

export function formatHoursDecimal(minutes: number): string {
  const h = Math.max(0, minutes) / 60;
  if (h === 0) return '0h';
  return `${h.toFixed(h >= 10 ? 0 : 1)}h`;
}

export function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export function getGreeting(now: Date = new Date()): string {
  const mins = getKolkataMinutes(now);
  if (mins < 12 * 60) return 'Good morning';
  if (mins < 17 * 60) return 'Good afternoon';
  return 'Good evening';
}

/** Formats an ISO timestamp in Asia/Kolkata, e.g. "15 Dec, 9:42 PM". */
export function formatTimestampKolkata(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: STUDY_TIMEZONE,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const day = get('day');
  const month = get('month');
  const h24 = Number(get('hour'));
  const minute = get('minute');
  const suffix = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${day} ${month}, ${h12}:${minute} ${suffix}`;
}

export function kolkataDateKeyFromTimestamp(iso: string): string {
  return getTodayKey(new Date(iso));
}

/** Relative label for "time ago" in simple text. */
export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return 'Never';
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export function nowIso(): string {
  return new Date().toISOString();
}
