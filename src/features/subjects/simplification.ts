import type { Round } from './drill';

export const MOCK_SIZE = 25;
export const MOCK_SECONDS = 15 * 60;
export type Category = 'Simplification' | 'Approximation' | 'Number series';
export type Format = Category | 'Mixed';
export type Difficulty = 'Easy' | 'Moderate' | 'Hard';
export type Mix = { simple: number; approx: number; series: number };
export type MockConfig = { mode: Format; size: number; seconds: number; difficulty?: Difficulty; mix?: Mix };
export function validMix(mix: Mix, size: number) {
  return (
    size > 0 &&
    [mix.simple, mix.approx, mix.series].every((n) => Number.isInteger(n) && n >= 0 && n <= MOCK_SIZE) &&
    mix.simple + mix.approx + mix.series === size
  );
}
export const defaultConfig: MockConfig = { mode: 'Simplification', size: MOCK_SIZE, seconds: MOCK_SECONDS };
export function splitSet({ mode, size, mix }: MockConfig) {
  if (mode === 'Mixed' && mix) return mix;
  const approx = mode === 'Mixed' ? Math.ceil(size / 4) : mode === 'Approximation' ? size : 0;
  const series = mode === 'Mixed' ? Math.floor(size / 4) : mode === 'Number series' ? size : 0;
  return { simple: size - approx - series, approx, series };
}

type Shuffle = <T>(list: T[]) => T[];
function estimation(key: number, slot: number, shuffle: Shuffle, level: Difficulty): Problem {
  const block = level === 'Easy' ? 262144 : 4194304;
  const ticket = ((key % block) * 677629 + Math.floor(slot / 5) * 714143) % block;
  const radix = level === 'Easy' ? 16 : 64;
  const a = (level === 'Easy' ? 5 : level === 'Hard' ? 76 : 12) + (ticket % radix),
    b = (level === 'Hard' ? 75 : 11) + (Math.floor(ticket / radix) % radix);
  const c = 101 + Math.floor(ticket / (radix * radix)) + 1024 * Math.floor(key / block);
  const offset = (slot % 2 ? 1 : -1) * 0.01;
  const A = clean(a - offset),
    B = clean(b + offset),
    C = clean(c + offset * (1 + (slot % 5)));
  function estimate(kind: string, expr: string, rounded: string, value: number, step: string): Problem {
    const gap = value > 1500 ? 50 : value > 700 ? 25 : 10;
    const pool = shuffle([-3, -2, -1, 1, 2, 3].map((n) => value + gap * n));
    return {
      category: 'Approximation',
      kind,
      text: expr + ' ≈ ?',
      answer: value,
      options: shuffle([value, ...pool.slice(0, 4)]),
      steps: [step, rounded + ' = ' + value + '. Pick the closest choice.'],
    };
  }
  switch (slot % 5) {
    case 0:
      return estimate(
        'Decimal multiplication',
        A + ' × ' + B + ' + ' + C,
        a + ' × ' + b + ' + ' + c,
        a * b + c,
        'Round the factors to ' + a + ' and ' + b + ', then round the final term to ' + c + '.',
      );
    case 1:
      return estimate(
        'Percentage estimate',
        A + '% of ' + clean(b * 100 + offset) + ' + ' + C,
        a + ' × ' + b + ' + ' + c,
        a * b + c,
        'Use ' + a + '% of ' + b * 100 + '. Each 1% is ' + b + '.',
      );
    case 2:
      return estimate(
        'Square root estimate',
        '√' + clean(a * a - offset) + ' × ' + B + ' + ' + C,
        a + ' × ' + b + ' + ' + c,
        a * b + c,
        'The nearest perfect square is ' + a * a + ', whose root is ' + a + '. Round the other terms.',
      );
    case 3:
      return estimate(
        'Division estimate',
        clean(c * b + offset) + ' ÷ ' + B + ' + ' + A,
        c * b + ' ÷ ' + b + ' + ' + a,
        c + a,
        'Use the nearby multiple ' + c * b + ' of ' + b + '. Their quotient is ' + c + '.',
      );
    default:
      return estimate(
        'Decimal square',
        A + '² + ' + C + ' − ' + B,
        a * a + ' + ' + c + ' − ' + b,
        a * a + c - b,
        'Round before squaring. ' + a + '² = ' + a * a + '.',
      );
  }
}

// All displayed series have five intact leading terms, even for wrong-term questions.
function sequence(key: number, slot: number, shuffle: Shuffle, level: Difficulty): Problem {
  const block = 262144;
  const serial = key * 5 + Math.floor(slot / 5);
  const ticket = ((serial % block) * 18181) % block;
  const a = (level === 'Hard' ? 514 : 2) + (ticket % 512),
    b = (level === 'Hard' ? 66 : 2) + (Math.floor(ticket / 512) % (level === 'Easy' ? 16 : 64));
  const k =
    level === 'Easy'
      ? 1 + Math.floor(ticket / 8192) + 32 * Math.floor(serial / block)
      : 1 + Math.floor(ticket / 32768) + 8 * Math.floor(serial / block);
  const values = [a];
  const family = slot % 5;
  const rules = [
    'Start by adding ' + b + '. Increase the amount added by ' + k + ' each step.',
    'Add ' + b + ' plus ' + k + ' times the successive squares 0², 1², 2², …',
    'Double the previous term, then add ' + b + ', ' + (b + k) + ', ' + (b + 2 * k) + ', …',
    'Alternate between adding ' + b + ' and adding ' + k + '.',
    'From the third term, add the previous two terms and then add ' + k + '.',
  ];
  for (let i = 0; i < 6; i++) {
    const increment = [
      b + i * k,
      b + i * i * k,
      values[i] + b + i * k,
      i % 2 ? k : b,
      i ? values[i - 1] + k : b,
    ][family];
    values.push(values[i] + increment);
  }
  const shown = values.map(String);
  const wrong = level !== 'Easy' && (level === 'Hard' ? slot % 2 === 1 : slot % 3 === 1) && family !== 3;
  const index = level === 'Easy' ? 6 : wrong || slot % 2 === 0 ? 5 : 6;
  const expected = values[index];
  const answer = wrong ? expected + 1 : expected;
  shown[index] = wrong ? String(answer) : '?';
  const distractors = wrong
    ? values.filter((v) => v !== expected)
    : [1, 2, 3, 5, 8, 10].map((d, i) => expected + (i % 2 ? d : -d));
  return {
    category: 'Number series',
    kind: wrong ? 'Wrong term' : 'Missing term',
    text: shown.join(',  '),
    answer,
    options: shuffle([answer, ...shuffle(distractors).slice(0, 4)]),
    steps: [
      rules[family],
      (wrong ? 'Replace ' + answer + ' with ' + expected + '. ' : '') +
        'The complete sequence is ' +
        values.join(', ') +
        '.',
    ],
  };
}

export type Problem = {
  category: Category;
  text: string;
  answer: number;
  options: number[];
  steps: string[];
  kind: string;
};
export type Paper = {
  config: MockConfig;
  day: string;
  number: number;
  started: number;
  current: number;
  picks: (number | null)[];
  marked: boolean[];
  visited: boolean[];
  draft?: number | null;
  spent: number[];
  changed: number;
  submitted?: number;
};
export const clean = (n: number) => Math.round(n * 100) / 100;

// Date and attempt are separate coordinates. Each of the 25 forms encodes
// the set number in three operands, so new sets do not depend on random retries.
export function makePaper(day: string, number: number, config = defaultConfig): Problem[] {
  const epochDay = Date.parse(day + 'T00:00:00Z') / 86400000;
  if (
    !Number.isInteger(epochDay) ||
    epochDay < 0 ||
    epochDay >= 100000 ||
    !Number.isSafeInteger(number) ||
    number < 1
  )
    throw new Error('Invalid paper number or date');
  const key = epochDay + 100000 * (number - 1);
  let seed = Math.imul(key + 123, 2654435761) >>> 0;
  function random(n: number) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  }
  function shuffle<T>(list: T[]) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = random(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const { simple, approx, series } = splitSet(config);
  if (!validMix({ simple, approx, series }, config.size)) throw new Error('Invalid question mix');
  const level = config.difficulty ?? 'Moderate';
  const questions: Problem[] = [];
  for (let form = 0; simple && form < MOCK_SIZE; form++) {
    // Odd multiplication permutes each power-of-two block of tickets. All forms
    // include a, b and c (or one-to-one transforms of them) with distinct syntax.
    const radix = level === 'Easy' ? 16 : 64;
    const block = radix * radix * 1024;
    const ticket = ((key % block) * (982451 + form * 14582) + form * 571123 + 243779) % block;
    const a = (level === 'Easy' ? 5 : level === 'Hard' ? 75 : 11) + (ticket % radix),
      b = (level === 'Easy' ? 10 : level === 'Hard' ? 76 : 12) + (Math.floor(ticket / radix) % radix);
    const c = 101 + Math.floor(ticket / (radix * radix)) + 1024 * Math.floor(key / block);
    const d = random(13) + 3,
      k = random(8) + 2,
      m = random(5) + 2;
    const p = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 60, 75, 80, 125, 150][random(15)];
    const pct = (p * c) / 5;
    const add = (kind: string, text: string, result: number, ...steps: string[]) => {
      const answer = clean(result);
      const offsets = shuffle([1, 2, 5, 10, 20, 25, 50, 100, d, k, a, b, answer % 1 === 0 ? 3 : 0.5]);
      const options = new Set([answer]);
      for (const diff of offsets) {
        const sign = random(2) === 1 && answer >= diff ? -1 : 1;
        options.add(clean(answer + sign * diff));
        if (options.size === 5) break;
      }
      questions.push({
        category: 'Simplification',
        kind,
        text,
        answer,
        options: shuffle([...options]),
        steps,
      });
    };
    switch (form) {
      case 0:
        add(
          'Order of operations',
          ` ${c} + ${a} × ${b} − ${d}² = ?`.trim(),
          c + a * b - d * d,
          `Multiply and square first. ${a} × ${b} = ${a * b}, ${d}² = ${d * d}.`,
          `${c} + ${a * b} − ${d * d} = ${c + a * b - d * d}`,
        );
        break;
      case 1:
        add(
          'Brackets',
          `(${c * d} ÷ ${d} + ${a}) × ${k} − ${b} = ?`,
          (c + a) * k - b,
          `Inside the brackets, ${c * d} ÷ ${d} + ${a} = ${c + a}.`,
          `${c + a} × ${k} − ${b} = ${(c + a) * k - b}`,
        );
        break;
      case 2:
        add(
          'Percentages',
          `${p}% of ${20 * c} + ${a}% of ${b * 100} = ?`,
          pct + a * b,
          `Divide each base by 100 before multiplying. The two parts are ${pct} and ${a * b}.`,
          `${pct} + ${a * b} = ${clean(pct + a * b)}`,
        );
        break;
      case 3:
        add(
          'Fractions',
          `(${k}/${k + 1}) of ${c * (k + 1)} + ${a} × ${b} = ?`,
          c * k + a * b,
          `Cancel ${k + 1} to get ${k} × ${c} = ${c * k}.`,
          `${c * k} + ${a * b} = ${c * k + a * b}`,
        );
        break;
      case 4:
        add(
          'Square roots',
          `√${a * a} + √${b * b} + ${c} ÷ 4 = ?`,
          a + b + c / 4,
          `The square roots are ${a} and ${b}.`,
          `${a + b} + ${c / 4} = ${a + b + c / 4}`,
        );
        break;
      case 5:
        add(
          'Missing value',
          `? + ${a} × ${b} = ${c + a * b} + ${d}`,
          c + d,
          `Subtract ${a * b} from both sides.`,
          `? = ${c + a * b + d} − ${a * b} = ${c + d}`,
        );
        break;
      case 6:
        add(
          'Decimal division',
          `${c / 10} ÷ 0.5 + ${a / 10} × ${b} = ?`,
          c / 5 + (a * b) / 10,
          `Dividing by 0.5 doubles ${c / 10} to ${c / 5}.`,
          `${c / 5} + ${(a * b) / 10} = ${clean(c / 5 + (a * b) / 10)}`,
        );
        break;
      case 7:
        add(
          'Mixed powers',
          `${a}² + ∛${d ** 3} × ${b} + ${c} = ?`,
          a * a + d * b + c,
          `${a}² = ${a * a} and ∛${d ** 3} = ${d}.`,
          `${a * a} + ${d * b} + ${c} = ${a * a + d * b + c}`,
        );
        break;
      case 8:
        add(
          'Successive division',
          `${c * a * k} ÷ ${a} ÷ ${k} + ${b}² = ?`,
          c + b * b,
          `Divide from left to right. ${c * k} ÷ ${k} = ${c}.`,
          `${c} + ${b * b} = ${c + b * b}`,
        );
        break;
      case 9:
        add(
          'Reverse percentage',
          `?% of ${b * 100} = ${a * b + c} − ${c}`,
          a,
          `Subtract to obtain ${a * b}. One percent of ${b * 100} is ${b}.`,
          `? = ${a * b} ÷ ${b} = ${a}`,
        );
        break;
      case 10:
        add(
          'Decimal products',
          `(${a / 10} + ${b / 10}) × ${d} + ${c / 100} = ?`,
          ((a + b) * d) / 10 + c / 100,
          `Add inside the brackets to get ${(a + b) / 10}.`,
          `${((a + b) * d) / 10} + ${c / 100} = ${clean(((a + b) * d) / 10 + c / 100)}`,
        );
        break;
      case 11:
        add(
          'Fraction subtraction',
          `${c} − (${k}/${k + 1}) of ${a * (k + 1)} + ${b} = ?`,
          c - a * k + b,
          `Cancel the denominator and multiply to get ${a * k}.`,
          `${c} − ${a * k} + ${b} = ${c - a * k + b}`,
        );
        break;
      case 12:
        add(
          'Unknown divisor',
          `${a * b} ÷ ? + ${c} = ${a + c}`,
          b,
          `Subtract ${c} to leave ${a * b} ÷ ? = ${a}.`,
          `? = ${a * b} ÷ ${a} = ${b}`,
        );
        break;
      case 13:
        add(
          'Power of a sum',
          `(${a} + ${b})² − ${c} = ?`,
          (a + b) ** 2 - c,
          `Add first. ${a + b} squared is ${(a + b) ** 2}.`,
          `${(a + b) ** 2} − ${c} = ${(a + b) ** 2 - c}`,
        );
        break;
      case 14:
        add(
          'Percentage shortcut',
          `12.5% of ${c * 8} + ${b}² − ${a} = ?`,
          c + b * b - a,
          `12.5% is one eighth. ${c * 8} ÷ 8 = ${c}.`,
          `${c} + ${b * b} − ${a} = ${c + b * b - a}`,
        );
        break;
      case 15:
        add(
          'Roots and fractions',
          `√${b * b} × ${a} + ${c * 3} ÷ 6 = ?`,
          b * a + c / 2,
          `√${b * b} = ${b}. The division gives ${c / 2}.`,
          `${a * b} + ${c / 2} = ${a * b + c / 2}`,
        );
        break;
      case 16:
        add(
          'Nested brackets',
          `${c} + [${a} × (${b} − ${k})] = ?`,
          c + a * (b - k),
          `Work from the inner bracket. ${b} − ${k} = ${b - k}.`,
          `${c} + ${a * (b - k)} = ${c + a * (b - k)}`,
        );
        break;
      case 17:
        add(
          'Unknown multiplier',
          `? × ${a} − ${c} = ${a * b - c}`,
          b,
          `Add ${c} to obtain ${a * b}.`,
          `Divide by ${a} to find ? = ${b}.`,
        );
        break;
      case 18:
        add(
          'Percentage of a sum',
          `${p}% of (${a * 20} + ${b * 20}) + ${c} = ?`,
          (p * (a + b)) / 5 + c,
          `The bracket is ${(a + b) * 20}. Multiply by ${p}/100 to get ${(p * (a + b)) / 5}.`,
          `Add ${c} to get ${clean((p * (a + b)) / 5 + c)}.`,
        );
        break;
      case 19:
        add(
          'Square difference',
          `${a + b}² − ${a}² + ${c} = ?`,
          (2 * a + b) * b + c,
          `Use the difference of squares. (${a + b} − ${a}) × (${a + b} + ${a}) = ${b * (2 * a + b)}.`,
          `${(2 * a + b) * b} + ${c} = ${(2 * a + b) * b + c}`,
        );
        break;
      case 20:
        add(
          'Fraction products',
          `(${m}/${m + 1}) × (${a}/${m}) × ${b * (m + 1)} + ${c} = ?`,
          a * b + c,
          `Cancel ${m}, then divide ${b * (m + 1)} by ${m + 1} to get ${b}.`,
          `${a} × ${b} + ${c} = ${a * b + c}`,
        );
        break;
      case 21:
        add(
          'Decimal shortcut',
          `${c} × 0.75 + ${a} ÷ 0.25 − ${b} = ?`,
          c * 0.75 + 4 * a - b,
          `Use 0.75 = 3/4 and 0.25 = 1/4.`,
          `${c * 0.75} + ${4 * a} − ${b} = ${c * 0.75 + 4 * a - b}`,
        );
        break;
      case 22:
        add(
          'Cube roots',
          `∛${k ** 3} × ${a} + ${c} − √${b * b} = ?`,
          k * a + c - b,
          `The cube root is ${k} and the square root is ${b}.`,
          `${k * a} + ${c} − ${b} = ${k * a + c - b}`,
        );
        break;
      case 23:
        add(
          'Brackets and division',
          `(${c * a} + ${b * a}) ÷ ${a} − ${d} = ?`,
          c + b - d,
          `Divide both terms by ${a} to get ${c} + ${b}.`,
          `${c + b} − ${d} = ${c + b - d}`,
        );
        break;
      case 24:
        add(
          'Mixed operations',
          `${b * d} ÷ ${d} + ${a}% of ${c * 10} = ?`,
          b + (a * c) / 10,
          `First divide to get ${b}. The percentage term is ${(a * c) / 10}.`,
          `${b} + ${(a * c) / 10} = ${clean(b + (a * c) / 10)}`,
        );
        break;
    }
  }
  const paper = shuffle(questions).slice(0, simple);
  const slots = () => shuffle(Array.from({ length: MOCK_SIZE }, (_, i) => i));
  if (approx) for (const i of slots().slice(0, approx)) paper.push(estimation(key, i, shuffle, level));
  if (series) for (const i of slots().slice(0, series)) paper.push(sequence(key, i, shuffle, level));
  return config.mode === 'Mixed' ? shuffle(paper) : paper;
}

export function begin(day: string, number: number, now: number, config = defaultConfig): Paper {
  return {
    config,
    day,
    number,
    started: now,
    current: 0,
    picks: Array(config.size).fill(null),
    marked: Array(config.size).fill(false),
    visited: Array.from({ length: config.size }, (_, i) => i === 0),
    spent: Array(config.size).fill(0),
    changed: now,
  };
}

export const deadline = (paper: Paper) => paper.started + paper.config.seconds * 1000;

export function move(paper: Paper, index: number, now: number): Paper {
  if (paper.submitted) return paper;
  const changed = Math.min(deadline(paper), Math.max(now, paper.changed));
  const spent = [...paper.spent];
  spent[paper.current] += changed - paper.changed;
  const visited = [...paper.visited];
  visited[index] = true;
  return { ...paper, visited, draft: undefined, spent, changed, current: index };
}

export const setLabel = (day: string) => 'Quant mock · ' + day + ' · #';
export const marks = (r: Round) => r.right - r.wrong / 4;

export function result(paper: Paper): Round {
  const questions = makePaper(paper.day, paper.number, paper.config);
  let streak = 0,
    run = 0,
    right = 0,
    wrong = 0;
  const answers = questions.map(({ text, answer, steps, category }, index) => {
    const pick = paper.picks[index];
    const outcome = pick === null ? 'skipped' : pick === answer ? 'correct' : 'incorrect';
    if (outcome === 'correct') {
      right++;
      streak = Math.max(streak, ++run);
    } else {
      run = 0;
      if (outcome === 'incorrect') wrong++;
    }
    return {
      text,
      answer,
      category,
      solution: steps.join(' '),
      entered: pick === null ? '' : String(pick),
      ms: paper.spent[index],
      outcome,
    } as const;
  });
  const at = paper.submitted ?? paper.changed;
  return {
    at,
    mode: paper.config.mode,
    gameResult: setLabel(paper.day) + paper.number,
    seconds: paper.config.seconds,
    elapsed: Math.max(1, Math.ceil((at - paper.started) / 1000)),
    right,
    wrong,
    streak,
    skipped: paper.config.size - right - wrong,
    answers,
    missed: answers
      .filter((a) => a.outcome !== 'correct')
      .map(({ text, answer, solution, category }) => ({ text, answer, solution, category })),
  };
}
