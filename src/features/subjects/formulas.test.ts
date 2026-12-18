import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { topics } from './formulas';

const entries = Object.values(topics).flat();
it('covers 26 exam topics and keeps unique bookmark labels', () => {
  expect(Object.keys(topics)).toHaveLength(26);
  expect(entries.length).toBeGreaterThanOrEqual(100);
  expect(new Set(entries.map((e) => e.label)).size).toBe(entries.length);
});
describe.each(entries)('$label', (item) => {
  it('matches the separately calculated answer and renders the equation and example', () => {
    const result = item.calculate(item.example);
    const expected = [item.expected].flat();
    expect(result).toHaveLength(expected.length);
    expected.forEach((value, i) => expect(result![i]).toBeCloseTo(value, 7));
    expect(item.inputs.length).toBe(item.example.length);
    for (const tex of [item.tex, item.solution(item.example)!, ...item.inputs.map((v) => v.tex)]) {
      expect(tex).not.toMatch(/NaN|undefined|Infinity|@/);
      expect(katex.renderToString(tex, { throwOnError: true, strict: 'error', trust: false })).toContain('<math');
    }
    expect(item.calculate([])).toBeNull();
    expect(item.calculate(item.example.map(() => NaN))).toBeNull();
  });
});
it.each([
  ['Percentage change', [10, 0]],
  ['Fraction to percentage', [5, 0]],
  ['Quadratic formula', [1, 1, 1]],
  ['Compound interest', [100, 10, 1.5]],
  ['Combinations', [3, 5]],
  ['Permutations', [5, -1]],
  ['At least one event', [0.8, 0.9, 0.1]],
  ['Conditional probability', [0.3, 0.1]],
  ['Downstream and upstream', [3, 3]],
  ['Fill with an open drain', [12, 4]],
  ['Square root estimate', [500, 12]],
  ['Age ratio in the past', [30, 5, 10]],
] as [string, number[]][])('rejects invalid inputs for %s', (label, values) => {
  expect(entries.find((i) => i.label === label)?.calculate(values)).toBeNull();
});
it('recovers quadratic roots across sign combinations', () => {
  const quadratic = entries.find((i) => i.label === 'Quadratic formula')!;
  for (let x = -9; x <= 9; x++)
    for (let y = -9; y <= 9; y++) {
      const [u, v] = quadratic.calculate([2, -2 * (x + y), 2 * x * y])!;
      expect(u).toBeCloseTo(Math.max(x, y));
      expect(v).toBeCloseTo(Math.min(x, y));
    }
});
