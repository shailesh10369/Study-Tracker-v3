import { describe, expect, it } from 'vitest';
import { begin, deadline, makePaper, marks, move, result, MOCK_SIZE } from './simplification';

// Evaluate the displayed arithmetic independently from the paper generator.
function value(expression: string) {
  const tokens = expression
    .replaceAll('[', '(')
    .replaceAll(']', ')')
    .replaceAll('% of', ' / 100 × ')
    .replaceAll(' of ', ' × ')
    .trim()
    .split(/\s+|(?=[()²√∛])|(?<=[()²√∛])|(?=\/)|(?<=\/)/u)
    .filter(Boolean);
  let pos = 0;
  function atom(): number {
    const token = tokens[pos++];
    let n: number;
    if (token === '(') {
      n = sum();
      if (tokens[pos++] !== ')') throw Error(expression);
    } else if (token === '√') n = Math.sqrt(atom());
    else if (token === '∛') n = Math.cbrt(atom());
    else n = Number(token);
    if (tokens[pos] === '²') {
      pos++;
      n *= n;
    }
    return n;
  }
  function product() {
    let n = atom();
    while (['×', '/', '÷'].includes(tokens[pos])) {
      const op = tokens[pos++];
      const right = atom();
      n = op === '×' ? n * right : n / right;
    }
    return n;
  }
  function sum() {
    let n = product();
    while (['+', '−'].includes(tokens[pos])) {
      const op = tokens[pos++];
      n += product() * (op === '+' ? 1 : -1);
    }
    return n;
  }
  const n = sum();
  if (tokens.length !== pos) throw Error(expression);
  return n;
}
describe('Simplification mock', () => {
  it('has no duplicate questions across a year of three sets per day', () => {
    const seen = new Set<string>();
    for (let day = 0; day < 365; day++) {
      const date = new Date(Date.UTC(2027, 0, day + 1)).toISOString().slice(0, 10);
      for (let attempt = 1; attempt <= 3; attempt++) {
        const questions = makePaper(date, attempt);
        for (const q of questions) {
          seen.add(q.text);
          if (q.options.length !== 5 || new Set(q.options).size !== 5 || !q.options.includes(q.answer))
            throw Error(q.text);
          const [left, right] = q.text.replace('?', String(q.answer)).split('=').map(value);
          if (!(Math.abs(left - right) < 1e-6)) throw Error(q.text + ' answer ' + q.answer);
        }
      }
    }
    expect(seen.size).toBe(365 * 3 * MOCK_SIZE);
  }, 15000);
  it('restores the same questions, caps elapsed time, scores answered flags and leaves skips neutral', () => {
    const paper = begin('2026-12-31', 2, 4567890);
    const questions = makePaper(paper.day, paper.number);
    expect(makePaper(paper.day, 2)).toEqual(questions);
    paper.picks[0] = questions[0].answer;
    paper.marked[0] = true;
    paper.picks[1] = questions[1].options.find((v) => v !== questions[1].answer)!;
    const moved = move(move(paper, 1, paper.started + 12000), 0, deadline(paper) + 50000);
    const r = result(moved);
    expect(r).toMatchObject({ right: 1, wrong: 1, skipped: 23, elapsed: 900, streak: 1 });
    expect(marks(r)).toBe(0.75);
    expect(r.answers?.[0].ms).toBe(12000);
    expect(r.missed.length).toBe(24);
  });
});
it('builds 10, 15, 20 and 25 question papers with independent timers and topic scores', () => {
  for (const size of [10, 15, 20, 25]) {
    const p = begin('2027-01-01', 1, 1000, { mode: 'Mixed', size, seconds: 420 });
    expect(deadline(p)).toBe(421000);
    const qs = makePaper(p.day, p.number, p.config);
    expect(qs.length).toBe(size);
    if (size === 20) {
      expect(qs.filter((q) => q.category === 'Simplification')).toHaveLength(10);
      expect(qs.filter((q) => q.category === 'Approximation')).toHaveLength(5);
      expect(qs.filter((q) => q.category === 'Number series')).toHaveLength(5);
    }
    p.picks = qs.map((q) => q.answer);
    const score = result(move(p, 0, 500000));
    expect(score).toMatchObject({ right: size, skipped: 0, seconds: 420, elapsed: 420, mode: 'Mixed' });
    expect(score.answers?.map((a) => a.category)).toEqual(qs.map((q) => q.category));
  }
});
it('keeps estimates unambiguous and all series solvable across daily and mixed sets', () => {
  const seen = new Set<string>();
  for (let day = 0; day < 365; day++) {
    const date = new Date(Date.UTC(2027, 0, day + 1)).toISOString().slice(0, 10);
    const types = ['Approximation', 'Number series', 'Mixed', 'Simplification'] as const;
    types.forEach((mode, idx) => {
      const qs = makePaper(date, idx + 1, { mode, size: 25, seconds: 600 });
      for (const q of qs) {
        if (seen.has(q.text)) throw Error('Duplicate ' + q.text);
        seen.add(q.text);
        if (q.options.length !== 5 || new Set(q.options).size !== 5 || !q.options.includes(q.answer))
          throw Error(q.text);
        if (q.category === 'Approximation') {
          const actual = value(q.text.split(' ≈')[0]);
          if (
            !Number.isFinite(actual) ||
            q.options.some((v) => v !== q.answer && Math.abs(actual - v) <= Math.abs(actual - q.answer))
          )
            throw Error(q.text);
        } else if (q.category === 'Number series') {
          const items = q.text.split(',').map((v) => v.trim());
          const solved = q.steps[1].split('sequence is ')[1].slice(0, -1).split(', ').map(Number);
          const gaps = solved.slice(1).map((x, i) => x - solved[i]);
          const second = gaps.slice(1).map((x, i) => x - gaps[i]);
          const equal = (values: number[]) => values.every((x) => x === values[0]);
          if (
            ![
              equal(second),
              equal(second.slice(1).map((x, i) => x - second[i])),
              equal(gaps.slice(1).map((x, i) => x - 2 * gaps[i])),
              gaps.every((x, i) => x === gaps[i % 2]),
              equal(gaps.slice(1).map((x, i) => x - solved[i])),
            ].some(Boolean)
          )
            throw Error(q.text);
          const mismatch = items.filter((x, i) => Number(x) !== solved[i]);
          if (
            mismatch.length !== 1 ||
            (mismatch[0] === '?' ? solved[items.indexOf('?')] : Number(mismatch[0])) !== q.answer
          )
            throw Error(q.text);
        }
      }
    });
  }
  expect(seen.size).toBe(365 * 4 * 25);
}, 20000);
