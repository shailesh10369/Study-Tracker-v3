import { games } from '@/features/subjects/arcade';
import { z } from 'zod';
import { isValidDateKey } from '@/lib/date-utils';
import { challenges, levels, modes } from '@/features/subjects/drill';
import { validSource } from '@/features/notebooks/notebooks';

// Validate all extensions before invoking the core restore RPC. A malformed record
// must not leave the profile half restored or create an unbounded matrix on render.
const date = z.string().refine(isValidDateKey);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const count = z.number().int().nonnegative();
const numeric = z.number().finite().nonnegative();
const strings = z.array(z.string());
const optionalText = z.string().optional();
const multiplier = z.union([z.literal(10), z.literal(12), z.literal(20)]);
const value = z.number().int().min(1).max(999);
const config = z
  .object({
    game: z.enum(games).optional(),
    mode: z.enum([...modes, 'Weak questions', 'Previous mistakes']),
    level: z.enum(levels),
    challenge: z.enum(challenges),
    seconds: count,
    count,
    min: value,
    max: value,
    multiplier,
    selected: z.array(value).max(1000).optional(),
  })
  .refine((c) => c.min <= c.max);
const question = z.object({
  text: z.string(),
  answer: z.number().finite(),
  category: optionalText,
  solution: optionalText,
  hint: optionalText,
  tolerance: numeric.optional(),
});
const round = z.object({
  at: count.max(8640000000000000),
  mode: z.string(),
  gameResult: z.string().optional(),
  right: count,
  wrong: count,
  skipped: count,
  seconds: numeric,
  elapsed: numeric,
  streak: count,
  missed: z.array(question),
  config: config.optional(),
  answers: z
    .array(
      question.extend({ ms: numeric, outcome: z.enum(['correct', 'incorrect', 'skipped']), entered: z.string() }),
    )
    .optional(),
});
const practice = z
  .object({
    slug: z.enum(['data-interpretation', 'reasoning']),
    date,
    topic: z.string(),
    sets: count,
    attempted: count.min(1),
    correct: count,
    wrong: count,
    minutes: numeric,
    difficult: z.boolean(),
    revision: z.union([date, z.literal('')]),
  })
  .refine((r) => r.sets <= r.attempted && r.correct + r.wrong === r.attempted);
const card = z.object({
  title: z.string(),
  detail: z.string(),
  date,
  due: date,
  level: count,
  bookmarked: z.boolean(),
  read: z.boolean().optional(),
  important: z.boolean().optional(),
  category: optionalText,
  url: z
    .string()
    .refine((s) => !s || validSource(s))
    .optional(),
  example: optionalText,
  explanation: optionalText,
  hinglish: optionalText,
  synonyms: optionalText,
  antonyms: optionalText,
  reviewed: date.optional(),
});
const preferences = z
  .object({
    image: z
      .string()
      .max(410000)
      .refine((s) => !s || /^data:image\/(png|jpeg|webp);base64,/i.test(s)),
    exams: strings,
    weeklyTopics: z.record(z.string(), z.array(z.string().max(120)).length(7)),
    dates: z.record(z.string(), z.string()),
    goal: count.min(1).max(1440),
    score: count.min(1).max(100),
    target: count.min(1),
    mode: z.enum(modes),
    seconds: count,
    start: clock,
    end: clock,
    quietStart: clock,
    quietEnd: clock,
    intervals: z.array(count.min(1).max(365)).min(1),
    motion: z.enum(['Full', 'Reduced', 'Off']),
    font: count.min(16).max(19),
    compact: z.boolean(),
    weekend: z.boolean(),
    sound: z.boolean(),
    lead: z.boolean(),
    atStart: z.boolean(),
    atEnd: z.boolean(),
    timerAlert: z.boolean(),
    breakAlert: z.boolean(),
    pending: z.boolean(),
    revision: z.boolean(),
    mock: z.boolean(),
  })
  .partial();
const bound = value.max(100);
const math = z.object({
  value: z
    .object({
      matrix: z.tuple([bound, bound, multiplier]).refine(([a, b]) => a <= b),
      size: count.min(10).max(30),
      Squares: z.array(bound),
      Cubes: z.array(bound),
      favourite: config,
      shortcut: z.string(),
      keypad: z.boolean(),
    })
    .partial(),
});
const collection = z.object({ value: strings });
const schemas = {
  practice,
  round,
  preferences,
  vocabulary: card,
  grammar: card,
  awareness: card,
  stars: collection,
  recent: collection,
  math,
};
const row = z.object({
  user_id: z.string(),
  kind: z.string(),
  key: z.string().min(1).max(120),
  payload: z.object({ id: z.string() }).passthrough(),
});
export function validEntry(input: unknown, owner: string) {
  const parsed = row.safeParse(input);
  if (!parsed.success) return false;
  const { kind, user_id, key, payload } = parsed.data;
  if (owner !== user_id || key !== payload.id || !Object.hasOwn(schemas, kind)) return false;
  if (['stars', 'recent', 'math', 'preferences'].includes(kind) && key !== 'main') return false;
  if (kind === 'round' && String(payload.at) !== key) return false;
  return schemas[kind as keyof typeof schemas].safeParse(payload).success;
}
