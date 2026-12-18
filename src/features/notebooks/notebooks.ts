import { addDaysKey, getTodayKey } from '@/lib/date-utils';

export const practiceTopics = {
  'data-interpretation': [
    'Tabular DI',
    'Bar graph',
    'Line graph',
    'Pie chart',
    'Caselet DI',
    'Missing DI',
    'Mixed graph',
    'Arithmetic DI',
    'Radar graph',
    'Data sufficiency',
  ],
  reasoning: [
    'Seating arrangement',
    'Linear arrangement',
    'Circular arrangement',
    'Floor puzzles',
    'Box puzzles',
    'Scheduling puzzles',
    'Blood relations',
    'Direction sense',
    'Inequality',
    'Syllogism',
    'Coding decoding',
    'Alphanumeric series',
    'Order and ranking',
    'Input output',
    'Logical reasoning',
    'Data sufficiency',
  ],
};
export type PracticeSlug = keyof typeof practiceTopics;
export type Practice = {
  id: string;
  slug: PracticeSlug;
  topic: string;
  date: string;
  sets: number;
  attempted: number;
  correct: number;
  wrong: number;
  minutes: number;
  difficult: boolean;
  revision: string;
};
export const categories = [
  'Daily current affairs',
  'Banking awareness',
  'RBI',
  'Government schemes',
  'Important appointments',
  'Awards',
  'Sports',
  'National news',
  'International news',
  'Static GK',
  'Financial awareness',
];
export type Book = 'vocabulary' | 'grammar' | 'awareness';
export type Card = {
  id: string;
  title: string;
  detail: string;
  date: string;
  due: string;
  level: number;
  bookmarked: boolean;
  read?: boolean;
  important?: boolean;
  category?: string;
  url?: string;
  example?: string;
  explanation?: string;
  hinglish?: string;
  synonyms?: string;
  antonyms?: string;
  reviewed?: string;
};
export function review(card: Card, recalled: boolean, intervals: number[], today = getTodayKey()): Card {
  const schedule = intervals.filter((d) => Number.isInteger(d) && d > 0);
  if (!schedule.length) schedule.push(1, 3, 7, 14, 30);
  const index = recalled ? Math.min(card.level, schedule.length - 1) : 0;
  return { ...card, level: recalled ? index + 1 : 0, reviewed: today, due: addDaysKey(today, schedule[index]) };
}
export function validSource(url: string) {
  try {
    return ['http:', 'https:'].includes(new URL(url).protocol);
  } catch {
    return false;
  }
}

function totals(rows: Practice[]) {
  const result = rows.reduce(
    (sum, row) => ({
      attempted: sum.attempted + row.attempted,
      correct: sum.correct + row.correct,
      sets: sum.sets + row.sets,
      minutes: sum.minutes + row.minutes,
    }),
    { attempted: 0, correct: 0, sets: 0, minutes: 0 },
  );
  return {
    ...result,
    accuracy: result.attempted ? (100 * result.correct) / result.attempted : null,
    perQuestion: result.attempted ? (result.minutes * 60) / result.attempted : null,
    perSet: result.sets ? result.minutes / result.sets : null,
  };
}

export function practiceSummary(logs: Practice[], today = getTodayKey()) {
  const rows = logs.filter((row) => row.date <= today);
  const start = addDaysKey(today, -6);
  const previous = addDaysKey(start, -7);
  const recent = totals(rows.filter((row) => row.date >= start)).accuracy;
  const earlier = totals(rows.filter((row) => row.date >= previous && row.date < start)).accuracy;
  const topics = [...new Set(rows.map((row) => row.topic))]
    .map((topic) => ({
      topic,
      ...totals(rows.filter((row) => row.topic === topic)),
    }))
    .filter((row) => row.attempted >= 5)
    .sort((a, b) => Number(a.accuracy) - Number(b.accuracy));
  return {
    ...totals(rows),
    improvement: recent === null || earlier === null ? null : recent - earlier,
    weakest: topics.length > 1 && topics[0].accuracy !== topics[1].accuracy ? topics[0] : null,
  };
}

// A generated exercise, isolated from logged results until the student saves it.
export function makeDI(random = Math.random) {
  const values = Array.from({ length: 5 }, () => 20 * (1 + Math.floor(random() * 9)));
  const [a, b, c, d, e] = values;
  const total = a + b + c + d + e;
  const questions = [
    { prompt: 'How many books were borrowed in the first two days?', answer: a + b, steps: a + ' + ' + b },
    {
      prompt: 'What was the absolute difference between Wednesday and Friday?',
      answer: Math.abs(c - e),
      steps: '|' + c + ' − ' + e + '|',
    },
    { prompt: 'What was the daily average for the five days?', answer: total / 5, steps: total + ' ÷ 5' },
    {
      prompt: 'If Thursday’s count increased by 25%, what would the new count be?',
      answer: (d * 5) / 4,
      steps: d + ' + ' + d + ' ÷ 4',
    },
  ];
  return { values, questions };
}

// Commas, escaped quotes, CRLF and quoted newlines in a UTF-8 CSV.
export function parseCsv(source: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '',
    quoted = false,
    closed = false;
  const csv = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n';
  for (let i = 0; i < csv.length; i++) {
    const ch = csv[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (csv[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        quoted = false;
        closed = true;
      }
    } else if (ch === ',' || ch === '\n') {
      row.push(cell.trim());
      cell = '';
      closed = false;
      if (ch === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else if (closed && ch.trim()) throw Error('Unexpected text after a closing quote.');
    else if (ch === '"' && cell.trim() === '') {
      cell = '';
      quoted = true;
    } else cell += ch;
  }
  if (quoted) throw Error('The CSV has an unclosed quote.');
  return rows;
}
export function newCard(today = getTodayKey()): Card {
  return { id: crypto.randomUUID(), title: '', detail: '', date: today, due: today, level: 0, bookmarked: false };
}
export function importCards(
  source: string,
  book: 'awareness' | 'vocabulary',
  existing: Card[],
  category: string,
  today = getTodayKey(),
) {
  const csv = book === 'vocabulary';
  const rows = csv
    ? parseCsv(source)
    : source
        .split(/\r?\n/)
        .map((s) => [s.trim()])
        .filter(([s]) => s);
  const columns = csv ? (rows.shift() ?? []).map((s) => s.toLowerCase().replace(/[_\s]/g, '')) : [];
  if (csv && (!columns.includes('word') || !columns.includes('meaning')))
    throw Error('Add a header row containing Word and Meaning.');
  if (!rows.length) throw Error('No entries found.');
  if (rows.length > 500) throw Error('Please import up to 500 entries at a time.');
  const seen = new Set(existing.map((card) => [card.title, card.detail].join('\n').toLowerCase()));
  const cards: Card[] = [];
  rows.forEach((cells, i) => {
    const read = (...names: string[]) => cells[columns.findIndex((name) => names.includes(name))] ?? '';
    const [front, ...back] = cells[0].split('|');
    const title = csv ? read('word') : front.trim();
    const detail = csv ? read('meaning') : back.join('|').trim() || title;
    if (!title || !detail) throw Error('Entry ' + (i + 1) + ' is missing a title or answer.');
    if (title.length > 500 || detail.length > 8000 || cells.join('').length > 14000)
      throw Error('Entry ' + (i + 1) + ' is too long. Use up to 500 characters for titles and 8,000 for answers.');
    const key = [title, detail].join('\n').toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    const extra = csv
      ? {
          explanation: read('explanation', 'simpleenglish', 'simpleenglishexplanation'),
          hinglish: read('hinglish', 'hinglishexplanation'),
          synonyms: read('synonyms'),
          antonyms: read('antonyms'),
          example: read('example', 'examplesentence'),
        }
      : { category };
    cards.push({ ...newCard(today), ...extra, title, detail });
  });
  return { cards, skipped: rows.length - cards.length };
}
