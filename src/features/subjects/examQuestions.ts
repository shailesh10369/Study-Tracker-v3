import type { Formula } from './formulas';

const problems: Record<string, string> = {
  'Percentage change': 'Monthly deposits change from ₹{1} lakh to ₹{0} lakh. What is the percentage change?',
  'Part of a number': 'Of {1} applications, {0}% need review. How many applications need review?',
  'Fraction to percentage': 'An officer approved {0} out of {1} requests. What percentage did they approve?',
  'Successive changes': 'Sales change by {0}% and then by {1}%. What is the overall percentage change?',
  'A is x% more than B • B is below A by':
    'Branch A handles {0}% more files than B. What percentage fewer files does B handle than A?',
  'A is x% less than B • B exceeds A by':
    'A earns {0}% less than B. By what percentage does B earn more than A?',
  'First share in a ratio': 'Split ₹{2} between A and B in the ratio {0} ∶ {1}. What does A receive?',
  Proportion: 'If {0} ∶ {1} equals {2} ∶ x, what is x?',
  'Inverse proportion':
    '{0} clerks can finish a backlog in {1} days. How long will {2} equally efficient clerks take?',
  'Arithmetic mean': 'A student scores {0} marks across {1} tests. Find the average score.',
  'Weighted mean':
    '{0} candidates average {1} marks and another {2} average {3}. What is the combined average?',
  'New mean after adding x':
    'After {0} mocks the average is {1}. The next score is {2}. What is the new average?',
  'Profit percentage':
    'A shop buys a calculator for ₹{0} and sells it for ₹{1}. What is the profit percentage on cost?',
  'Loss percentage': 'A shop buys a bag for ₹{0} and sells it for ₹{1}. What percentage of the cost is lost?',
  'Equal selling prices':
    'Two items sell at the same price. One gains {0}%, the other loses {0}%. Find the overall loss percentage.',
  'Selling price at p% profit': 'An item costs ₹{0}. What selling price gives a {1}% profit?',
  'Cost price at p% profit': 'An item sold for ₹{0} at a {1}% profit. What was its cost?',
  'Discount percentage': 'A product marked ₹{0} sells for ₹{1}. What discount percentage was offered?',
  'Selling price after d% discount': 'A bag marked ₹{0} has a {1}% discount. What does the buyer pay?',
  'Successive discounts': 'Which single discount is equivalent to discounts of {0}% and then {1}%?',
  'Original marked price': 'An item costs ₹{0} after a {1}% discount. What was the marked price?',
  'Simple interest': 'What interest does ₹{0} earn at {1}% per year for {2} years under simple interest?',
  'Simple amount': 'What is the maturity value of ₹{0} at {1}% simple interest for {2} years?',
  'Annual simple rate': '₹{1} earns ₹{0} over {2} years. What is the simple annual rate?',
  'Simple doubling time': 'How many years will it take to double a deposit at {0}% simple interest?',
  'Compound amount': 'What will ₹{0} become after {2} years at {1}% compounded annually?',
  'Compound interest': 'What interest does ₹{0} earn in {2} years at {1}% compounded annually?',
  'Half-yearly amount':
    'Find the maturity value of ₹{0} at {1}% per annum for {2} years compounded half-yearly.',
  'Annual depreciation': 'A machine worth ₹{0} loses {1}% per year. What is its value after {2} years?',
  'Difference after two years':
    'On ₹{0} at {1}% a year, how much more does annual compounding earn than simple interest in two years?',
  'Work completed': 'A clerk processes {0} applications an hour. How many in {1} hours?',
  'Combined daily rate':
    'A and B need {0} and {1} days alone. What fraction of the job do they finish together each day?',
  'Time together': 'A can finish a job in {0} days and B in {1} days. How long if they work together?',
  'Second worker alone': 'A takes {0} days alone. Together A and B take {1}. How long does B take alone?',
  'Fill with an open drain':
    'A pipe fills a tank in {0} hours. A drain empties it in {1} hours. When will it fill with both open?',
  'Leak time alone':
    'A tank fills in {0} hours normally but takes {1} hours with a leak. How long would the leak take to empty it?',
  Speed: 'A train covers {0} km in {1} hours. What is its average speed in km/h?',
  Distance: 'A bus travels at {0} km/h for {1} hours. How many kilometres does it cover?',
  'Travel time': 'How many hours does it take to travel {0} km at {1} km/h?',
  'Unit conversion': 'Convert {0} km/h to metres per second.',
  'Equal distance average speed':
    'A car goes out at {0} km/h and returns along the same route at {1} km/h. What is the average speed?',
  'Train crossing a pole': 'How many seconds does a {0} m train at {1} m/s take to pass a pole?',
  'Train crossing a platform':
    'A {0} m train runs at {2} m/s. How many seconds until it clears a {1} m platform?',
  'Trains passing head-on':
    'Trains {0} m and {1} m long approach at {2} and {3} m/s. How many seconds to pass each other?',
  'Overtaking another train':
    'Trains of {0} m and {1} m travel in the same direction at {2} and {3} m/s. Find the overtaking time in seconds.',
  'Downstream and upstream':
    'A boat does {0} km/h in still water. The current is {1} km/h. Find the speeds with and against the current.',
  'Stream speed': 'Downstream speed is {0} km/h and upstream is {1} km/h. How fast is the current?',
  'Still-water speed':
    'A boat travels at {0} km/h downstream and {1} km/h upstream. Find its speed in still water.',
  'Unequal-term profit share':
    'A invests ₹{0} for {1} months and B invests ₹{2} for {3} months. Find A’s share of ₹{4} profit.',
  'Repeated replacement':
    'A vessel contains {0} L of milk. Replace {1} L with water and mix, repeating for {2} rounds. How many litres of original milk remain?',
  'Older age from sum': 'Two ages total {0} years and differ by {1}. How old is the older person?',
  'Age ratio in future':
    'Two people are {0} and {1} years old. What is the ratio of their ages in {2} years?',
  'Age ratio in the past':
    'Two people are {0} and {1} years old. What was the ratio of their ages {2} years ago?',
  Complement: 'An application has probability {0} of approval. What is the probability it is not approved?',
  'Equally likely outcomes':
    'Of {1} equally likely outcomes, {0} are favourable. What is the probability of success?',
};
export function question(item: Formula, values: string[]) {
  const template = item.question ?? problems[item.label];
  if (template) return template.replace(/\{(\d+)\}/g, (_, i) => values[Number(i)] || '…');
  if (item.label.startsWith('Divisible by '))
    return (
      'Is ' + (values[0] || '…') + ' divisible by ' + item.label.split(' ').at(-1) + '? Check the remainder.'
    );
  return (
    'Given ' +
    item.inputs.map((field, i) => field.meaning.toLowerCase() + ' = ' + (values[i] || '…')).join(', ') +
    ', how do you calculate ' +
    item.label.toLowerCase() +
    '?'
  );
}

// Practice examples from the banking revision notes. Keep the answer hidden until requested.
export const revision = [
  [
    'Two changes',
    'A price falls 10% and rises 20%. Find the net change.',
    'Start with ₹100. A 10% drop gives ₹90. A 20% rise on ₹90 adds ₹18.',
    '₹108, an 8% rise',
  ],
  [
    'Reverse pricing',
    'After a 20% discount a bag sells for ₹960 at a 20% gain. Find its marked and cost prices.',
    'The selling price is 80% of the marked price and 120% of cost. Divide ₹960 by 0.8 and 1.2 respectively.',
    'Marked price ₹1,200 and cost price ₹800',
  ],
  [
    'Combined mean',
    '20 students average 45 and 30 students average 55. Find the combined mean.',
    'The groups score 20 × 45 = 900 and 30 × 55 = 1,650. Add the totals before dividing by 50 students.',
    '2,550 ÷ 50 = 51',
  ],
  [
    'Pipes and leaks',
    'An inlet fills a tank in 6 hours. A leak drains it in 15. How long to fill with both open?',
    'Subtract the leak rate from the inlet rate. In 30 hours they add 5 tanks and drain 2, a net gain of 3 tanks.',
    '30 ÷ 3 = 10 hours',
  ],
  [
    'Approval rates',
    'Approvals change from 180 out of 300 to 280 out of 400. How much did the rate change?',
    'The old rate is 60% and the new one is 70%. Subtract the two to get the percentage-point change. Divide the difference by 60% for relative growth.',
    '+10 pp, about 16.67% relative growth',
  ],
  [
    'Independent trials',
    'Roll a fair die twice. What is the chance of at least one six?',
    'A single roll misses six with probability 5/6. Both rolls miss with probability 25/36. Subtract from 1.',
    '11/36',
  ],

  [
    'Fixed budget',
    'Rice costs 25% more. What reduction keeps spending unchanged?',
    'Take 100 units at ₹1 each. The same ₹100 now buys 100 ÷ 1.25 = 80 units.',
    '20% less',
  ],
  [
    'Fraction shortcut',
    'After a 16⅔% rise the salary is ₹35,000. What was it before?',
    '16⅔% is exactly 1/6. Old and new salaries are 6 ∶ 7. One part is ₹5,000.',
    '6 × ₹5,000 = ₹30,000',
  ],
  [
    'Ratios and ages',
    'A and B are now in the ratio 3 ∶ 5. Six years ago it was 1 ∶ 2. Find their ages.',
    'Write the ages as 3x and 5x. Six years ago 2(3x − 6) = 5x − 6. This gives x = 6.',
    '18 and 30 years',
  ],
  [
    'Mixed tea',
    'Mix ₹200/kg and ₹300/kg tea for a mean price of ₹260/kg. What is the ratio?',
    'Take opposite differences. Cheaper to dearer = (300 − 260) ∶ (260 − 200) = 40 ∶ 60.',
    '2 ∶ 3',
  ],
  [
    'Divisibility',
    'Which digit makes 52□8 divisible by 9?',
    'The known digits sum to 15. The only multiple of 9 between 15 and 24 is 18.',
    '18 − 15 = 3',
  ],
  [
    'Without replacement',
    'Draw twice from three red and two blue balls. Chance of at least one red?',
    'Both blue has probability (2/5)(1/4) = 1/10. Subtract this from one.',
    '9/10 or 90%',
  ],
  [
    'Reverse comparison',
    'A is 20% less than B. By what percentage does B exceed A?',
    'Take B = 100, so A = 80. The gap is 20. Use 80 as the denominator.',
    '20 ÷ 80 × 100 = 25%',
  ],
  [
    'Successive changes',
    'Sales rise 15%, then fall 10%. What is the net change?',
    'Start with 100. The first change gives 115. The second removes 11.5, leaving 103.5.',
    '3.5% rise',
  ],
  [
    'Near a base',
    'Find 96 × 94 mentally.',
    'The shortfalls from 100 are 4 and 6. Cross-subtract 96 − 6 = 90. The correction is 4 × 6 = 24.',
    '9,000 + 24 = 9,024',
  ],
  [
    'Swap the base',
    'What is 72% of 75?',
    'Swap the numbers to take 75% of 72. One quarter of 72 is 18.',
    '3 × 18 = 54',
  ],
  [
    'Cancel first',
    'What is 28% of 325?',
    'Reduce 28/100 to 7/25. Divide first to get 325 ÷ 25 = 13.',
    '13 × 7 = 91',
  ],
  [
    'Estimate a rate',
    '398 of 802 applications pass. Is 49.5%, 49.6% or 49.7% closest?',
    'Half of 802 is 401. The shortfall is 3 ÷ 802 × 100 ≈ 0.374 percentage points.',
    '50 − 0.374 ≈ 49.626%, closest to 49.6%',
  ],
  [
    'Work in units',
    'A and B need 8 and 12 days alone. How long together?',
    'Use 24 units, the LCM of 8 and 12. Their daily output is 3 + 2 = 5 units.',
    '24 ÷ 5 = 4.8 days',
  ],
  [
    'Train speed',
    'A 180 m train crosses a 120 m platform at 54 km/h. Find the time.',
    'Convert first. 54 × 5/18 = 15 m/s. The rear clears after 180 + 120 = 300 m.',
    '300 ÷ 15 = 20 seconds',
  ],
  [
    'Percentage points',
    'Branches A and B approve 75% and 60% of applications. Compare their rates.',
    'The difference is 75 − 60 = 15 percentage points. For relative change divide the gap by the 60% base.',
    'A is 25% higher relative to B',
  ],
];
