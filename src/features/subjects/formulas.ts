// @ marks an input in trusted, static TeX. The symbolic equation and the
// substituted example are generated from the same expression. Each example
// carries a separately calculated answer, checked against the live solver.
type Answer = number | number[];
type Solver = (...inputs: number[]) => Answer;
const t = String.raw;
const positive = (...xs: number[]) => xs.every((x) => x > 0);
const natural = (...xs: number[]) => positive(...xs) && xs.every(Number.isSafeInteger);
const reals = (...xs: number[]) => xs.every(Number.isFinite);
const pct = (...xs: number[]) => xs.every((x) => x >= 0 && x <= 100);
const probability = (...xs: number[]) => xs.every((x) => x >= 0 && x <= 1);
const symbols: Record<string, string> = {
  'Old mean': t`\bar{x}`,
  'Sum of all observations': t`\sum x_i`,
  'Cost price': 'CP',
  'Selling price': 'SP',
  'Sale price': 'SP',
  'Marked price': 'MP',
  'New value': 'New',
  'Original value': 'Original',
  Base: 'Base',
  Percentage: 'Rate',
  'Interest earned': 'SI',
  'First capital': 'C1',
  'Second capital': 'C2',
  'Initial capital': 'C1',
  'Other capital': 'C2',
};

function asTex(n: number) {
  const [base, power] = String(n).split('e');
  return power ? base + t`\times 10^{` + Number(power) + '}' : base;
}
function formula(
  label: string,
  source: string,
  explanation: string,
  condition: string,
  keys: string,
  example: number[],
  expected: Answer,
  solve: Solver,
  valid = positive,
) {
  const inputs = keys.split('|').map((s) => {
    const [name, ...rest] = s.split(' ');
    const meaning = rest.join(' ');
    const short = symbols[meaning] ?? name;
    const tex = short.length > 1 && !short.includes('\\') ? '\\mathrm{' + short + '}' : short;
    return { name, meaning, tex, short: short.startsWith('\\') ? (name === 'M' ? 'x̄' : 'Σx') : short };
  });
  function substitute(numbers?: number[]) {
    return source.replace(/@([a-zA-Z])/g, (_, key) => {
      const i = inputs.findIndex((v) => v.name === key);
      return numbers ? t`\big(` + asTex(numbers[i]) + t`\big)` : '{' + inputs[i].tex + '}';
    });
  }
  function calculate(values: number[]) {
    if (values.length !== inputs.length || !reals(...values) || !valid(...values)) return null;
    const answer = [solve(...values)].flat();
    return reals(...answer) ? answer : null;
  }
  function solution(values: number[]) {
    const answer = calculate(values);
    if (!answer) return null;
    const rounded = answer.map((n) => Number(n.toPrecision(10)));
    const approx = source.includes(t`\approx`) || answer.some((v, i) => rounded[i] !== v);
    const unit = source.endsWith(t`\%`) ? t`\%` : '';
    return substitute(values) + (approx ? t`\approx` : '=') + rounded.map(asTex).join(t`,\quad `) + unit;
  }
  return { label, tex: substitute(), explanation, condition, inputs, example, expected, calculate, solution };
}
export type Formula = ReturnType<typeof formula> & {
  steps?: (value: number) => string[];
  question?: string;
  expand?: (...values: number[]) => string[];
};
const f = formula;
const interest = 'P Principal|R Annual rate (%)|T Years';
const annual = 'Use whole years with annual compounding and a fixed positive rate.';
const completeYears = (p: number, r: number, y: number) => positive(p, r) && natural(y);
const price = 'C Cost price|V Selling price';
const velocity = 'u First speed|v Second speed';
const labours = 'a Days for A|b Days for B';
const coefficients = 'a Quadratic coefficient|b Linear coefficient|c Constant';
const disc = (a: number, b: number, c: number) => b * b - 4 * a * c;
const selection = (n: number, r: number) =>
  Number.isSafeInteger(n) && Number.isSafeInteger(r) && r >= 0 && r <= n && n <= 50;
function perm(n: number, r: number) {
  let result = 1;
  for (let i = 0; i < r; i++) result *= n - i;
  return result;
}
function gcd(a: number, b: number) {
  while (b) [a, b] = [b, a % b];
  return a;
}
const pi = Math.PI;
const basic = 'Use consistent units and positive measurements.';
const real = 'Works for any real values.';
const whole = 'Use a positive whole number.';
const ratio = 'a First weight|b Second weight|T Total';
const revenue = 'C Initial capital|D Other capital|P Total profit';
const downstream = 'b Boat speed in still water|c Current speed';
const boat = (b: number, c: number) => b > c && c >= 0;
const odds = 'p Probability of A|q Probability of B';
const arrangement = 'n Total items|r Items selected';
const count = 'Use distinct items and whole numbers with 0 ≤ r ≤ n ≤ 50. Large results are rounded.';
const tube = 'a Hours to fill|b Hours to empty';
const mixture = 'a Cheaper price|b Dearer price|m Mean price';
const mix = (a: number, b: number, m: number) => a >= 0 && a < m && m < b;
const ages = 'a Older age|b Younger age|t Years';
const square = 'a First term|b Second term';

function divisibility(
  divisor: number,
  example: number,
  explanation: string,
  check: (n: number) => string,
): Formula {
  return {
    ...f(
      `Divisible by ${divisor}`,
      t`@n\bmod ${divisor}`,
      explanation,
      'Enter a nonnegative whole number. A remainder of zero means it divides exactly.',
      'n Number to test',
      [example],
      0,
      (n) => n % divisor,
      (n) => Number.isSafeInteger(n) && n >= 0,
    ),
    tex: t`${divisor}\mid n\quad\iff\quad n\bmod ${divisor}=0`,
    steps: (n) => [
      explanation,
      check(n),
      n % divisor
        ? `${n} is not divisible by ${divisor}. The remainder is ${n % divisor}.`
        : `${n} ÷ ${divisor} = ${n / divisor} exactly.`,
    ],
  };
}

const digitsOf = (n: number) => String(n).split('').map(Number);
const digitSum = (n: number) => digitsOf(n).reduce((sum, d) => sum + d, 0);
const addDigits = (n: number) => `${digitsOf(n).join(' + ')} = ${digitSum(n)}.`;
const tailCheck = (places: number, divisor: number) => (n: number) => {
  const tail = String(n).slice(-places);
  return `${tail} ÷ ${divisor} gives ${Math.floor(Number(tail) / divisor)} with remainder ${Number(tail) % divisor}.`;
};
const jointCheck = (factor: number) => (n: number) =>
  `${addDigits(n)} This sum ${digitSum(n) % 3 ? 'fails' : 'passes'} the test for 3. ${tailCheck(factor === 4 ? 2 : 1, factor)(n)}`;

// Split a number at the nearest ten, keeping the sign of the offset.
function nearTen(power: 2 | 3): Formula {
  const square = power === 2;
  return {
    ...f(
      square ? 'Square near a multiple of ten' : 'Cube near a multiple of ten',
      t`@n^${power}`,
      'Take the nearest ten as a. The offset d is the number minus a. Keep its sign.',
      'Enter a whole number from 1 to 999.',
      'n Number',
      [square ? 98 : 21],
      square ? 9604 : 9261,
      (n) => n ** power,
      (n) => natural(n) && n <= 999,
    ),
    tex: square ? t`(a+d)^2=a(a+2d)+d^2` : t`(a+d)^3=a^3+3ad(a+d)+d^3`,
    steps: (n) => {
      const a = Math.round(n / 10) * 10;
      const d = n - a;
      const first = square ? a * (a + 2 * d) : a ** 3 + 3 * a * d * n;
      return [
        `a = ${a} and d = ${n} − ${a} = ${d}.`,
        square
          ? `Shift once more by d, then multiply. ${a} × ${n + d} = ${first}.`
          : `Add the middle terms to the base cube. ${a ** 3} + 3 × ${a} × (${d}) × ${n} = ${first}.`,
        `Add the offset ${square ? 'squared' : 'cubed'}. ${first} + (${d ** power}) = ${n ** power}.`,
      ];
    },
  };
}

export const topics: Record<string, Formula[]> = {
  'Divisibility tests': [
    divisibility(
      18,
      342,
      'Check that the number is even and its digit sum is divisible by nine.',
      (n) =>
        'Last digit = ' +
        (n % 10) +
        '. Digit sum = ' +
        String(n)
          .split('')
          .reduce((sum, d) => sum + Number(d), 0) +
        '. Test both 2 and 9.',
    ),
    divisibility(2, 134, 'Check for an even last digit, including zero.', tailCheck(1, 2)),
    divisibility(3, 462, 'Add the digits. The sum must be divisible by 3.', addDigits),
    divisibility(4, 1316, 'Check whether the last two digits form a multiple of 4.', tailCheck(2, 4)),
    divisibility(5, 345, 'The last digit must be 0 or 5.', tailCheck(1, 5)),
    divisibility(6, 354, 'Check for both an even last digit and a digit sum divisible by 3.', jointCheck(2)),
    divisibility(
      7,
      203,
      'Remove the last digit and subtract twice that digit from the rest. Check for a multiple of 7, including zero.',
      (n) =>
        `${Math.floor(n / 10)} − 2 × ${n % 10} = ${Math.floor(n / 10) - 2 * (n % 10)}. Repeat on the absolute value if needed.`,
    ),
    divisibility(8, 5128, 'Check whether the last three digits form a multiple of 8.', tailCheck(3, 8)),
    divisibility(9, 729, 'Add the digits. The sum must be divisible by 9.', addDigits),
    divisibility(10, 240, 'The last digit must be 0.', tailCheck(1, 10)),
    divisibility(
      11,
      2728,
      'Alternate plus and minus signs between digits. The result must be zero or a multiple of 11.',
      (n) => {
        const digits = digitsOf(n);
        return (
          digits.map((d, i) => (i === 0 ? '' : i % 2 ? ' − ' : ' + ') + d).join('') +
          ' = ' +
          digits.reduce((sum, d, i) => sum + (i % 2 ? -d : d), 0) +
          '.'
        );
      },
    ),
    divisibility(
      12,
      816,
      'Check that the digit sum is divisible by 3 and the last two digits by 4.',
      jointCheck(4),
    ),
    divisibility(15, 735, 'Check for a digit sum divisible by 3 and a last digit of 0 or 5.', jointCheck(5)),
    divisibility(25, 1175, 'Look for an ending of 00, 25, 50 or 75.', tailCheck(2, 25)),
  ],
  'Square tricks': [
    {
      ...f(
        'Square a number ending in 5',
        t`(10@a+5)^2=100@a(@a+1)+25`,
        'Multiply the digits before 5 by their successor, then append 25.',
        'For 85 enter 8. For 105 enter 10. Use a whole number from 0 to 999.',
        'a Digits before the final 5',
        [8],
        7225,
        (a) => (10 * a + 5) ** 2,
        (a) => Number.isInteger(a) && a >= 0 && a <= 999,
      ),
      steps: (a) => [
        `Drop the final 5 from ${10 * a + 5} to get ${a}.`,
        `${a} × ${a + 1} = ${a * (a + 1)}.`,
        `Append 25 to get ${(a * 10 + 5) ** 2}.`,
      ],
    },
    nearTen(2),
  ],
  'Cube tricks': [
    nearTen(3),
    {
      ...f(
        'Cube by doubling',
        t`(2@a)^3=8@a^3`,
        'Halve an even number, cube the smaller value and double the result three times.',
        'For 24 enter 12. Use a positive whole number up to 999.',
        'a Half of your number',
        [12],
        13824,
        (a) => (2 * a) ** 3,
        (a) => natural(a) && a <= 999,
      ),
      steps: (a) => [
        `${2 * a} ÷ 2 = ${a}.`,
        `${a}³ = ${a ** 3}.`,
        `Double three times. ${a ** 3} → ${2 * a ** 3} → ${4 * a ** 3} → ${8 * a ** 3}.`,
      ],
    },
  ],
  Percentages: [
    f(
      'Percentage change',
      t`\frac{@N-@O}{@O}\times100\%`,
      'Measure growth or decline against the original value.',
      'The original must be positive.',
      'N New value|O Original value',
      [150, 120],
      25,
      (n, o) => ((n - o) * 100) / o,
      (_, o) => o > 0,
    ),
    f(
      'Part of a number',
      t`@x\%\text{ of }@N=\frac{@x@N}{100}`,
      'Divide the rate by 100, then multiply by the base value.',
      'Use the percentage as a number, e.g. 15 for 15%.',
      'x Percentage|N Base',
      [15, 320],
      48,
      (x, n) => (x * n) / 100,
      reals,
    ),
    f(
      'Fraction to percentage',
      t`\frac{@a}{@b}\times100\%`,
      'Scale a fraction to a base of 100.',
      'The denominator cannot be zero.',
      'a Numerator|b Denominator',
      [3, 8],
      37.5,
      (a, b) => (100 * a) / b,
      (_, b) => b !== 0,
    ),
    f(
      'Successive changes',
      t`\left(@a+@b+\frac{@a@b}{100}\right)\%`,
      'Include the cross term because the second change acts on the new base.',
      'Use negative rates for decreases, down to −100%.',
      'a First change (%)|b Second change (%)',
      [20, -10],
      8,
      (a, b) => a + b + (a * b) / 100,
      (a, b) => a >= -100 && b >= -100,
    ),
    f(
      'A is x% more than B • B is below A by',
      t`\frac{@x}{100+@x}\times100\%`,
      'Switch the base to the larger amount.',
      'Use a positive increase on a positive base.',
      'x Increase (%)',
      [25],
      20,
      (x) => (100 * x) / (100 + x),
    ),
    f(
      'A is x% less than B • B exceeds A by',
      t`\frac{@x}{100-@x}\times100\%`,
      'Switch the base to the smaller amount.',
      'Use a reduction below 100%.',
      'x Reduction (%)',
      [20],
      25,
      (x) => (100 * x) / (100 - x),
      (x) => x >= 0 && x < 100,
    ),
  ],
  'Ratio and proportion': [
    f(
      'Proportion',
      t`\frac{@a}{@b}=\frac{@c}{d}\Rightarrow d=\frac{@b@c}{@a}`,
      'Cross-multiply to find the missing fourth term d.',
      'Use positive terms.',
      'a First|b Second|c Third',
      [2, 5, 6],
      15,
      (a, b, c) => (b * c) / a,
    ),
    f(
      'Mean proportional',
      t`\sqrt{@a@b}`,
      'Find a middle term that makes both ratios equal.',
      'Use positive terms.',
      'a First term|b Last term',
      [4, 25],
      10,
      (a, b) => Math.sqrt(a * b),
    ),
    f(
      'First share in a ratio',
      t`\frac{@a@T}{@a+@b}`,
      'Divide by the sum of parts and take the first weight.',
      'For a two-way split with positive weights.',
      ratio,
      [3, 5, 640],
      240,
      (a, b, total) => (a * total) / (a + b),
    ),
    f(
      'Inverse proportion',
      t`t_2=\frac{@m@t}{@n}`,
      'Scale the time in reverse proportion to the workforce.',
      'Same job and equal, constant worker efficiency.',
      'm Original workers|t Original time|n New workers',
      [8, 15, 12],
      10,
      (m, t, n) => (m * t) / n,
      (m, t, n) => natural(m, n) && t > 0,
    ),
  ],
  Average: [
    f(
      'Arithmetic mean',
      t`\bar{x}=\frac{@S}{@n}`,
      'Divide the sum of observations by their count.',
      'The count must be a positive integer.',
      'S Sum of all observations|n Count',
      [175, 5],
      35,
      (s, n) => s / n,
      (_, n) => natural(n),
    ),
    f(
      'First n natural numbers',
      t`\bar{x}=\frac{@n+1}{2}`,
      'The average from 1 to n is the midpoint.',
      whole,
      'n Last number',
      [20],
      10.5,
      (n) => (n + 1) / 2,
      natural,
    ),
    f(
      'New mean after adding x',
      t`\frac{@n@M+@x}{@n+1}`,
      'Recover the old total before adding one new observation.',
      'The original count must be a positive integer.',
      'n Original count|M Old mean|x New observation',
      [4, 30, 50],
      34,
      (n, m, x) => (n * m + x) / (n + 1),
      (n) => natural(n),
    ),
    f(
      'Weighted mean',
      t`\frac{@a@x+@b@y}{@a+@b}`,
      'Weight the two means by their group sizes.',
      'Use positive group sizes.',
      'a First size|x First mean|b Second size|y Second mean',
      [20, 70, 30, 80],
      76,
      (a, x, b, y) => (a * x + b * y) / (a + b),
      (a, _, b) => natural(a, b),
    ),
  ],
  'Profit and loss': [
    f(
      'Profit percentage',
      t`\frac{@V-@C}{@C}\times100\%`,
      'Subtract what you paid from what you received. Divide the gain by your cost, then multiply by 100.',
      'Selling price must be at least the positive cost.',
      price,
      [400, 480],
      20,
      (c, v) => ((v - c) * 100) / c,
      (c, v) => v >= c && c > 0,
    ),
    f(
      'Loss percentage',
      t`\frac{@C-@V}{@C}\times100\%`,
      'Subtract the selling price from the cost. Divide this loss by the original cost and multiply by 100.',
      'Use a nonnegative selling price no higher than cost.',
      price,
      [500, 425],
      15,
      (c, v) => ((c - v) * 100) / c,
      (c, v) => c > 0 && v >= 0 && v <= c,
    ),
    f(
      'Selling price at p% profit',
      t`@C\left(1+\frac{@p}{100}\right)`,
      'Add the desired gain to the cost.',
      'The profit rate is based on cost.',
      'C Cost price|p Profit (%)',
      [250, 20],
      300,
      (c, p) => c * (1 + p / 100),
    ),
    f(
      'Cost price at p% profit',
      t`\frac{100@V}{100+@p}`,
      'Reverse the gain multiplier to recover the cost.',
      'The profit rate is based on cost.',
      'V Selling price|p Profit (%)',
      [360, 20],
      300,
      (v, p) => (100 * v) / (100 + p),
    ),
    f(
      'Equal selling prices',
      t`\text{Net loss}=\frac{@p^2}{100}\%`,
      'The higher cost of the loss-making item outweighs the gain.',
      'Sell two items at the same price with equal gain and loss rates below 100%.',
      'p Matched rate (%)',
      [20],
      4,
      (p) => (p * p) / 100,
      (p) => p >= 0 && p < 100,
    ),
  ],
  Discount: [
    f(
      'Discount percentage',
      t`\frac{@L-@V}{@L}\times100\%`,
      'Use the marked price as the base.',
      'Sale price lies between zero and the positive marked price.',
      'L Marked price|V Sale price',
      [800, 600],
      25,
      (l, v) => ((l - v) * 100) / l,
      (l, v) => l > 0 && v >= 0 && v <= l,
    ),
    f(
      'Selling price after d% discount',
      t`@L\left(1-\frac{@d}{100}\right)`,
      'Multiply by the fraction still payable.',
      'Use a discount from 0 to 100%.',
      'L Marked price|d Discount (%)',
      [500, 15],
      425,
      (l, d) => l * (1 - d / 100),
      (l, d) => l > 0 && pct(d),
    ),
    f(
      'Successive discounts',
      t`\left(@a+@b-\frac{@a@b}{100}\right)\%`,
      'Subtract the overlap between consecutive discounts.',
      'Each rate must be from 0 to 100%.',
      'a First discount (%)|b Second discount (%)',
      [20, 10],
      28,
      (a, b) => a + b - (a * b) / 100,
      pct,
    ),
    f(
      'Original marked price',
      t`\frac{100@V}{100-@d}`,
      'Reverse the discount to recover the list price.',
      'Use a discount below 100%.',
      'V Selling price|d Discount (%)',
      [630, 10],
      700,
      (v, d) => (v * 100) / (100 - d),
      (v, d) => v > 0 && d >= 0 && d < 100,
    ),
  ],
  'Simple interest': [
    f(
      'Simple interest',
      t`SI=\frac{@P\times@R\times@T}{100}`,
      'Interest accrues on the original principal only.',
      'Keep time in years at a fixed positive annual rate.',
      interest,
      [5000, 8, 3],
      1200,
      (p, r, y) => (p * r * y) / 100,
    ),
    f(
      'Simple amount',
      t`A=@P\left(1+\frac{@R@T}{100}\right)`,
      'Add simple interest to principal.',
      'For a fixed rate without compounding.',
      interest,
      [5000, 8, 3],
      6200,
      (p, r, y) => p * (1 + (r * y) / 100),
    ),
    f(
      'Annual simple rate',
      t`R=\frac{100@I}{@P@T}\%`,
      'Find interest per year as a share of the principal.',
      'For simple interest over a positive term.',
      'I Interest earned|P Principal|T Years',
      [900, 3000, 5],
      6,
      (i, p, y) => (100 * i) / (p * y),
    ),
    f(
      'Simple doubling time',
      t`T=\frac{100}{@R}`,
      'The interest must equal the original principal.',
      'For annual simple interest at a positive rate.',
      'R Annual rate (%)',
      [12.5],
      8,
      (r) => 100 / r,
    ),
  ],
  'Compound interest': [
    f(
      'Compound amount',
      t`A=@P\left(1+\frac{@R}{100}\right)^{@T}`,
      'Reinvest interest after every year.',
      annual,
      interest,
      [1000, 10, 3],
      1331,
      (p, r, y) => p * (1 + r / 100) ** y,
      completeYears,
    ),
    f(
      'Compound interest',
      t`CI=@P\left(1+\frac{@R}{100}\right)^{@T}-@P`,
      'Subtract the initial principal from the final balance.',
      annual,
      interest,
      [1000, 10, 3],
      331,
      (p, r, y) => p * ((1 + r / 100) ** y - 1),
      completeYears,
    ),
    f(
      'Half-yearly amount',
      t`@P\left(1+\frac{@R}{200}\right)^{2@T}`,
      'Halve the annual rate and double the number of years.',
      'Use a nominal rate and complete half years.',
      interest,
      [1000, 10, 1],
      1102.5,
      (p, r, y) => p * (1 + r / 200) ** (2 * y),
      (p, r, y) => completeYears(p, r, 2 * y),
    ),
    f(
      'Difference after two years',
      t`CI-SI=@P\left(\frac{@R}{100}\right)^2`,
      'Only the interest on first-year interest creates the difference.',
      'Use the same rate for two years with annual compounding.',
      'P Principal|R Annual rate (%)',
      [5000, 8],
      32,
      (p, r) => p * (r / 100) ** 2,
    ),
    f(
      'Annual depreciation',
      t`@P\left(1-\frac{@R}{100}\right)^{@T}`,
      'Find the remaining value after repeated percentage losses.',
      'Use whole years at a loss rate from 0 to 100%.',
      'P Original value|R Annual loss (%)|T Years',
      [2000, 10, 2],
      1620,
      (p, r, y) => p * (1 - r / 100) ** y,
      (p, r, y) => p > 0 && pct(r) && natural(y),
    ),
  ],
  'Time and work': [
    f(
      'Work completed',
      t`W=@r@t`,
      'Multiply output per hour by productive hours.',
      'Assume constant output.',
      'r Units per hour|t Hours',
      [12, 4],
      48,
      (r, t) => r * t,
    ),
    f(
      'Combined daily rate',
      t`\frac1{@a}+\frac1{@b}`,
      'Add the fractions of a job done per day.',
      'Both work simultaneously on the same job at constant rates.',
      labours,
      [6, 12],
      0.25,
      (a, b) => 1 / a + 1 / b,
    ),
    f(
      'Time together',
      t`T=\frac{@a@b}{@a+@b}`,
      'Invert the combined daily rate to find days needed.',
      'Assume independent constant rates on one job.',
      labours,
      [10, 15],
      6,
      (a, b) => (a * b) / (a + b),
    ),
    f(
      'Second worker alone',
      t`\frac{@a@t}{@a-@t}`,
      'Remove A’s rate from the joint rate to obtain B’s time.',
      'Together they finish faster than A alone.',
      'a Days for A|t Days together',
      [12, 8],
      24,
      (a, t) => (a * t) / (a - t),
      (a, t) => a > t && t > 0,
    ),
  ],
  'Pipes and cisterns': [
    f(
      'Fill in a hours, drain in b hours',
      t`\frac1{@a}-\frac1{@b}`,
      'The outlet subtracts from the fraction filled per hour.',
      'Both pipes flow steadily while water is available.',
      tube,
      [4, 8],
      0.125,
      (a, b) => 1 / a - 1 / b,
    ),
    f(
      'Fill with an open drain',
      t`\frac{@a@b}{@b-@a}`,
      'Invert the net rate to find hours to fill.',
      'The inlet fills faster than the outlet drains.',
      tube,
      [4, 12],
      6,
      (a, b) => (a * b) / (b - a),
      (a, b) => b > a && a > 0,
    ),
    f(
      'Leak time alone',
      t`\frac{@a@t}{@t-@a}`,
      'The leak rate equals the lost filling rate. The result is hours to drain a full tank.',
      'The leak makes filling slower but filling still finishes.',
      'a Hours without leak|t Hours with leak',
      [6, 8],
      24,
      (a, t) => (a * t) / (t - a),
      (a, t) => t > a && a > 0,
    ),
  ],
  'Speed, time and distance': [
    f(
      'Speed',
      t`v=\frac{@D}{@T}`,
      'Use total distance over total travel time.',
      basic,
      'D Distance|T Time',
      [180, 3],
      60,
      (d, t) => d / t,
    ),
    f(
      'Distance',
      t`D=@v@T`,
      'Multiply average speed by elapsed time.',
      basic,
      'v Average speed|T Time',
      [45, 4],
      180,
      (v, t) => v * t,
    ),
    f(
      'Travel time',
      t`T=\frac{@D}{@v}`,
      'Divide distance by average speed.',
      basic,
      'D Distance|v Average speed',
      [150, 60],
      2.5,
      (d, v) => d / v,
    ),
    f(
      'Unit conversion',
      t`@v\,\text{km/h}=\frac{5@v}{18}\,\text{m/s}`,
      'Convert km/h to m/s using 1,000 metres per 3,600 seconds.',
      'Enter speed in kilometres per hour.',
      'v Speed (km/h)',
      [72],
      20,
      (v) => (5 * v) / 18,
    ),
    f(
      'Relative speed • same direction',
      t`\left|@u-@v\right|`,
      'Subtract speeds to find how fast the separation changes.',
      'Travel along parallel paths in the same direction.',
      velocity,
      [60, 48],
      12,
      (u, v) => Math.abs(u - v),
    ),
    f(
      'Relative speed • opposite directions',
      t`@u+@v`,
      'Sum speeds to find how fast separation changes.',
      'Travel in opposite directions along parallel paths.',
      velocity,
      [60, 48],
      108,
      (u, v) => u + v,
    ),
    f(
      'Equal distance average speed',
      t`\frac{2@u@v}{@u+@v}`,
      'The slower leg takes longer, so use the harmonic mean.',
      'Only for two equal distances with no stops.',
      velocity,
      [40, 60],
      48,
      (u, v) => (2 * u * v) / (u + v),
    ),
  ],
  Trains: [
    f(
      'Train crossing a pole',
      t`t=\frac{@L}{@v}`,
      'Travel one train length to clear a fixed point.',
      'Use metres and metres per second for seconds.',
      'L Train length|v Speed',
      [180, 15],
      12,
      (l, v) => l / v,
    ),
    f(
      'Train crossing a platform',
      t`t=\frac{@L+@P}{@v}`,
      'Add both lengths so the rear clears the far end.',
      'Use metres and metres per second for seconds.',
      'L Train length|P Platform length|v Speed',
      [180, 120, 15],
      20,
      (l, p, v) => (l + p) / v,
    ),
    f(
      'Trains passing head-on',
      t`t=\frac{@a+@b}{@u+@v}`,
      'Divide the combined length by the closing speed.',
      'Opposite directions with consistent units.',
      'a First length|b Second length|u First speed|v Second speed',
      [150, 250, 15, 25],
      10,
      (a, b, u, v) => (a + b) / (u + v),
    ),
    f(
      'Overtaking another train',
      t`t=\frac{@a+@b}{@u-@v}`,
      'Clear both lengths using the speed advantage.',
      'Same direction with the first train faster.',
      'a First length|b Second length|u First speed|v Second speed',
      [160, 140, 25, 15],
      30,
      (a, b, u, v) => (a + b) / (u - v),
      (a, b, u, v) => positive(a, b, v) && u > v,
    ),
  ],
  'Boats and streams': [
    f(
      'Downstream and upstream',
      t`(@b+@c,\ @b-@c)`,
      'Add the current downstream and subtract it upstream.',
      'The boat must be faster than the current.',
      downstream,
      [12, 3],
      [15, 9],
      (b, c) => [b + c, b - c],
      boat,
    ),
    f(
      'Still-water speed',
      t`\frac{@D+@U}{2}`,
      'Averaging the speeds cancels the current.',
      'Downstream speed is at least upstream speed.',
      'D Downstream|U Upstream',
      [15, 9],
      12,
      (d, u) => (d + u) / 2,
      (d, u) => d >= u && u > 0,
    ),
    f(
      'Stream speed',
      t`\frac{@D-@U}{2}`,
      'The difference is twice the current.',
      'Downstream speed is at least upstream speed.',
      'D Downstream|U Upstream',
      [15, 9],
      3,
      (d, u) => (d - u) / 2,
      (d, u) => d >= u && u > 0,
    ),
    f(
      'Boat return journey',
      t`\frac{2@d@b}{@b^2-@c^2}`,
      'Add the times taken upstream and downstream.',
      'Equal distances and a current slower than the boat.',
      'd One-way distance|b Still-water speed|c Current speed',
      [24, 10, 2],
      5,
      (d, b, c) => (2 * d * b) / (b * b - c * c),
      (d, b, c) => d > 0 && boat(b, c),
    ),
  ],
  Partnership: [
    f(
      'Equal-term profit share',
      t`\frac{@C@P}{@C+@D}`,
      'The first partner receives profit in proportion to capital.',
      'Two investments over equal periods.',
      revenue,
      [3000, 5000, 1600],
      600,
      (c, d, p) => (c * p) / (c + d),
    ),
    f(
      'Capital-time ratio',
      t`\frac{@C@t}{@D@u}`,
      'Compare the first partner’s capital-time product with the second.',
      'Both durations use the same time unit.',
      'C First capital|t First term|D Second capital|u Second term',
      [500, 12, 750, 4],
      2,
      (c, t, d, u) => (c * t) / (d * u),
    ),
    f(
      'Unequal-term profit share',
      t`\frac{@C@t@P}{@C@t+@D@u}`,
      'Multiply the first partner’s weight fraction by total profit.',
      'Use fixed capital over each partner’s term.',
      'C First capital|t First term|D Second capital|u Second term|P Total profit',
      [500, 12, 750, 4, 900],
      600,
      (c, t, d, u, p) => (c * t * p) / (c * t + d * u),
    ),
  ],
  'Mixture and alligation': [
    f(
      'Alligation • cheaper to dearer',
      t`\frac{@b-@m}{@m-@a}`,
      'Divide opposite price differences to get cheaper units per dearer unit.',
      'The mean must lie strictly between both unit prices.',
      mixture,
      [20, 50, 30],
      2,
      (a, b, m) => (b - m) / (m - a),
      mix,
    ),
    f(
      'Cheaper share of a mixture',
      t`\frac{@b-@m}{@b-@a}`,
      'Find the fraction of the total quantity at the lower price.',
      'The mean must lie strictly between both unit prices.',
      mixture,
      [20, 60, 30],
      0.75,
      (a, b, m) => (b - m) / (b - a),
      mix,
    ),
    f(
      'Repeated replacement',
      t`@V\left(1-\frac{@x}{@V}\right)^{@n}`,
      'Find the original liquid remaining after repeated replacement.',
      'Start pure, mix after each refill and replace at most one tank each round.',
      'V Tank capacity|x Replaced each round|n Rounds',
      [100, 20, 3],
      51.2,
      (v, x, n) => v * (1 - x / v) ** n,
      (v, x, n) => v >= x && x > 0 && natural(n),
    ),
    f(
      'Dilution with water',
      t`@V\left(\frac{@p}{@q}-1\right)`,
      'Conserve solute to find water added.',
      'Use additive volumes and a lower positive target concentration.',
      'V Original volume|p Initial (%)|q Target (%)',
      [30, 40, 25],
      18,
      (v, p, q) => v * (p / q - 1),
      (v, p, q) => v > 0 && p > q && q > 0 && pct(p),
    ),
  ],
  'Problems on ages': [
    f(
      'Older age from sum',
      t`\frac{@S+@d}{2}`,
      'Add the age gap to the sum and halve it.',
      'Two ages with a gap no larger than their sum.',
      'S Sum of ages|d Age gap',
      [56, 16],
      36,
      (s, d) => (s + d) / 2,
      (s, d) => s >= d && d >= 0,
    ),
    f(
      'Age ratio in future',
      t`\frac{@a+@t}{@b+@t}`,
      'Add the same number of years to each age.',
      'Use positive ages in years, older first.',
      ages,
      [30, 10, 10],
      2,
      (a, b, t) => (a + t) / (b + t),
      (a, b, t) => a >= b && positive(b, t),
    ),
    f(
      'Age ratio in the past',
      t`\frac{@a-@t}{@b-@t}`,
      'Subtract the elapsed years from both ages.',
      'Both people must have been born before that date.',
      ages,
      [30, 10, 5],
      5,
      (a, b, t) => (a - t) / (b - t),
      (a, b, t) => a >= b && b > t && t > 0,
    ),
    f(
      'Years until an age multiple',
      t`\frac{@a-@k@b}{@k-1}`,
      'Find when the older age will equal a chosen multiple of the younger age.',
      'Use a multiple above 1 and no larger than the current ratio.',
      'a Older age|b Younger age|k Multiple',
      [36, 12, 2],
      12,
      (a, b, k) => (a - k * b) / (k - 1),
      (a, b, k) => k > 1 && b > 0 && a >= k * b,
    ),
  ],
  'Number system': [
    f(
      'Sum of natural numbers',
      t`\frac{@n(@n+1)}{2}`,
      'Add the integers from 1 through n by pairing opposite ends.',
      whole,
      'n Last term',
      [20],
      210,
      (n) => (n * (n + 1)) / 2,
      natural,
    ),
    f(
      'Sum of squares',
      t`\frac{@n(@n+1)(2@n+1)}6`,
      'Add the squares of the first n positive integers.',
      whole,
      'n Count',
      [5],
      55,
      (n) => (n * (n + 1) * (2 * n + 1)) / 6,
      natural,
    ),
    f(
      'Sum of cubes',
      t`\left[\frac{@n(@n+1)}2\right]^2`,
      'Square the sum of the first n positive integers.',
      whole,
      'n Count',
      [5],
      225,
      (n) => ((n * (n + 1)) / 2) ** 2,
      natural,
    ),
    f(
      'Sum of odd numbers',
      t`@n^2`,
      'Add the first n odd positive integers starting at 1.',
      whole,
      'n Count',
      [12],
      144,
      (n) => n * n,
      natural,
    ),
    f(
      'Multiples up to a limit',
      t`\left\lfloor\frac{@n}{@d}\right\rfloor`,
      'Count positive multiples by rounding the quotient down.',
      'Use positive integers including the upper endpoint.',
      'n Limit|d Divisor',
      [100, 7],
      14,
      (n, d) => Math.floor(n / d),
      natural,
    ),
  ],
  'HCF and LCM': [
    f(
      'Least common multiple',
      t`\mathrm{LCM}=\frac{@a@b}{\gcd(@a,@b)}`,
      'Divide the product by the highest common factor.',
      'Use exactly two positive integers.',
      square,
      [12, 18],
      36,
      (a, b) => (a / gcd(a, b)) * b,
      natural,
    ),
    f(
      'Euclidean step for HCF',
      t`\gcd(@a,@b)=\gcd(@b,@a\bmod @b)`,
      'Replace the larger input by the remainder until the remainder is zero.',
      'Use two positive integers.',
      square,
      [84, 36],
      12,
      gcd,
      natural,
    ),
    f(
      'Common multiples up to a limit',
      t`\left\lfloor\frac{@n}{\mathrm{LCM}(@a,@b)}\right\rfloor`,
      'Count positive integers divisible by both divisors.',
      'All values must be positive whole numbers.',
      'n Limit|a First divisor|b Second divisor',
      [100, 4, 6],
      8,
      (n, a, b) => Math.floor(n / ((a / gcd(a, b)) * b)),
      natural,
    ),
  ],
  Algebra: [
    f(
      'Square of a sum',
      t`(@a+@b)^2=@a^2+2@a@b+@b^2`,
      'Split at a round number to square mentally.',
      real,
      square,
      [50, 3],
      2809,
      (a, b) => (a + b) ** 2,
      reals,
    ),
    f(
      'Square of a difference',
      t`(@a-@b)^2=@a^2-2@a@b+@b^2`,
      'Subtract twice the product when expanding.',
      real,
      square,
      [50, 3],
      2209,
      (a, b) => (a - b) ** 2,
      reals,
    ),
    f(
      'Difference of squares',
      t`@a^2-@b^2=(@a-@b)(@a+@b)`,
      'Multiply two numbers equally spaced from a midpoint.',
      real,
      square,
      [50, 3],
      2491,
      (a, b) => a * a - b * b,
      reals,
    ),
    f(
      'Sum of cubes factorisation',
      t`@a^3+@b^3=(@a+@b)(@a^2-@a@b+@b^2)`,
      'Factor out the sum with a negative middle term.',
      real,
      square,
      [4, 3],
      91,
      (a, b) => a ** 3 + b ** 3,
      reals,
    ),
    f(
      'Arithmetic progression term',
      t`a_n=@a+(@n-1)@d`,
      'Start at the first term and count n minus one steps.',
      'The term index is a positive integer.',
      'a First term|n Index|d Common difference',
      [5, 10, 3],
      32,
      (a, n, d) => a + (n - 1) * d,
      (_, n) => natural(n),
    ),
  ],
  'Quadratic equations': [
    f(
      'Quadratic formula',
      t`x=\frac{-@b\pm\sqrt{@b^2-4@a@c}}{2@a}`,
      'Find both roots of the standard quadratic in descending powers.',
      'Use a nonzero leading coefficient and nonnegative discriminant for real roots.',
      coefficients,
      [1, -5, 6],
      [3, 2],
      (a, b, c) => [(-b + Math.sqrt(disc(a, b, c))) / (2 * a), (-b - Math.sqrt(disc(a, b, c))) / (2 * a)],
      (a, b, c) => a !== 0 && disc(a, b, c) >= 0,
    ),
    f(
      'Discriminant',
      t`\Delta=@b^2-4@a@c`,
      'Positive, zero and negative values mean two distinct, repeated and no real roots respectively.',
      'The leading coefficient must be nonzero.',
      coefficients,
      [1, -5, 6],
      1,
      disc,
      (a) => a !== 0,
    ),
    f(
      'Sum of roots',
      t`-\frac{@b}{@a}`,
      'Read the sum directly from the coefficients.',
      'Use standard descending powers with a nonzero leading coefficient.',
      'a Quadratic coefficient|b Linear coefficient',
      [2, -8],
      4,
      (a, b) => -b / a,
      (a) => a !== 0,
    ),
    f(
      'Product of roots',
      t`\frac{@c}{@a}`,
      'Divide the constant by the leading coefficient.',
      'Use a nonzero leading coefficient.',
      'a Quadratic coefficient|c Constant',
      [2, 6],
      3,
      (a, c) => c / a,
      (a) => a !== 0,
    ),
  ],
  'Mensuration 2D': [
    f(
      'Rectangle',
      t`(A,P)=(@l@b,\ 2(@l+@b))`,
      'Find area and perimeter in that order.',
      basic,
      'l Length|b Breadth',
      [8, 5],
      [40, 26],
      (l, b) => [l * b, 2 * (l + b)],
    ),
    f(
      'Circle',
      t`(A,C)=(\pi@r^2,\ 2\pi@r)`,
      'Find area and circumference from the radius.',
      basic,
      'r Radius',
      [3],
      [28.2743338823, 18.8495559215],
      (r) => [pi * r * r, 2 * pi * r],
    ),
    f(
      'Triangle area',
      t`\frac12@b@h`,
      'Take half the enclosing parallelogram.',
      'Use height perpendicular to the base.',
      'b Base|h Height',
      [12, 7],
      42,
      (b, h) => (b * h) / 2,
    ),
    f(
      'Trapezium area',
      t`\frac{(@a+@b)@h}{2}`,
      'Multiply the average parallel side by height.',
      'Measure height perpendicular to both parallel sides.',
      'a Parallel side|b Opposite parallel side|h Height',
      [6, 10, 5],
      40,
      (a, b, h) => ((a + b) * h) / 2,
    ),
    f(
      'Right triangle hypotenuse',
      t`\sqrt{@a^2+@b^2}`,
      'Use the square root of the sum of squared legs.',
      'The two input sides must meet at a right angle.',
      square,
      [6, 8],
      10,
      (a, b) => Math.hypot(a, b),
    ),
    f(
      'Rhombus area',
      t`\frac{@d@e}{2}`,
      'Multiply the diagonals and halve the result.',
      'The diagonals must be perpendicular.',
      'd First diagonal|e Second diagonal',
      [12, 16],
      96,
      (d, e) => (d * e) / 2,
    ),
    f(
      'Sector area',
      t`\frac{@x}{360}\pi@r^2`,
      'Scale the circle area by the central angle fraction.',
      'Measure the central angle from 0 to 360 degrees.',
      'x Angle in degrees|r Radius',
      [90, 4],
      12.5663706144,
      (x, r) => (x * pi * r * r) / 360,
      (x, r) => x >= 0 && x <= 360 && r > 0,
    ),
  ],
  'Mensuration 3D': [
    f(
      'Cylinder volume',
      t`\pi@r^2@h`,
      'Multiply circular base area by perpendicular height.',
      basic,
      'r Radius|h Height',
      [3, 5],
      141.3716694115,
      (r, h) => pi * r * r * h,
    ),
    f('Cube volume', t`@a^3`, 'Multiply three equal edges.', basic, 'a Edge length', [5], 125, (a) => a ** 3),
    f(
      'Sphere volume',
      t`\frac43\pi@r^3`,
      'Use the cube of the radius, not the diameter.',
      basic,
      'r Radius',
      [3],
      113.0973355292,
      (r) => (4 * pi * r ** 3) / 3,
    ),
    f(
      'Cone volume',
      t`\frac13\pi@r^2@h`,
      'Take one third the volume of a cylinder with equal base and height.',
      'Use perpendicular height.',
      'r Radius|h Height',
      [3, 5],
      47.1238898038,
      (r, h) => (pi * r * r * h) / 3,
    ),
    f(
      'Cuboid surface area',
      t`2(@l@b+@b@h+@h@l)`,
      'Sum the areas of the three pairs of faces.',
      'Use a closed rectangular box.',
      'l Length|b Breadth|h Height',
      [5, 4, 3],
      94,
      (l, b, h) => 2 * (l * b + b * h + h * l),
    ),
    f(
      'Sphere surface area',
      t`4\pi@r^2`,
      'Take four times the area of a great circle.',
      basic,
      'r Radius',
      [5],
      314.159265359,
      (r) => 4 * pi * r * r,
    ),
  ],
  Probability: [
    f(
      'Equally likely outcomes',
      t`P(E)=\frac{@f}{@n}`,
      'Divide favourable outcomes by the size of the sample space.',
      'Outcomes must be equally likely. Count favourable outcomes from zero to the total.',
      'f Favourable outcomes|n Total outcomes',
      [3, 8],
      0.375,
      (a, b) => a / b,
      (a, b) => natural(b) && Number.isInteger(a) && a >= 0 && a <= b,
    ),
    f(
      'Complement',
      t`P(A^c)=1-@p`,
      'Subtract the probability of A to find the chance it does not occur.',
      'Use a probability from 0 to 1.',
      'p Probability of A',
      [0.35],
      0.65,
      (p) => 1 - p,
      probability,
    ),
    f(
      'Both independent events',
      t`P(A\cap B)=@p@q`,
      'Multiply probabilities to find the chance of both events.',
      'Requires independence and probabilities from 0 to 1.',
      odds,
      [0.4, 0.25],
      0.1,
      (p, q) => p * q,
      probability,
    ),
    f(
      'At least one event',
      t`P(A\cup B)=@p+@q-@r`,
      'Subtract the overlap that was counted twice.',
      'The overlap cannot exceed either probability and the union cannot exceed 1.',
      odds + '|r Probability of both',
      [0.5, 0.4, 0.1],
      0.8,
      (p, q, r) => p + q - r,
      (p, q, r) => probability(p, q, r) && r <= Math.min(p, q) && p + q - r <= 1,
    ),
    f(
      'Conditional probability',
      t`P(A\mid B)=\frac{@r}{@q}`,
      'Restrict the sample space to B.',
      'B must be possible and the overlap must lie between 0 and the probability of B.',
      'r Probability of both|q Probability of B',
      [0.2, 0.5],
      0.4,
      (r, q) => (q > 0 ? r / q : NaN),
      (r, q) => probability(r, q) && r <= q && q > 0,
    ),
  ],
  'Permutation and combination': [
    f(
      'Permutations',
      t`{}^{@n}P_{@r}=\frac{@n!}{(@n-@r)!}`,
      'Count ordered selections without replacement.',
      count,
      arrangement,
      [8, 3],
      336,
      perm,
      selection,
    ),
    f(
      'Combinations',
      t`{}^{@n}C_{@r}=\frac{@n!}{@r!(@n-@r)!}`,
      'Count groups without regard to order.',
      count,
      arrangement,
      [8, 3],
      56,
      (n, r) => perm(n, r) / perm(r, r),
      selection,
    ),
    f(
      'Circular arrangements',
      t`(@n-1)!`,
      'Fix one position before arranging the remaining people.',
      'Use 1 to 50 distinct people. Rotations are equivalent but reflections can differ.',
      'n People',
      [6],
      120,
      (n) => perm(n - 1, n - 1),
      (n) => natural(n) && n <= 50,
    ),
    f(
      'Ordered selection with repetition',
      t`@n^{@r}`,
      'Multiply the available choices for each position.',
      'Use positive whole counts. Repetition is allowed in every position.',
      'n Choices|r Positions',
      [10, 4],
      10000,
      (n, r) => n ** r,
      natural,
    ),
  ],
  'Data interpretation': [
    f(
      'Pie chart angle',
      t`\frac{@v}{@T}\times360^\circ`,
      'Convert a part of the total into a sector angle in degrees.',
      'The part is nonnegative and cannot exceed the positive total.',
      'v Category value|T Total',
      [80, 400],
      72,
      (v, t) => (v / t) * 360,
      (v, t) => v >= 0 && t > 0 && v <= t,
    ),
    f(
      'Value from a pie chart',
      t`\frac{@x}{360}@T`,
      'Turn the sector’s angle into a share of the total.',
      'Use degrees from 0 to 360.',
      'x Sector angle|T Total',
      [72, 400],
      80,
      (x, t) => (x * t) / 360,
      (x, t) => x >= 0 && x <= 360 && t > 0,
    ),
    f(
      'Index number',
      t`\frac{@v}{@b}\times100`,
      'Express the current observation on a base of 100.',
      'Use a positive base value for the same quantity.',
      'v Current value|b Base year value',
      [450, 360],
      125,
      (v, b) => (v * 100) / b,
      (_, b) => b > 0,
    ),
    f(
      'Compound annual growth rate',
      t`\left[\left(\frac{@e}{@s}\right)^{1/@n}-1\right]100\%`,
      'Convert a multi-year ratio to a constant yearly percentage change.',
      'Positive endpoints and elapsed years with no intervening flows.',
      'e End value|s Start value|n Elapsed years',
      [121, 100, 2],
      10,
      (e, s, n) => ((e / s) ** (1 / n) - 1) * 100,
    ),
  ],
  Simplification: [
    f(
      'Product of powers',
      t`@a^{@m}\times@a^{@n}=@a^{@m+@n}`,
      'Add exponents of a common base.',
      'Use a positive base with real exponents.',
      'a Base|m First power|n Second power',
      [2, 4, 3],
      128,
      (a, m, n) => a ** (m + n),
      (a) => a > 0,
    ),
    f(
      'Quotient of powers',
      t`\frac{@a^{@m}}{@a^{@n}}=@a^{@m-@n}`,
      'Subtract the denominator exponent.',
      'Use a positive base with real exponents.',
      'a Base|m Top power|n Bottom power',
      [3, 5, 2],
      27,
      (a, m, n) => a ** (m - n),
      (a) => a > 0,
    ),
    f(
      'Nested powers',
      t`\left(@a^{@m}\right)^{@n}=@a^{@m@n}`,
      'Multiply exponents when raising a power to another power.',
      'Use a positive base with real exponents.',
      'a Base|m Inner power|n Outer power',
      [2, 3, 2],
      64,
      (a, m, n) => a ** (m * n),
      (a) => a > 0,
    ),
    f(
      'Product of square roots',
      t`\sqrt{@a}\sqrt{@b}=\sqrt{@a@b}`,
      'Combine the radicands to expose a perfect square.',
      'Use nonnegative radicands.',
      square,
      [8, 18],
      12,
      (a, b) => Math.sqrt(a * b),
      (a, b) => a >= 0 && b >= 0,
    ),
  ],
  Approximation: [
    f(
      'Square root estimate',
      t`\sqrt{@x}\approx@a+\frac{@x-@a^2}{2@a}`,
      'Start at a nearby perfect square and add a first-order correction.',
      'Use a positive a with x within 10% of its square.',
      'x Radicand|a Nearby root',
      [102, 10],
      10.1,
      (x, a) => a + (x - a * a) / (2 * a),
      (x, a) => a > 0 && Math.abs(x - a * a) <= (a * a) / 10,
    ),
    f(
      'Reciprocal near one',
      t`\frac1{1+@x}\approx1-@x`,
      'Discard terms of second order and higher.',
      'For small signed offsets of magnitude at most 0.05.',
      'x Offset',
      [0.02],
      0.98,
      (x) => 1 - x,
      (x) => Math.abs(x) <= 0.05,
    ),
    f(
      'Small repeated growth',
      t`(1+@x)^{@n}\approx1+@n@x`,
      'Estimate the growth factor by ignoring cross terms.',
      'Use a decimal rate and a positive whole period count with combined magnitude at most 0.05.',
      'x Rate per period|n Periods',
      [0.01, 3],
      1.03,
      (x, n) => 1 + n * x,
      (x, n) => natural(n) && Math.abs(n * x) <= 0.05,
    ),
    f(
      'Product near round values',
      t`(@a+@x)(@b+@y)\approx@a@b+@a@y+@b@x`,
      'Drop only the product of the two small offsets.',
      'Use positive bases and offsets no larger than 5% of the matching base.',
      'a First base|x First offset|b Second base|y Second offset',
      [100, 1, 200, -2],
      20000,
      (a, x, b, y) => a * b + a * y + b * x,
      (a, x, b, y) => positive(a, b) && Math.abs(x) <= a / 20 && Math.abs(y) <= b / 20,
    ),
  ],
};

// Additional exam methods from Banking-Exam-Quant-Formulas, pp. 2–15.
// Questions and calculations use the same editable inputs as the formula cards.
const fmt = (n: number) => String(+n.toPrecision(8));
function addRule(
  group: string,
  label: string,
  source: string,
  keys: string,
  example: number[],
  expected: Answer,
  question: string,
  explanation: string,
  condition: string,
  solve: Solver,
  expand: (...v: number[]) => string[],
  valid = positive,
) {
  topics[group].push({
    ...f(label, source, explanation, condition, keys, example, expected, solve, valid),
    question,
    expand,
  });
}
const rateCheck = (x: number, y: number) => x > 0 && y > -100;
addRule(
  'Percentages',
  'Original before a change',
  t`\frac{100@A}{100+@r}`,
  'A Final amount|r Signed change (%)',
  [27000, 12.5],
  24000,
  'A deposit is now ₹{0} after a change of {1}%. What was the initial deposit?',
  'The new sum represents 100 plus the signed change, in parts of the original.',
  'Enter a fall as a negative rate above −100%.',
  (a, r) => (100 * a) / (100 + r),
  (a, r) => [
    'The new sum represents ' + fmt(100 + r) + '% of the original.',
    'One percent is ₹' + fmt(a / (100 + r)) + '.',
    'Multiply by 100 to recover ₹' + fmt((a * 100) / (100 + r)) + '.',
  ],
  rateCheck,
);
addRule(
  'Percentages',
  'Fixed expenditure',
  t`\frac{-100@p}{100+@p}\%`,
  'p Price change (%)',
  [25],
  -20,
  'The price of rice changes by {0}%. How should the quantity change to keep spending fixed?',
  'Price × quantity is constant. The quantity multiplier is the reciprocal of the price multiplier.',
  'Price changes must exceed −100%. A negative answer means buy less.',
  (p) => (-100 * p) / (100 + p),
  (p) => [
    'Start with a budget of 100 and an initial price of 1.',
    'The new price is ' + fmt(1 + p / 100) + '. Buy ' + fmt(10000 / (100 + p)) + ' units.',
    'Compare with 100 units to get ' + fmt((-100 * p) / (100 + p)) + '%.',
  ],
  (p) => p > -100,
);
addRule(
  'Percentages',
  'Percentage of a percentage',
  t`@N\times\frac{@a}{100}\times\frac{@b}{100}`,
  'N Candidates|a Prelims pass (%)|b Mains pass (%)',
  [960, 37.5, 40],
  144,
  'Of {0} candidates, {1}% clear prelims. Of those, {2}% clear mains. How many pass both?',
  'The second rate applies only to those who pass the first stage.',
  'Use rates from 0 to 100. A non-integer result is an estimate.',
  (n, a, b) => (n * a * b) / 10000,
  (n, a, b) => [
    'Prelims qualifiers = ' + n + ' × ' + a + ' ÷ 100 = ' + fmt((n * a) / 100) + '.',
    'Use that count as the new base.',
    'Mains qualifiers = ' + fmt((n * a) / 100) + ' × ' + b + ' ÷ 100 = ' + fmt((n * a * b) / 10000) + '.',
  ],
  (n, a, b) => natural(n) && pct(a, b),
);
addRule(
  'Ratio and proportion',
  'Join two ratios',
  t`@a@c:@b@c:@b@d`,
  'a A parts|b B in first ratio|c B in second ratio|d C parts',
  [2, 3, 4, 5],
  [8, 12, 15],
  'If A to B is {0} to {1} and B to C is {2} to {3}, find A to B to C.',
  'Match the two B terms by cross multiplication.',
  'Use positive whole parts. Divide by any common factor to simplify.',
  (a, b, c, d) => [a * c, b * c, b * d],
  (a, b, c, d) => [
    'Multiply both terms of A to B by ' + c + ' to get ' + a * c + ' ∶ ' + b * c + '.',
    'Multiply B to C by ' + b + ' to get ' + b * c + ' ∶ ' + b * d + '.',
    'Read across the shared B term. The ratio is ' + a * c + ' ∶ ' + b * c + ' ∶ ' + b * d + '.',
  ],
  natural,
);
addRule(
  'Average',
  'Replace one observation',
  t`@M+\frac{@b-@a}{@n}`,
  'M Old mean|a Old entry|b New entry|n Count',
  [60, 48, 78, 10],
  63,
  'The mean of {3} scores is {0}. Replace {1} with {2}. What is the new mean?',
  'Only the difference between entries changes the total.',
  'The count is a positive integer.',
  (m, a, b, n) => m + (b - a) / n,
  (m, a, b, n) => [
    'Total change = ' + b + ' − ' + a + ' = ' + fmt(b - a) + '.',
    'Spread this across ' + n + ' entries for a mean change of ' + fmt((b - a) / n) + '.',
    'Add to ' + m + ' to obtain ' + fmt(m + (b - a) / n) + '.',
  ],
  (_m, _a, _b, n) => natural(n),
);
addRule(
  'Average',
  'Missing observation',
  t`@n@M-@S`,
  'n Total count|M Mean|S Sum of known entries',
  [8, 45, 295],
  65,
  'The mean of {0} entries is {1}. All but one total {2}. Find the missing value.',
  'Subtract the known sum from the required sum.',
  'Use a positive whole count.',
  (n, m, s) => n * m - s,
  (n, m, s) => [
    'Required sum = ' + n + ' × ' + m + ' = ' + fmt(n * m) + '.',
    'Subtract ' + s + ' to get ' + fmt(n * m - s) + '.',
  ],
  (n) => natural(n),
);
addRule(
  'Profit and loss',
  'Markup followed by discount',
  t`@C(1+\tfrac{@m}{100})(1-\tfrac{@d}{100})`,
  'C Cost price|m Markup (%)|d Discount (%)',
  [1200, 25, 12],
  1320,
  'A ₹{0} item is marked up by {1}% and discounted by {2}%. What is the selling price?',
  'Apply markup to cost and discount to the new marked price.',
  'Cost must be positive, markup nonnegative and discount between 0 and 100.',
  (c, m, d) => c * (1 + m / 100) * (1 - d / 100),
  (c, m, d) => {
    const mp = c * (1 + m / 100),
      sp = mp * (1 - d / 100);
    return [
      'Marked price = ₹' + fmt(mp) + '.',
      'Discount on marked price = ₹' + fmt((mp * d) / 100) + '.',
      'Selling price = ₹' +
        fmt(mp) +
        ' − ₹' +
        fmt((mp * d) / 100) +
        ' = ₹' +
        fmt(sp) +
        '. Net change on cost = ' +
        fmt((100 * (sp - c)) / c) +
        '%.',
    ];
  },
  (c, m, d) => c > 0 && m >= 0 && pct(d),
);
addRule(
  'Simple interest',
  'Time from interest',
  t`\frac{100@I}{@P@R}`,
  'I Interest earned|P Principal|R Annual rate (%)',
  [1200, 10000, 8],
  1.5,
  '₹{1} earns ₹{0} at {2}% simple interest a year. How long did it take?',
  'Divide total interest by one year of interest.',
  'Enter positive figures. Time is in years.',
  (i, p, r) => (100 * i) / (p * r),
  (i, p, r) => [
    'Yearly interest is ₹' + fmt((p * r) / 100) + '.',
    'Years = ' + i + ' ÷ ' + fmt((p * r) / 100) + ' = ' + fmt((100 * i) / (p * r)) + '.',
  ],
);
addRule(
  'Compound interest',
  'Compounding several times a year',
  t`@P\left(1+\frac{@R}{100@m}\right)^{@m@T}`,
  'P Principal|R Annual rate (%)|m Periods per year|T Years',
  [10000, 8, 2, 1.5],
  11248.64,
  'Invest ₹{0} at {1}% per year for {3} years, compounded {2} times a year. Find the maturity amount.',
  'Divide the annual rate by the frequency and count completed periods.',
  'Use positive figures and an integer number of periods.',
  (p, r, m, t) => p * (1 + r / (100 * m)) ** (m * t),
  (p, r, m, t) => [
    'Number of periods = ' + m + ' × ' + t + ' = ' + m * t + '.',
    'Each period earns ' + fmt(r / m) + '%.',
    'Multiply ₹' +
      p +
      ' by ' +
      fmt(1 + r / (100 * m)) +
      ' raised to ' +
      m * t +
      ' to obtain ₹' +
      fmt(p * (1 + r / (100 * m)) ** (m * t)) +
      '.',
  ],
  (p, r, m, t) => positive(p, r) && natural(m, m * t),
);
addRule(
  'Time and work',
  'One worker leaves early',
  t`@a\left(1-@t\left(\frac1{@a}+\frac1{@b}\right)\right)`,
  'a Days for A|b Days for B|t Days together',
  [12, 18, 3],
  7,
  'A and B can finish alone in {0} and {1} days. After {2} days together B leaves. How many more days does A need?',
  'Subtract the fraction completed together before applying A’s solo rate.',
  'Combined time cannot exceed the time for the whole job.',
  (a, b, t) => a * (1 - t * (1 / a + 1 / b)),
  (a, b, t) => {
    const left = 1 - t * (1 / a + 1 / b);
    return [
      'Daily rate together = 1/' + a + ' + 1/' + b + ' ≈ ' + fmt(1 / a + 1 / b) + '.',
      'After ' + t + ' days the fraction left is about ' + fmt(left) + '.',
      'A needs ' + fmt(left) + ' × ' + a + ' = ' + fmt(a * left) + ' more days.',
    ];
  },
  (a, b, t) => positive(a, b) && t >= 0 && t <= (a * b) / (a + b),
);
addRule(
  'Time and work',
  'Performance wages',
  t`\frac{@W@a@t}{@a@t+@b@u}`,
  'W Total wages|a A daily output|t Days for A|b B daily output|u Days for B',
  [3500, 3, 4, 2, 8],
  1500,
  'Split ₹{0} by output. A makes {1} units/day for {2} days, B makes {3} for {4}. Find A’s pay.',
  'Divide by total output, then pay A for the units made.',
  'Use positive wages, rates and durations.',
  (w, a, t, b, u) => (w * a * t) / (a * t + b * u),
  (w, a, t, b, u) => [
    'Outputs are ' + a * t + ' and ' + b * u + ' units.',
    'Each unit earns ₹' + fmt(w / (a * t + b * u)) + '.',
    'A receives ₹' + fmt((w * a * t) / (a * t + b * u)) + '.',
  ],
);
addRule(
  'Data interpretation',
  'Pooled approval rate',
  t`\frac{@a+@b}{@n+@m}\times100\%`,
  'a A approvals|b B approvals|n A applications|m B applications',
  [300, 360, 400, 600],
  66,
  'Branch A approves {0} of {2} files and B approves {1} of {3}. What is the combined approval rate?',
  'Add counts first. A simple average of the rates gives each branch equal weight.',
  'Approval counts cannot exceed applications.',
  (a, b, n, m) => (100 * (a + b)) / (n + m),
  (a, b, n, m) => [
    'Total approvals = ' + (a + b) + '.',
    'Applications = ' + (n + m) + '.',
    'Combined rate = ' + (a + b) + ' ÷ ' + (n + m) + ' × 100 = ' + fmt((100 * (a + b)) / (n + m)) + '%.',
  ],
  (a, b, n, m) => natural(n, m) && [a, b].every(Number.isSafeInteger) && a >= 0 && b >= 0 && a <= n && b <= m,
);
addRule(
  'Data interpretation',
  'Find a missing total',
  t`\frac{100@a}{@p}`,
  'a Approved|p Approval rate (%)',
  [660, 66],
  1000,
  'If {0} approved applications represent {1}% of all applications, how many were received?',
  'Recover the whole by dividing by the fraction represented.',
  'The rate must be above zero and at most 100.',
  (a, p) => (100 * a) / p,
  (a, p) => [
    'One percent represents ' + fmt(a / p) + ' applications.',
    'Multiply by 100 for ' + fmt((100 * a) / p) + ' applications.',
  ],
  (a, p) => positive(a, p) && pct(p),
);
addRule(
  'Probability',
  'At least one independent success',
  t`1-(1-@p)^{@n}`,
  'p Success probability|n Independent trials',
  [0.4, 3],
  0.784,
  'The probability of success per trial is {0}. What is the chance of at least one success over {1} independent trials?',
  'Use the complement of zero successes.',
  'Use a probability between 0 and 1 and a positive whole trial count.',
  (p, n) => 1 - (1 - p) ** n,
  (p, n) => [
    'Failure on one trial = ' + fmt(1 - p) + '.',
    'All fail with probability ' + fmt((1 - p) ** n) + '.',
    'Subtract from 1 to get ' + fmt(1 - (1 - p) ** n) + '.',
  ],
  (p, n) => probability(p) && natural(n),
);
addRule(
  'Probability',
  'Two groups · exactly one and neither',
  t`@a+@b-2@c,\quad @N-(@a+@b-@c)`,
  'a Quant count|b English count|c Both count|N Total candidates',
  [62, 55, 30, 100],
  [57, 13],
  'Of {3} students, {0} try Quant and {1} try English. If {2} try both, how many try exactly one, and how many neither?',
  'The overlap contributes twice to the sum. Remove it twice for exactly one and once for the union.',
  'Use consistent whole counts.',
  (a, b, c, n) => [a + b - 2 * c, n - a - b + c],
  (a, b, c, n) => [
    'Exactly one = ' + a + ' + ' + b + ' − 2 × ' + c + ' = ' + (a + b - 2 * c) + '.',
    'At least one = ' + (a + b - c) + '.',
    'Neither = ' + n + ' − ' + (a + b - c) + ' = ' + (n - a - b + c) + '.',
  ],
  (a, b, c, n) => [a, b, c, n].every(Number.isSafeInteger) && c >= 0 && Math.min(a, b) >= c && a + b - c <= n,
);
addRule(
  'Simplification',
  'Multiply near 100',
  t`100(100-@a-@b)+@a@b`,
  'a First shortfall|b Second shortfall',
  [2, 3],
  9506,
  'Multiply (100 − {0}) by (100 − {1}) mentally.',
  'Cross-subtract the deficits and restore their product.',
  'Numbers must have whole shortfalls between 0 and 99.',
  (a, b) => 100 * (100 - a - b) + a * b,
  (a, b) => [
    'Numbers are ' + (100 - a) + ' and ' + (100 - b) + '.',
    'Cross-subtract to get ' + (100 - a - b) + ' hundreds.',
    'Add the shortfall product ' + a * b + ' for ' + (100 * (100 - a - b) + a * b) + '.',
  ],
  (a, b) => [a, b].every(Number.isInteger) && pct(a, b) && a < 100 && b < 100,
);

// Compatibility with the existing calculation sheet and bookmark labels.
export const formulas: Record<string, [string, string, string][]> = Object.fromEntries(
  Object.entries(topics).map(([name, entries]) => [
    name,
    entries.map(({ label, tex, explanation }) => [label, tex, explanation]),
  ]),
);
