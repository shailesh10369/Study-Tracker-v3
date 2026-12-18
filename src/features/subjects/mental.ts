import { integer } from './drill';

type Example = { question: string; steps: string[]; answer: number };
type Method = { title: string; tip: string; example: (n: number) => Example };
function multiply(k: number, tip: string, step: (n: number) => string[]): Method {
  return {
    title: 'Multiply by ' + k,
    tip,
    example: (n) => ({ question: n + ' × ' + k, steps: step(n), answer: n * k }),
  };
}
export const methods: Method[] = [
  multiply(5, 'Halve the number, then multiply by ten.', (n) => [n + ' ÷ 2 = ' + n / 2, n / 2 + ' × 10']),
  multiply(9, 'Count ten copies and take one back.', (n) => [n + ' × 10 = ' + n * 10, n * 10 + ' − ' + n]),
  multiply(11, 'Add one copy to ten copies.', (n) => [n + ' × 10 = ' + n * 10, n * 10 + ' + ' + n]),
  multiply(25, 'Divide by four, then multiply by a hundred.', (n) => [n + ' ÷ 4 = ' + n / 4, n / 4 + ' × 100']),
  multiply(50, 'Half of one hundred is fifty.', (n) => [n + ' ÷ 2 = ' + n / 2, n / 2 + ' × 100']),
  multiply(99, 'Start with a hundred copies, subtract one.', (n) => [
    n + ' × 100 = ' + n * 100,
    n * 100 + ' − ' + n,
  ]),
  {
    title: 'Multiply near 100',
    tip: 'Find the deficits from 100. Cross-subtract, scale by 100, then add the product of the deficits.',
    example: (n) => {
      const a = 2 + (n % 8),
        b = 1 + (n % 5);
      return {
        question: 100 - a + ' × ' + (100 - b),
        steps: [
          'Deficits of ' + a + ' and ' + b,
          100 - a + ' − ' + b + ' = ' + (100 - a - b),
          100 - a - b + ' × 100 + ' + a + ' × ' + b,
        ],
        answer: (100 - a) * (100 - b),
      };
    },
  },
  {
    title: 'Square ending in 5',
    tip: 'Multiply the leading digits by their successor and append 25.',
    example: (n) => {
      const a = 1 + (n % 15);
      return {
        question: a * 10 + 5 + '²',
        steps: [a + ' × ' + (a + 1) + ' = ' + a * (a + 1), a * (a + 1) + ' × 100 + 25'],
        answer: (a * 10 + 5) ** 2,
      };
    },
  },
  {
    title: 'Difference of squares',
    tip: 'For equally spaced factors, square the midpoint and subtract the squared offset.',
    example: (n) => {
      const m = Math.round(n / 10) * 10,
        b = (n % 6) + 1;
      return {
        question: m + b + ' × ' + (m - b),
        steps: [m + '² − ' + b + '²', m * m + ' − ' + b * b],
        answer: m * m - b * b,
      };
    },
  },
  {
    title: 'Percentage interchange',
    tip: 'Swap the base and percentage when the other way is easier.',
    example: (n) => ({ question: n + '% of 25', steps: ['25% of ' + n, n + ' ÷ 4'], answer: n / 4 }),
  },
  {
    title: 'Fast addition',
    tip: 'Round a term up, then compensate.',
    example: (n) => ({
      question: n + ' + 198',
      steps: [n + ' + 200 = ' + (n + 200), n + 200 + ' − 2'],
      answer: n + 198,
    }),
  },
  {
    title: 'Fast subtraction',
    tip: 'Round the subtrahend up, then add back the difference.',
    example: (n) => ({
      question: n + 200 + ' − 197',
      steps: [n + 200 + ' − 200 = ' + n, n + ' + 3'],
      answer: n + 3,
    }),
  },
  {
    title: 'Fraction shortcut',
    tip: 'Replace 12.5% by one eighth, then halve three times.',
    example: (n) => ({
      question: '12.5% of ' + n * 8,
      steps: [n * 8 + ' ÷ 2 = ' + n * 4, n * 4 + ' ÷ 2 = ' + n * 2, n * 2 + ' ÷ 2'],
      answer: n,
    }),
  },
  {
    title: 'Divisibility by 9',
    tip: 'A number and its digit sum leave the same remainder modulo nine. A remainder of zero means it is divisible by nine.',
    example: (n) => {
      const x = 89 * n + 7;
      const sum = String(x)
        .split('')
        .reduce((t, c) => t + Number(c), 0);
      return {
        question: 'Remainder of ' + x + ' ÷ 9',
        steps: [String(x).split('').join(' + ') + ' = ' + sum, sum + ' − ' + Math.floor(sum / 9) * 9],
        answer: x % 9,
      };
    },
  },
  {
    title: 'Round factors first',
    tip: 'For an explicit estimate, round each factor before multiplying. Follow the precision requested in the exam.',
    example: (n) => ({
      question: n + 0.2 + ' × 9.9',
      steps: ['Round both factors to whole numbers', n + ' × 10'],
      answer: n * 10,
    }),
  },
  {
    title: 'Estimate a square root',
    tip: 'Near a square, divide the excess by twice its root. Add it to the root and give the estimate to one decimal place.',
    example: (n) => {
      const x = n ** 2 + n;
      return {
        question: '√' + x,
        steps: [x + ' = ' + n + '² + ' + n, n + ' ÷ ' + 2 * n + ' = 0.5', n + ' + 0.5'],
        answer: n + 0.5,
      };
    },
  },
];
export function another(method: Method, previous: string) {
  let sample = method.example(integer(12, 98));
  for (let i = 0; i < 20 && sample.question === previous; i++) sample = method.example(integer(12, 98));
  return sample;
}
