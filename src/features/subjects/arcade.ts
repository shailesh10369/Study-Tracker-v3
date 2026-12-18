import type { DrillConfig } from './drill';
export const games = ['Classic', 'Orbit guard', 'Neon rally', 'Crystal rush', 'Circuit check'] as const;
export type Game = (typeof games)[number];

export function gameRules(config: DrillConfig, queue: number, right: number) {
  const limit = queue || config.count;
  const timed = queue ? 0 : config.seconds;
  const arcade = config.game === 'Orbit guard';
  const race = config.game === 'Neon rally';
  const target = limit ? Math.ceil(limit * 0.8) : timed ? Math.max(1, Math.round(timed / 6)) : 10;
  const deadline = race ? timed || target * 8 : timed;
  const fall = arcade ? Math.max(6, 12 - Math.floor(right / 3)) : 0;
  return { race, arcade, target, deadline, fall };
}
export function gameEnd(
  rules: ReturnType<typeof gameRules>,
  score: { right: number; wrong: number; skipped: number },
  elapsed: number,
) {
  if (rules.arcade && score.wrong + score.skipped >= 3) return 'Shields depleted';
  if (rules.race && score.right >= rules.target) return 'Race won';
  if (rules.race && elapsed >= rules.deadline) return 'Rival finished first';
  return '';
}

export const points = (right: number, streak: number) => right * 100 + Math.max(0, streak - 1) * 25;
export function choicesFor(q: import('./drill').Question, random = Math.random) {
  const correct = q.tolerance ? Number(q.answer.toFixed(3)) : q.answer;
  const gap = Math.max(1, Math.ceil((q.tolerance || 0) * 2));
  const offsets = [-1, 1, 2, 5, 10, 3, 4].filter((n) => correct + n * gap >= 0 || correct < 0);
  const values = [correct];
  while (values.length < 4) {
    const delta = offsets.splice(Math.floor(random() * offsets.length), 1)[0] * gap;
    values.push(Number((correct + delta).toFixed(6)));
  }
  for (let i = 3; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return { correct, values, proposal: random() < 0.5 ? correct : values.find((n) => n !== correct)! };
}
