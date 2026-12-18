/** Decimal tools use base-10 integers, so terminating ratios stay exact. */
type Ratio = { numerator: bigint; denominator: bigint };
function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b);
}
export function rational(n: bigint, d: bigint): Ratio {
  if (d === 0n) throw new RangeError('Division by zero');
  const factor = gcd(n, d) * (d < 0n ? -1n : 1n);
  return { numerator: n / factor, denominator: d / factor };
}
export function decimalRatio(raw: string): Ratio | null {
  const clean = raw.trim().replace(',', '.');
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(clean) || clean.length > 18) return null;
  return rational(BigInt(clean.replace('.', '')), 10n ** BigInt(clean.split('.')[1]?.length ?? 0));
}
export function asFraction({ numerator: n, denominator: d }: Ratio) {
  return d === 1n ? String(n) : String(n) + '/' + String(d);
}
export function asDecimal({ numerator: n, denominator: d }: Ratio, digits = 6) {
  const scale = 10n ** BigInt(digits);
  const num = (n < 0n ? -n : n) * scale;
  const rounded = (num + d / 2n) / d;
  const decimal = String(rounded % scale)
    .padStart(digits, '0')
    .replace(/0+$/, '');
  return (
    (num % d === 0n ? '' : '≈ ') +
    (n < 0n && rounded > 0n ? '−' : '') +
    String(rounded / scale) +
    (decimal ? '.' + decimal : '')
  );
}
const common = [
  [2, 3],
  [3, 4],
  [2, 5],
  [3, 5],
  [4, 5],
  [5, 6],
  [2, 7],
  [3, 7],
  [4, 7],
  [5, 7],
  [6, 7],
  [3, 8],
  [5, 8],
  [7, 8],
  [2, 9],
  [4, 9],
  [5, 9],
  [7, 9],
  [8, 9],
  [3, 10],
  [7, 10],
  [9, 10],
  [5, 12],
  [7, 12],
  [11, 12],
  [3, 16],
  [5, 16],
  [7, 16],
  [3, 20],
  [7, 20],
  [9, 20],
];
function fractionFact([part, whole]: number[]) {
  const a = BigInt(part),
    b = BigInt(whole);
  return {
    fraction: part + '/' + whole,
    decimal: asDecimal(rational(a, b)),
    percent: asDecimal(rational(100n * a, b)) + '%',
    reciprocal: asFraction(rational(b, a)),
  };
}
export const FRACTIONS = [...Array.from({ length: 29 }, (_, i) => [1, i + 2]), ...common].map(fractionFact);
export function denominatorFamily(whole: number) {
  return Array.from({ length: whole - 1 }, (_, i) => fractionFact([i + 1, whole]));
}
export function explainRatio(left: string, right: string) {
  const a = decimalRatio(left),
    b = decimalRatio(right);
  if (!a || !b || !b.numerator) return null;
  const ratio = rational(a.numerator * b.denominator, a.denominator * b.numerator);
  return { simple: asFraction(ratio), decimal: asDecimal(ratio) };
}
export const conversions = [
  ['Fraction to percentage', 'Numerator', 'Denominator', '3', '8'],
  ['Percentage to fraction', 'Percent', '', '37.5', ''],
  ['Decimal to percentage', 'Decimal', '', '0.375', ''],
  ['Percentage of a number', 'Number', 'Percent', '240', '15'],
  ['Percentage increase', 'Starting value', 'Increase by (%)', '240', '15'],
  ['Percentage decrease', 'Starting value', 'Decrease by (%)', '240', '15'],
  ['Percentage change', 'From', 'To', '120', '150'],
] as const;
export function convert(index: number, left: string, right: string) {
  const a = decimalRatio(left);
  const b = decimalRatio(right || (!conversions[index][2] ? '1' : ''));
  if (!a || !b) return null;
  const { numerator: n, denominator: d } = a;
  const { numerator: m, denominator: q } = b;
  switch (index) {
    case 0:
      return m === 0n ? null : asDecimal(rational(100n * n * q, d * m)) + '%';
    case 1:
      return asFraction(rational(n, 100n * d));
    case 2:
      return asDecimal(rational(100n * n, d)) + '%';
    case 3:
      return asDecimal(rational(n * m, d * 100n * q));
    case 4:
      return asDecimal(rational(n * (100n * q + m), d * 100n * q));
    case 5:
      return asDecimal(rational(n * (100n * q - m), d * 100n * q));
    case 6:
      return n <= 0n ? null : asDecimal(rational(100n * (d * m - n * q), n * q)) + '%';
    default:
      return null;
  }
}
