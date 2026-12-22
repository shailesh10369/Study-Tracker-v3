import { describe, it, expect } from 'vitest';
import katex from 'katex';
import { topics } from './formulas';
import { question } from './examQuestions';
import { working } from './working';

const entries = Object.values(topics).flat();
it('recalculates divisibility steps for multiples, near misses and zero', () => {
  for (const rule of topics['Divisibility tests']) {
    const divisor = Number(rule.label.split(' ').at(-1));
    for (const n of [0, divisor * 57, divisor * 57 + 1]) {
      expect(rule.calculate([n])).toEqual([n % divisor]);
      expect(working(rule, [n])[2]).toContain(n % divisor ? 'remainder is 1' : 'exactly');
    }
    for (const n of [-1, 0.5, Number.MAX_SAFE_INTEGER + 1]) expect(rule.calculate([n])).toBeNull();
  }
});
it('handles offsets on either side of a round number in square and cube tricks', () => {
  for (const n of [2, 10, 24, 95, 99, 101, 999]) {
    for (const [rule, power] of [
      [topics['Square tricks'][1], 2],
      [topics['Cube tricks'][0], 3],
    ] as const) {
      expect(working(rule, [n])[2]).toContain('= ' + n ** power + '.');
      expect(rule.solution([n])).toContain('=' + n ** power);
    }
  }
});
it('covers 29 exam topics and keeps unique bookmark labels', () => {
  expect(Object.keys(topics)).toHaveLength(29);
  expect(entries.length).toBeGreaterThanOrEqual(100);
  expect(new Set(entries.map((e) => e.label)).size).toBe(entries.length);
});
describe.each(entries)('$label', (item) => {
  it('matches the separately calculated answer and renders the equation and example', () => {
    const prompt = question(item, item.example.map(String));
    expect(prompt).not.toMatch(/undefined|NaN|\{\d+\}|…/);
    expect(prompt.length).toBeGreaterThan(15);
    const result = item.calculate(item.example);
    const expected = [item.expected].flat();
    expect(result).toHaveLength(expected.length);
    expected.forEach((value, i) => expect(result![i]).toBeCloseTo(value, 7));
    expect(item.inputs.length).toBe(item.example.length);
    for (const tex of [item.tex, item.solution(item.example)!, ...item.inputs.map((v) => v.tex)]) {
      expect(tex).not.toMatch(/NaN|undefined|Infinity|@/);
      expect(katex.renderToString(tex, { throwOnError: true, strict: 'error', trust: false })).toContain(
        '<math',
      );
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
