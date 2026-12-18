import { LOCAL_ID } from '@/lib/localId';
import { getTodayKey } from '@/lib/date-utils';

export const modes = [
  'Mixed',
  'Tables',
  'Addition',
  'Subtraction',
  'Multiplication',
  'Division',
  'Squares',
  'Cubes',
  'Square roots',
  'Cube roots',
  'Fractions',
  'Percentages',
  'Simplification',
  'Approximation',
  'Missing number',
] as const;
export const levels = ['Beginner', 'Easy', 'Intermediate', 'Banking Prelims', 'Banking Mains', 'Custom'] as const;
export const challenges = [
  'Practice',
  'Survival',
  'Accuracy challenge',
  'Daily challenge',
  'Mistake revision',
] as const;
export type DrillConfig = {
  game?: import('./arcade').Game;
  mode: (typeof modes)[number] | 'Weak questions' | 'Previous mistakes';
  level: (typeof levels)[number];
  challenge: (typeof challenges)[number];
  seconds: number;
  count: number;
  min: number;
  max: number;
  multiplier: number;
  selected?: number[];
};
export type Question = {
  text: string;
  answer: number;
  category?: string;
  solution?: string;
  hint?: string;
  tolerance?: number;
};
export type Answer = Question & {
  entered: string;
  ms: number;
  outcome: 'correct' | 'incorrect' | 'skipped';
};
export type Round = {
  at: number;
  mode: string;
  seconds: number;
  right: number;
  wrong: number;
  skipped: number;
  elapsed: number;
  streak: number;
  missed: Question[];
  config?: DrillConfig;
  answers?: Answer[];
  gameResult?: string;
};
export type MathPreferences = {
  matrix?: [number, number, number];
  size?: number;
  Squares?: number[];
  Cubes?: number[];
  favourite?: DrillConfig;
  shortcut?: string;
  keypad?: boolean;
};
export function readPreferences(id: string): MathPreferences {
  try {
    return JSON.parse(localStorage.getItem('bp.math.' + id) || '{}') ?? {};
  } catch {
    return {};
  }
}
export function persistPreferences(id: string, values: MathPreferences) {
  try {
    localStorage.setItem('bp.math.' + id, JSON.stringify({ ...readPreferences(id), ...values }));
    window.dispatchEvent(new Event('bp-study-change'));
    return true;
  } catch {
    return false;
  }
}
export function defaults(id: string) {
  try {
    const data = JSON.parse(localStorage.getItem('bp.defaults.' + id) || '{}');
    return {
      mode: modes.find((m) => m === data.mode) ?? 'Mixed',
      seconds: [30, 60, 120, 300].find((t) => t === data.seconds) ?? 0,
      target: Number(data.target) > 0 ? Number(data.target) : 0,
    };
  } catch {
    return { mode: 'Mixed' as const, seconds: 0, target: 0 };
  }
}
export function initialConfig(id: string): DrillConfig {
  const { mode, seconds } = defaults(id);
  return {
    mode,
    seconds,
    count: 0,
    challenge: 'Practice',
    level: 'Intermediate',
    min: 2,
    max: 30,
    multiplier: 10,
  };
}
export const integer = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));
export function parseAnswer(raw: string): number | null {
  const parts = raw.trim().replace(',', '.').split('/');
  if (parts.length > 2 || parts.some((p) => !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(p.trim()))) return null;
  if (parts.some((p) => !Number.isFinite(Number(p)))) return null;
  const n = Number(parts[0]) / Number(parts[1] ?? 1);
  return Number.isFinite(n) ? n : null;
}
export function matches(q: Question, raw: string) {
  const n = parseAnswer(raw);
  if (n === null) return false;
  // A fraction claims an exact ratio. Only a rounded decimal gets the
  // half-unit tolerance stated in the question.
  const epsilon = Number.EPSILON * Math.max(1, Math.abs(q.answer)) * 2;
  return Math.abs(q.answer - n) <= (raw.includes('/') ? 0 : (q.tolerance ?? 0)) + epsilon;
}
export function expected(q: Question) {
  return q.tolerance && Number(q.answer.toFixed(3)) !== q.answer
    ? '≈ ' + Number(q.answer.toFixed(3))
    : String(q.answer);
}
export function accuracy(r: Pick<Round, 'right' | 'wrong'>) {
  return r.right + r.wrong ? Math.round((100 * r.right) / (r.right + r.wrong)) + '%' : '—';
}
// Keep the original signed-in 2.0 keys intact until the owner requests a merge.
// Standalone practice and the local-only profile retain their own storage.
export function practiceKey(id: string, field: string) {
  const account = id !== LOCAL_ID && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
  return (account ? 'bp.v3.' : 'bp.') + field + '.' + id;
}
export function readRounds(id: string, legacy = false): Round[] {
  try {
    const rows = JSON.parse(localStorage.getItem(legacy ? 'bp.rounds.' + id : practiceKey(id, 'rounds')) || '[]');
    return Array.isArray(rows) ? rows.filter((r) => r && Number.isFinite(r.at) && Array.isArray(r.missed)) : [];
  } catch {
    return [];
  }
}
export function saveRound(id: string, row: Round) {
  try {
    const rows = readRounds(id);
    localStorage.setItem(
      practiceKey(id, 'rounds'),
      JSON.stringify([row, ...rows.filter((r) => r.at !== row.at)].slice(0, 100)),
    );
    window.dispatchEvent(new Event('bp-study-change'));
    return true;
  } catch {
    return false;
  }
}
export function todayCount(rows: Round[]) {
  const today = getTodayKey();
  return rows.reduce((n, r) => n + (getTodayKey(new Date(r.at)) === today ? r.right + r.wrong : 0), 0);
}
export function generate(c: DrillConfig): Question {
  const category = c.mode === 'Mixed' ? modes[integer(1, modes.length - 1)] : c.mode;
  const level = levels.indexOf(c.level);
  const custom = c.level === 'Custom';
  const small = custom ? c.min : 2;
  const large = custom ? c.max : [10, 30, 99, 250, 999][level];
  const pick = (cap = large) => integer(small, custom ? large : Math.min(large, cap));
  const a = pick(),
    b = pick(),
    d = pick([5, 10, 20, 50, 99][level]);
  const n = c.selected?.length
    ? c.selected[integer(0, c.selected.length - 1)]
    : pick(category.startsWith('Cube') ? [5, 12, 20, 30, 50][level] : [10, 20, 40, 60, 100][level]);
  const make = (text: string, answer: number, solution: string, hint?: string, tolerance?: number): Question => ({
    category,
    text,
    answer,
    solution,
    hint,
    tolerance,
  });
  const product = (x: number, y: number) => {
    const base = Math.round(x / 10) * 10;
    return make(
      x + ' × ' + y,
      x * y,
      base && base !== x
        ? base + ' × ' + y + (x > base ? ' + ' : ' − ') + Math.abs(x - base) + ' × ' + y + ' = ' + x * y
        : 'Double ' + x + ' for each factor of two, or add ' + x + ' a total of ' + y + ' times.',
    );
  };
  switch (category) {
    case 'Squares':
      return make(n + '²', n * n, n + ' × ' + n + ' = ' + n * n);
    case 'Cubes':
      return make(n + '³', n ** 3, n + '² × ' + n + ' = ' + n * n + ' × ' + n);
    case 'Square roots':
      return make('√' + n ** 2, n, n + ' × ' + n + ' = ' + n ** 2);
    case 'Cube roots':
      return make('∛' + n ** 3, n, n + '³ = ' + n ** 3);
    case 'Addition':
      return make(a + ' + ' + b, a + b, a + Math.floor(b / 10) * 10 + ' + ' + (b % 10) + ' = ' + (a + b));
    case 'Subtraction': {
      const x = Math.max(a, b),
        y = Math.min(a, b);
      return make(x + ' − ' + y, x - y, 'Check by adding back ' + y + ' to ' + (x - y) + ' to get ' + x + '.');
    }
    case 'Multiplication':
      return product(a, d);
    case 'Division':
      return make(a * d + ' ÷ ' + d, a, d + ' × ' + a + ' = ' + a * d);
    case 'Fractions': {
      const den = custom ? d : integer(2, [5, 8, 12, 20, 30][level]);
      const num = custom ? a : integer(1, den - 1);
      return make(
        num + ' / ' + den,
        num / den,
        'Divide ' + num + ' by ' + den + '. An equivalent fraction works too.',
        'Decimal to 3 places or an equivalent fraction',
        0.0005,
      );
    }
    case 'Percentages': {
      const rate = custom
        ? a
        : [10, 50, 25, 20, 5, 15, 12.5, 35, 62.5, 87.5][integer(0, 2 + level + Math.floor(level / 1.3))];
      const base = custom ? b : b * (level < 2 ? 20 : 4);
      return make(rate + '% of ' + base, (rate * base) / 100, rate + ' × ' + base + ' ÷ 100');
    }
    case 'Simplification':
      return make(a + ' + ' + b + ' × ' + d, a + b * d, 'Multiply first, then add ' + a + ' to ' + b * d + '.');
    case 'Approximation': {
      // Work in hundredths so the half-up rule is independent of floating-point ties.
      const units = (a + b) * 100 + integer(1, 99) + integer(1, 99);
      const x = a * 100 + Math.min(99, Math.max(1, Math.floor((units - (a + b) * 100) / 2)));
      return make(
        (x / 100).toFixed(2) + ' + ' + ((units - x) / 100).toFixed(2),
        Math.floor((units + 50) / 100),
        'The sum is ' + (units / 100).toFixed(2) + '. Round the sum, with .5 up.',
        'Round the sum to the nearest integer (.5 up)',
      );
    }
    case 'Missing number':
      return make(
        '□ × ' + d + ' = ' + a * d,
        a,
        'Divide ' + a * d + ' by ' + d + ' to find the missing factor.',
        'Find □',
      );
    default:
      return product(custom ? a : pick([10, 20, 30, 40, 50][level]), integer(1, c.multiplier));
  }
}
export function toQuestion(q: Question): Question {
  const { text, answer, category, solution, hint, tolerance } = q;
  return { text, answer, category, solution, hint, tolerance };
}
export type Mastery = {
  q: Question;
  right: number;
  errors: number;
  streak: number;
  avgMs: number;
  last: number;
  due: number;
  weight: number;
};
export function mastery(rows: Round[], now = Date.now()) {
  const facts = new Map<string, Mastery>();
  for (const r of [...rows].reverse()) {
    const entries = r.answers ?? r.missed.map((q) => ({ ...q, outcome: 'incorrect', ms: 0 }));
    for (const a of entries) {
      const key = a.text;
      const fact = facts.get(key) ?? {
        q: toQuestion(a),
        right: 0,
        errors: 0,
        streak: 0,
        avgMs: 0,
        last: 0,
        due: 0,
        weight: 0,
      };
      const ok = a.outcome === 'correct';
      const count = fact.right + fact.errors;
      fact.avgMs = (count * fact.avgMs + a.ms) / (count + 1);
      fact.right += +ok;
      fact.errors += +!ok;
      fact.streak = ok ? fact.streak + 1 : 0;
      fact.last = r.at;
      fact.due = r.at + [0, 1, 3, 7, 14, 30][Math.min(5, fact.streak)] * 86400000;
      const pressure = Math.min(5, fact.avgMs / 5000);
      fact.weight = ((fact.errors * 3 + pressure + 1) / (1 + fact.streak)) * (fact.due <= now ? 3 : 1);
      facts.set(key, fact);
    }
  }
  return Array.from(facts.values()).sort((a, b) => b.weight - a.weight);
}
export function nextQuestion(config: DrillConfig, facts: Mastery[], recent: string[]): Question {
  const daily = config.challenge === 'Daily challenge';
  const weak = config.mode === 'Weak questions';
  if (facts.length && (weak || (daily && Math.random() < 0.65))) {
    let pool = facts.slice(0, 40).filter((f) => !recent.slice(-3).includes(f.q.text));
    if (!pool.length) pool = facts.filter((f) => f.q.text !== recent.at(-1));
    if (pool.length) {
      let index = Math.random() * pool.reduce((sum, f) => sum + f.weight, 0);
      return (pool.find((f) => (index -= f.weight) < 0) ?? pool[0]).q;
    }
  }
  const settings = weak || daily ? { ...config, mode: 'Mixed' as const, selected: undefined } : config;
  let item = generate(settings);
  for (let i = 0; i < 20 && item.text === recent.at(-1); i++) item = generate(settings);
  return item;
}
export function roundMetrics(r: Round) {
  const attempts = r.right + r.wrong;
  const total = attempts + r.skipped;
  const ms = r.answers?.reduce((n, a) => (a.outcome === 'skipped' ? n : n + a.ms), 0);
  return {
    total,
    attempts,
    perMinute: r.elapsed > 0 ? +((attempts * 60) / r.elapsed).toFixed(1) : 0,
    avg: ms !== undefined && attempts ? +(ms / 1000 / attempts).toFixed(2) : null,
  };
}
export function comparisons(r: Round, rows: Round[]) {
  if (!r.config || (!r.right && !r.wrong)) return null;
  // jsonb round-trips can reorder keys. Different selections have separate
  // records, regardless of whether the revision grid had been shuffled.
  const signature = (c: DrillConfig) =>
    JSON.stringify([
      c.game ?? 'Classic',
      c.mode,
      c.level,
      c.challenge,
      c.seconds,
      c.count,
      c.level === 'Custom' ? [c.min, c.max, c.selected?.slice().sort((a, b) => a - b)] : null,
      c.mode === 'Tables' || c.mode === 'Mixed' ? c.multiplier : null,
    ]);
  const key = signature(r.config);
  const same = rows
    .filter(
      (row) =>
        row.at < r.at &&
        row.right + row.wrong &&
        row.mode === r.mode &&
        row.config &&
        signature(row.config) === key,
    )
    .sort((a, b) => b.at - a.at);
  const rate = (row: Round) => (100 * row.right) / (row.right + row.wrong);
  return {
    best: Math.round(Math.max(...same.map(rate), rate(r))),
    change: same.length ? +(rate(r) - rate(same[0])).toFixed(1) : null,
  };
}
