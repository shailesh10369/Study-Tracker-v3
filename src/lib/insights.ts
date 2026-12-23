import type { Task } from '@/types/database.types';
import type { Practice } from '@/features/notebooks/notebooks';
import type { Round } from '@/features/subjects/drill';
import { formatTime12h, timeToMinutes, getTodayKey, getKolkataMinutes } from './date-utils';

// Require repeated observations on separate days before recommending a plan change.
export function recurringMiss(tasks: Task[], today = getTodayKey(), minutes = getKolkataMinutes()) {
  const groups = new Map<string, { dates: Set<string>; missed: number; total: number }>();
  for (const t of tasks) {
    if (
      t.is_break ||
      !t.activity_name ||
      t.status === 'rescheduled' ||
      t.scheduled_date > today ||
      (t.scheduled_date === today && timeToMinutes(t.scheduled_end) > minutes)
    )
      continue;
    const key = t.activity_name + ' at ' + formatTime12h(t.scheduled_start);
    const item = groups.get(key) ?? { dates: new Set<string>(), total: 0, missed: 0 };
    item.dates.add(t.scheduled_date);
    item.total++;
    if (['not_done', 'skipped', 'slept', 'distracted'].includes(t.status)) item.missed++;
    groups.set(key, item);
  }
  const finding = [...groups.entries()]
    .filter(([, v]) => v.dates.size >= 3 && v.missed >= 2 && v.missed / v.total >= 0.5)
    .sort((a, b) => b[1].missed - a[1].missed)[0];
  return finding
    ? 'You missed ' +
        finding[1].missed +
        ' of ' +
        finding[1].total +
        ' sessions for ' +
        finding[0] +
        '. Try moving this block in Study Plan.'
    : null;
}

// Compare a category to the other answered questions, removing idle pauses and skips.
export function paceSuggestion(rounds: Round[]) {
  const groups = new Map<string, { ms: number; count: number }>();
  let total = 0,
    count = 0;
  for (const r of rounds)
    for (const a of r.answers ?? []) {
      if (!a.category || a.outcome === 'skipped' || !(a.ms > 0 && a.ms <= 120000)) continue;
      const item = groups.get(a.category) ?? { ms: 0, count: 0 };
      item.ms += a.ms;
      item.count++;
      total += a.ms;
      count++;
      groups.set(a.category, item);
    }
  const ranked = [...groups]
    .filter(([, r]) => r.count >= 8 && count - r.count >= 8)
    .sort(([, a], [, b]) => b.ms / b.count - a.ms / a.count);
  if (!ranked.length) return null;
  const [name, item] = ranked[0];
  const average = item.ms / item.count,
    rest = (total - item.ms) / (count - item.count);
  if (average < 1.3 * rest || average - rest < 1000) return null;
  return (
    name +
    ' averaged ' +
    (average / 1000).toFixed(1) +
    ' s across ' +
    item.count +
    ' attempts. Other categories averaged ' +
    (rest / 1000).toFixed(1) +
    ' s. Try a short, untimed set to practise the steps.'
  );
}

export function practiceStats(tasks: Task[], logs: Practice[], rounds: Round[]) {
  const totals = new Map<string, { name: string; correct: number; attempts: number }>();
  function record(name: string, correct: number, attempts: number) {
    const row = totals.get(name) ?? { name, correct: 0, attempts: 0 };
    row.correct += correct;
    row.attempts += attempts;
    totals.set(name, row);
  }
  const hours = Array.from({ length: 24 }, (_, h) => ({ hour: formatTime12h(h + ':00'), minutes: 0 }));
  let sleep = 0,
    distraction = 0,
    pending = 0,
    manual = 0;
  for (const t of tasks) {
    if (t.is_break) continue;
    if (t.status === 'slept') sleep += t.lost_minutes ?? 0;
    if (t.status === 'distracted') distraction += t.lost_minutes ?? 0;
    if (['partial', 'pending'].includes(t.status)) pending++;
    manual += t.attempted_questions;
    hours[Math.floor(timeToMinutes(t.scheduled_start) / 60)].minutes += t.actual_minutes;
  }
  const practice = logs.reduce((n, r) => {
    record(r.topic, r.correct, r.attempted);
    return n + r.attempted;
  }, 0);
  let right = 0,
    wrong = 0,
    elapsed = 0;
  const trend = rounds
    .slice()
    .sort((a, b) => a.at - b.at)
    .map((r) => {
      right += r.right;
      wrong += r.wrong;
      elapsed += r.elapsed;
      if (r.answers?.length)
        for (const a of r.answers) {
          if (a.outcome !== 'skipped') record(a.category ?? r.mode, Number(a.outcome === 'correct'), 1);
        }
      else record(r.mode, r.right, r.right + r.wrong);
      return {
        at: r.at,
        accuracy: r.right + r.wrong ? Math.round((100 * r.right) / (r.right + r.wrong)) : null,
        speed: r.elapsed > 0 ? Number((((r.right + r.wrong) * 60) / r.elapsed).toFixed(1)) : null,
      };
    });
  const weak = [...totals.values()]
    .filter((t) => t.attempts >= 5 && t.correct / t.attempts < 0.85)
    .sort((a, b) => a.correct / a.attempts - b.correct / b.attempts)
    .slice(0, 5);
  return { practice, manual, pending, sleep, distraction, hours, weak, trend, right, wrong, elapsed };
}
