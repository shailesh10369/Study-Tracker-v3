import { expect, it } from 'vitest';
import { choicesFor, points } from './arcade';
import { working } from './working';
import { topics } from './formulas';
import { matches } from './drill';
it('each game has a single valid target including rounded percentages', () => {
  for (const q of [
    { text: '', answer: 1 / 3, tolerance: 0.0005 },
    { text: '', answer: 0 },
    { text: '', answer: 25 },
    { text: '', answer: -7 },
  ]) {
    for (let i = 0; i < 100; i++) {
      const { correct, values, proposal } = choicesFor(q);
      expect(values.filter((v) => matches(q, String(v)))).toEqual([correct]);
      expect(new Set(values).size).toBe(4);
      expect(values).toContain(proposal);
    }
  }
  expect(points(4, 3)).toBe(450);
});
it('shows a method for each formula and updates price steps', () => {
  for (const f of Object.values(topics).flat()) {
    const lines = working(f, f.example);
    expect(lines.length).toBe(3);
    expect(lines[1]).not.toBe('Substitute the given values.');
  }
  const profit = topics['Profit and loss'][0];
  expect(profit.tex).toContain('CP');
  expect(profit.tex).toContain('SP');
  expect(working(profit, [500, 550]).join(' ')).toContain('10%');
});
