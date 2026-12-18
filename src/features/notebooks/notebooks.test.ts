import { it, expect } from 'vitest';
import {
  validSource,
  importCards,
  parseCsv,
  makeDI,
  newCard,
  practiceSummary,
  review,
  type Practice,
} from './notebooks';

it('combines attempt counts, excludes future logs, and compares equal seven-day windows', () => {
  const practice: Practice = {
    slug: 'reasoning',
    id: 'first',
    topic: 'Seating',
    date: '2026-12-16',
    sets: 2,
    attempted: 20,
    correct: 15,
    wrong: 5,
    minutes: 20,
    difficult: false,
    revision: '',
  };
  const result = practiceSummary(
    [
      practice,
      {
        ...practice,
        topic: 'Floor puzzles',
        id: 'second',
        date: '2026-12-09',
        attempted: 5,
        correct: 2,
        wrong: 3,
        minutes: 5,
      },
      { ...practice, id: 'future', date: '2026-12-17' },
    ],
    '2026-12-16',
  );
  expect(result).toMatchObject({
    attempted: 25,
    correct: 17,
    accuracy: 68,
    minutes: 25,
    perQuestion: 60,
    perSet: 6.25,
    improvement: 35,
  });
  expect(result.weakest?.topic).toBe('Floor puzzles');
  expect(practiceSummary([])).toMatchObject({
    weakest: null,
    accuracy: null,
    improvement: null,
    perSet: null,
    perQuestion: null,
  });
});
it('checks generated sets against independent arithmetic over varied inputs', () => {
  for (let seed = 0; seed < 200; seed++) {
    let n = seed;
    const { values, questions } = makeDI(() => (n = (n * 48271 + 1) % 2147483647) / 2147483647);
    const [a, b, c, d, e] = values;
    const [sum, gap, average, adjusted] = questions.map((q) => q.answer);
    expect(sum - b).toEqual(a);
    expect(gap + Math.min(c, e)).toEqual(Math.max(c, e));
    expect(average * 5).toEqual(values.reduce((n, x) => n + x));
    expect(adjusted - d).toEqual(d / 4);
    expect(questions.every((q) => Number.isInteger(q.answer))).toBe(true);
  }
});
it('supports escaped quotes, commas, UTF-8 BOM and embedded newlines', () => {
  expect(parseCsv('\uFEFFWord,Meaning\r\n"turn","to ""go"",\nchange"')).toEqual([
    ['Word', 'Meaning'],
    ['turn', 'to "go",\nchange'],
  ]);
  expect(() => parseCsv('word,"oops')).toThrow();
});
it('imports vocabulary and skips repeated cards without modifying originals', () => {
  const source = 'Word,Meaning,Example sentence,Hinglish\nHold,Keep,Hold it,rakho\nhold,keep,,';
  const first = importCards(source, 'vocabulary', [], '');
  expect(first.cards).toHaveLength(1);
  expect(first.cards[0]).toMatchObject({ title: 'Hold', detail: 'Keep', example: 'Hold it', hinglish: 'rakho' });
  expect(importCards(source, 'vocabulary', first.cards, '')).toMatchObject({ cards: [], skipped: 2 });
  expect(() => importCards('Word,Meaning\nHold,', 'vocabulary', [], '')).toThrow();
});
it('imports user-supplied reading notes and limits links to browser-safe protocols', () => {
  const { cards } = importCards('Question | Answer\nOne fact', 'awareness', [], 'RBI');
  expect(cards[0]).toMatchObject({ category: 'RBI', title: 'Question', detail: 'Answer' });
  expect(cards[1].detail).toEqual('One fact');
  expect(validSource('https://example.org/')).toBe(true);
  expect(validSource('javascript:alert(1)')).toBe(false);
});
it('schedules reviews from the study date and resets on a missed recall', () => {
  const today = '2026-12-31';
  const first = review(newCard(today), true, [1, 3, 7], today);
  expect(first.due).toBe('2027-01-01');
  const second = review(first, true, [1, 3, 7], first.due);
  expect(second.due).toBe('2027-01-04');
  const again = review(second, false, [1, 3, 7], second.due);
  expect(again).toMatchObject({ level: 0, due: '2027-01-05' });
});
