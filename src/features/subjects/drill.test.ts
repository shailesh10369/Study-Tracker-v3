import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  accuracy,
  comparisons,
  expected,
  generate,
  levels,
  matches,
  mastery,
  modes,
  nextQuestion,
  parseAnswer,
  roundMetrics,
  type Answer,
  type DrillConfig,
  type Question,
  type Round,
} from './drill';
import {
  FRACTIONS,
  denominatorFamily,
  explainRatio,
  asDecimal,
  asFraction,
  convert,
  decimalRatio,
  rational,
} from './calculationSheet';
import { methods } from './mental';

describe('Fraction study aids', () => {
  it('lists equivalent and reducible ratios in numerator order', () => {
    const eighths = denominatorFamily(8);
    expect(eighths).toHaveLength(7);
    expect(eighths[3]).toEqual({ fraction: '4/8', decimal: '0.5', percent: '50%', reciprocal: '2' });
    expect(denominatorFamily(9)[0].percent).toBe('≈ 11.111111%');
  });
  it('reduces decimal inputs before rounding and rejects division by zero', () => {
    expect(explainRatio('0.5', '1.5')).toEqual({ simple: '1/3', decimal: '≈ 0.333333' });
    expect(explainRatio('4', '8')).toEqual({ simple: '1/2', decimal: '0.5' });
    expect(explainRatio('1', '0')).toBeNull();
  });
});
afterEach(() => vi.restoreAllMocks());
const config: DrillConfig = {
  mode: 'Tables',
  level: 'Custom',
  challenge: 'Practice',
  count: 10,
  seconds: 0,
  min: 11,
  max: 20,
  multiplier: 12,
};

function seededRandom() {
  let state = 193;
  vi.spyOn(Math, 'random').mockImplementation(() => (state = (state * 16807) % 2147483647) / 2147483647);
}

// Parse generated prompts independently of the answer and solution.
function solve({ text, category }: Question) {
  const [x, y, z] = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  switch (category) {
    case 'Addition':
      return x + y;
    case 'Subtraction':
      return x - y;
    case 'Multiplication':
    case 'Tables':
      return x * y;
    case 'Division':
    case 'Fractions':
      return x / y;
    case 'Percentages':
      return (x * y) / 100;
    case 'Simplification':
      return x + y * z;
    case 'Missing number':
      return y / x;
    case 'Squares':
      return x * x;
    case 'Cubes':
      return x * x * x;
    case 'Square roots':
      return Math.sqrt(x);
    case 'Cube roots':
      return Math.round(Math.cbrt(x));
    case 'Approximation':
      return Math.round((Math.round(x * 100) + Math.round(y * 100)) / 100);
    default:
      throw Error('Unknown question category');
  }
}

describe('Question generation', () => {
  for (const level of levels) {
    it('constructs solvable expressions at ' + level, () => {
      seededRandom();
      for (const mode of modes)
        for (let i = 0; i < 40; i++) {
          const q = generate({ ...config, level, mode });
          expect(q.answer).toEqual(solve(q));
          expect(q.answer).toBeGreaterThanOrEqual(0);
          expect(matches(q, expected(q).replace('≈ ', ''))).toBe(true);
          if (q.category === 'Division') expect(Number.isInteger(q.answer)).toBe(true);
          if (level === 'Custom' && mode === 'Tables') {
            const [a, b] = q.text.split(' × ').map(Number);
            expect(a >= config.min && a <= config.max && b >= 1 && b <= config.multiplier).toBe(true);
          }
        }
    });
  }
  it('limits reverse practice to the selected powers and avoids adjacent repeats', () => {
    seededRandom();
    const selected = [4, 13, 22];
    const recent: string[] = [];
    for (let i = 0; i < 100; i++) {
      const q = nextQuestion({ ...config, mode: 'Cube roots', selected }, [], recent);
      expect(selected).toContain(q.answer);
      expect(q.text).not.toBe(recent.at(-1));
      recent.push(q.text);
    }
  });
  it('generates the expected answer for all 16 shortcut methods', () => {
    expect(methods).toHaveLength(16);
    for (let n = 12; n <= 98; n++) {
      const a = (n % 8) + 2,
        b = (n % 5) + 1,
        m = Math.round(n / 10) * 10,
        k = (n % 6) + 1;
      const expectedAnswers = [
        ...[5, 9, 11, 25, 50, 99].map((i) => i * n),
        (100 - a) * (100 - b),
        (((n % 15) + 1) * 10 + 5) ** 2,
        (m + k) * (m - k),
        (n * 25) / 100,
        n + 198,
        n + 200 - 197,
        (n * 8) / 8,
        (89 * n + 7) % 9,
        Math.round(n + 0.2) * Math.round(9.9),
        Math.round(Math.sqrt(n * n + n) * 10) / 10,
      ];
      expect(methods.map((method) => method.example(n).answer)).toEqual(expectedAnswers);
    }
  });
});

describe('Conversion and answer precision', () => {
  it('handles percentages, changes, exact decimals and repeating ratios', () => {
    expect(asFraction(decimalRatio('0.125')!)).toBe('1/8');
    expect(asDecimal(rational(-1n, 3n))).toBe('≈ −0.333333');
    expect(asFraction(rational(4n, -6n))).toBe('-2/3');
    expect(convert(0, '3', '8')).toBe('37.5%');
    expect(convert(1, '37.5', '')).toBe('3/8');
    expect(convert(2, '0.375', '')).toBe('37.5%');
    expect(convert(3, '240', '15')).toBe('36');
    expect(convert(4, '240', '15')).toBe('276');
    expect(convert(5, '240', '15')).toBe('204');
    expect(convert(6, '120', '150')).toBe('25%');
    expect(convert(6, '120', '90')).toBe('−25%');
    expect(convert(0, '10', '0')).toBeNull();
    expect(convert(6, '0', '25')).toBeNull();
    expect(decimalRatio('1e4')).toBeNull();
  });
  it('has mathematically correct data in every conversion row', () => {
    const number = (text: string) => Number(text.replace('≈ ', '').replace('%', ''));
    for (let d = 2; d <= 30; d++) expect(FRACTIONS.some((r) => r.fraction === '1/' + d)).toBe(true);
    expect(new Set(FRACTIONS.map((r) => r.fraction)).size).toBe(FRACTIONS.length);
    for (const r of FRACTIONS) {
      const [a, b] = r.fraction.split('/').map(Number);
      expect(number(r.decimal)).toBeCloseTo(a / b, 5);
      expect(number(r.percent)).toBeCloseTo((100 * a) / b, 5);
      expect(parseAnswer(r.reciprocal)).toBeCloseTo(b / a, 12);
    }
  });
  it('distinguishes rounded answers from inequivalent fractions', () => {
    const q = { text: '1 / 3', answer: 1 / 3, tolerance: 0.0005 };
    expect(matches(q, '2 / 6')).toBe(true);
    expect(matches(q, '0,333')).toBe(true);
    expect(matches(q, '0.334')).toBe(false);
    expect(matches(q, '333/1000')).toBe(false);
    for (const invalid of ['', ' /4', '2/0', '1/2/3', '2x', 'Infinity', '0x1', '1/.'])
      expect(parseAnswer(invalid)).toBeNull();
  });
});

const fact = (text: string, outcome: Answer['outcome'], ms = 2000): Answer => ({
  text,
  answer: solve({ category: 'Tables', text, answer: 0 }),
  category: 'Tables',
  outcome,
  entered: '',
  ms,
});
function round(at: number, answers: Answer[]): Round {
  const total = (outcome: string) => answers.filter((a) => a.outcome === outcome).length;
  return {
    at,
    mode: 'Tables',
    answers,
    right: total('correct'),
    wrong: total('incorrect'),
    skipped: total('skipped'),
    missed: answers.filter((a) => a.outcome !== 'correct'),
    seconds: 0,
    elapsed: 30,
    streak: 0,
    config,
  };
}
describe('Mastery and scoring', () => {
  const weak = fact('17 × 8', 'incorrect', 4500);
  const easy = fact('11 × 2', 'correct', 1000);
  const skipped = fact('12 × 4', 'skipped', 8000);
  it('excludes skips from speed, response time and accuracy', () => {
    const r = round(100, [weak, easy, skipped]);
    expect(roundMetrics(r)).toEqual({ total: 3, attempts: 2, avg: 2.75, perMinute: 4 });
    expect(accuracy(r)).toBe('50%');
    expect(accuracy(round(100, [skipped]))).toBe('—');
  });
  it('compares matching settings after a jsonb key-order round trip', () => {
    const r = round(300, [easy, weak]);
    const same = {
      ...round(100, [easy]),
      config: Object.fromEntries(Object.entries(config).reverse()) as DrillConfig,
    };
    const different = { ...round(200, [weak]), config: { ...config, level: 'Easy' as const } };
    expect(comparisons(r, [r, different, same])).toEqual({ best: 100, change: -50 });
  });
  it('prioritizes errors, spaces repeats, and extends intervals after correct answers', () => {
    const good = { ...weak, outcome: 'correct' as const };
    const before = round(100, [weak, easy, weak]);
    const facts = mastery([before], 101);
    expect(facts[0]).toMatchObject({ errors: 2, streak: 0, due: 100 });
    expect(facts[0].weight).toBeGreaterThan(facts[1].weight);
    expect(nextQuestion({ ...config, mode: 'Weak questions' }, facts, [weak.text]).text).toBe(easy.text);
    const revised = mastery([round(300, [good]), round(200, [good]), before], 301).find(
      (f) => f.q.text === weak.text,
    );
    expect(revised).toMatchObject({ right: 2, errors: 2, streak: 2, due: 300 + 3 * 86400000 });
    const legacy = { ...before, answers: undefined };
    expect(mastery([legacy], 101)[0].errors).toBe(2);
  });
});
