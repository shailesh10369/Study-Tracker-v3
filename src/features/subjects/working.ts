import type { Formula } from './formulas';
const methods: Record<string, string[]> = {
  'Percentage change': [
    'Subtract the original value from the new value.',
    'Divide the difference by the original, then multiply by 100.',
  ],
  'Part of a number': ['Convert the percentage to a fraction of 100.', 'Multiply this fraction by the base.'],
  'Fraction to percentage': [
    'Divide the numerator by the denominator.',
    'Multiply by 100 for the percentage.',
  ],
  'Successive changes': [
    'Add the two signed changes.',
    'Add their product divided by 100 to include the effect on the new base.',
  ],
  'A is x% more than B • B is below A by': [
    'Start B at 100 and add the increase to find A.',
    'Divide the gap by A, then multiply by 100.',
  ],
  'A is x% less than B • B exceeds A by': [
    'Start B at 100 and subtract the decrease to find A.',
    'Divide the gap by A, then multiply by 100.',
  ],
  Proportion: ['Multiply the second and third terms.', 'Divide by the first term to isolate d.'],
  'Mean proportional': ['Multiply the two values.', 'Take the positive square root.'],
  'First share in a ratio': [
    'Add the weights and divide the total by that sum.',
    'Multiply by the first weight.',
  ],
  'Inverse proportion': [
    'Multiply the original number of workers by the original time.',
    'Divide the work by the new number of workers.',
  ],
  'Arithmetic mean': ['Add all observations once.', 'Divide their sum by the number of observations.'],
  'First n natural numbers': [
    'Add the first number (1) to the last number.',
    'Divide by two for the midpoint.',
  ],
  'New mean after adding x': [
    'Multiply the old mean by the old count and add the new observation.',
    'Divide by the old count plus one.',
  ],
  'Weighted mean': [
    'Multiply each value by its weight and add the products.',
    'Divide by the sum of the weights.',
  ],
  'Profit percentage': ['Calculate the profit as SP minus CP.', 'Express it as a percentage of CP.'],
  'Loss percentage': ['Calculate the loss as CP minus SP.', 'Express it as a percentage of CP.'],
  'Selling price at p% profit': [
    'Calculate profit by multiplying CP by the profit rate divided by 100.',
    'Add the profit to CP to find SP.',
  ],
  'Cost price at p% profit': [
    'Add the profit rate to 100 to find the percentage paid by the buyer.',
    'Multiply SP by 100 and divide by this percentage.',
  ],
  'Equal selling prices': ['Square the common rate.', 'Divide by 100 to obtain the overall loss percentage.'],
  'Discount percentage': [
    'Subtract SP from MP to find the amount saved.',
    'Divide by MP and multiply by 100.',
  ],
  'Selling price after d% discount': [
    'Subtract the discount percentage from 100.',
    'Multiply MP by this remaining percentage divided by 100.',
  ],
  'Successive discounts': [
    'Add the two rates.',
    'Subtract their product divided by 100 to remove the overlap.',
  ],
  'Original marked price': [
    'Subtract the discount from 100.',
    'Multiply SP by 100 and divide by the remaining percentage.',
  ],
  'Simple interest': [
    'Multiply principal by annual rate and divide by 100.',
    'Multiply this yearly interest by the number of years.',
  ],
  'Simple amount': ['Calculate simple interest on the original principal.', 'Add principal and interest.'],
  'Annual simple rate': [
    'Divide the total interest by the number of years.',
    'Divide by principal and multiply by 100.',
  ],
  'Simple doubling time': [
    'Doubling requires an extra 100 percent of the principal.',
    'Divide 100 by the annual percentage rate.',
  ],
  'Compound amount': [
    'Add one to the annual rate divided by 100.',
    'Raise this multiplier to the number of years and multiply by principal.',
  ],
  'Compound interest': [
    'Find the compound amount with the annual multiplier.',
    'Subtract the initial principal.',
  ],
  'Half-yearly amount': [
    'Halve the annual rate and double the number of periods.',
    'Compound the original amount for that many half-years.',
  ],
  'Difference after two years': [
    'Divide the annual rate by 100 and square it.',
    'Multiply by principal to get interest on the first year’s interest.',
  ],
  'Annual depreciation': [
    'Subtract the rate divided by 100 from one.',
    'Raise the remainder to the number of years and multiply by the original value.',
  ],
  'Work completed': ['Convert time to the units of the work rate.', 'Multiply the rate by elapsed time.'],
  'Combined daily rate': ['Divide one job by each worker’s completion time.', 'Add these daily fractions.'],
  'Time together': ['Multiply the two individual times.', 'Divide by their sum to find the joint time.'],
  'Second worker alone': [
    'Subtract the first worker’s daily rate from the joint daily rate.',
    'Take the reciprocal for the second worker’s time.',
  ],
  'Fill in a hours, drain in b hours': [
    'Find each pipe’s hourly fraction by taking its reciprocal.',
    'Subtract the drain rate from the fill rate.',
  ],
  'Fill with an open drain': [
    'Subtract the drain rate from the fill rate.',
    'Divide one tank by that net hourly rate.',
  ],
  'Leak time alone': [
    'Find the difference between the normal rate and the rate with leakage.',
    'Take the reciprocal to find the emptying time.',
  ],
  Speed: ['Express distance and time in compatible units.', 'Divide distance by time.'],
  Distance: ['Match the time unit to the speed unit.', 'Multiply speed by time.'],
  'Travel time': ['Match the distance unit to the speed unit.', 'Divide distance by speed.'],
  'Unit conversion': ['Multiply the speed in km/h by 5.', 'Divide by 18 to get metres per second.'],
  'Relative speed • same direction': [
    'Identify the faster and slower objects.',
    'Subtract the lower speed from the higher speed.',
  ],
  'Relative speed • opposite directions': [
    'Match the speed units.',
    'Add both speeds since each closes the gap.',
  ],
  'Equal distance average speed': [
    'Multiply both speeds and double the product.',
    'Divide by the sum of the speeds.',
  ],
  'Train crossing a pole': [
    'Use the train length as the required distance.',
    'Divide length by speed in matching units.',
  ],
  'Train crossing a platform': ['Add train length and platform length.', 'Divide by the train speed.'],
  'Trains passing head-on': ['Add train lengths to find the total distance.', 'Divide by the sum of speeds.'],
  'Overtaking another train': [
    'Add the lengths of both trains.',
    'Divide by the difference in their speeds.',
  ],
  'Downstream and upstream': [
    'Add the current to boat speed for the downstream result.',
    'Subtract it for the upstream result.',
  ],
  'Still-water speed': ['Add downstream and upstream speeds.', 'Halve their sum to cancel the current.'],
  'Stream speed': [
    'Subtract upstream speed from downstream speed.',
    'Halve the difference to isolate the current.',
  ],
  'Boat return journey': [
    'Find times by dividing the distance by each direction’s speed.',
    'Add outward and return times.',
  ],
  'Equal-term profit share': [
    'Divide the first capital by the combined capital.',
    'Multiply the fraction by total profit.',
  ],
  'Capital-time ratio': [
    'Multiply each partner’s capital by their own investment period.',
    'Divide the first product by the second.',
  ],
  'Unequal-term profit share': [
    'Multiply each capital by its investment period.',
    'Multiply profit by the first weight divided by total weight.',
  ],
  'Alligation • cheaper to dearer': [
    'Subtract mean price from the higher price.',
    'Divide by mean price minus the lower price.',
  ],
  'Cheaper share of a mixture': [
    'Subtract mean price from the higher price.',
    'Divide by the full difference in prices.',
  ],
  'Repeated replacement': [
    'Divide the removed amount by the original volume and subtract from one.',
    'Raise this fraction to the replacement count and multiply by original volume.',
  ],
  'Dilution with water': [
    'Divide the initial concentration by the target concentration.',
    'Subtract one and multiply by the initial volume.',
  ],
  'Older age from sum': ['Add the age gap to the sum of the ages.', 'Divide by two to get the older age.'],
  'Age ratio in future': [
    'Add the same number of years to both ages.',
    'Divide the first future age by the second.',
  ],
  'Age ratio in the past': [
    'Subtract the same number of years from both ages.',
    'Divide the first past age by the second.',
  ],
  'Years until an age multiple': [
    'Subtract the desired multiple of the younger age from the older age.',
    'Divide by the multiple minus one.',
  ],
  'Sum of natural numbers': ['Multiply n by the next integer.', 'Divide the product by two.'],
  'Sum of squares': ['Multiply n by n plus one and by twice n plus one.', 'Divide the product by six.'],
  'Sum of cubes': ['Find the sum of the first n integers.', 'Square that sum.'],
  'Sum of odd numbers': ['Count how many positive odd terms are included.', 'Square the count.'],
  'Multiples up to a limit': ['Divide the limit by the divisor.', 'Keep only the whole-number part.'],
  'Least common multiple': ['Multiply the two numbers.', 'Divide by their highest common factor.'],
  'Euclidean step for HCF': [
    'Divide the first number by the second and keep the remainder.',
    'Repeat with divisor and remainder until the remainder is zero.',
  ],
  'Common multiples up to a limit': [
    'Find the least common multiple.',
    'Divide the limit by it and round down.',
  ],
  'Square of a sum': [
    'Square both terms and add the squares.',
    'Add twice the product of the original terms.',
  ],
  'Square of a difference': [
    'Square both terms and add the squares.',
    'Subtract twice the product of the original terms.',
  ],
  'Difference of squares': ['Find the sum and difference of the two values.', 'Multiply them together.'],
  'Sum of cubes factorisation': [
    'Add both squares and subtract the product of the original terms.',
    'Multiply by the sum of the original terms.',
  ],
  'Arithmetic progression term': [
    'Subtract one from the position and multiply by the common difference.',
    'Add the first term.',
  ],
  'Quadratic formula': [
    'Calculate the discriminant b² − 4ac and take its square root.',
    'Add and subtract that root from −b, then divide both results by 2a.',
  ],
  Discriminant: [
    'Square the linear coefficient.',
    'Subtract four times the product of the quadratic coefficient and constant.',
  ],
  'Sum of roots': ['Change the sign of the linear coefficient.', 'Divide by the quadratic coefficient.'],
  'Product of roots': [
    'Identify the constant and the quadratic coefficient.',
    'Divide the constant by that coefficient.',
  ],
  Rectangle: ['Multiply length by breadth for area.', 'Double their sum for perimeter.'],
  Circle: ['Multiply squared radius by π for area.', 'Multiply twice the radius by π for circumference.'],
  'Triangle area': ['Multiply base and perpendicular height.', 'Divide by two.'],
  'Trapezium area': ['Average the two parallel sides.', 'Multiply by perpendicular height.'],
  'Right triangle hypotenuse': ['Square the two shorter sides and add.', 'Take the positive square root.'],
  'Rhombus area': ['Multiply the two diagonals.', 'Divide by two.'],
  'Sector area': ['Divide the sector angle by 360.', 'Multiply by the circle area πr².'],
  'Cylinder volume': ['Find the base area using πr².', 'Multiply by height.'],
  'Cube volume': ['Square the edge length for one face.', 'Multiply by the edge length again.'],
  'Sphere volume': ['Cube the radius.', 'Multiply by 4π and divide by three.'],
  'Cone volume': ['Find the cylinder volume using the same base and height.', 'Divide by three.'],
  'Cuboid surface area': ['Calculate the areas of the three distinct faces.', 'Add them and double the sum.'],
  'Sphere surface area': ['Square the radius.', 'Multiply by 4π.'],
  'Equally likely outcomes': ['Count favourable outcomes.', 'Divide by all equally likely outcomes.'],
  Complement: ['Write the event probability between zero and one.', 'Subtract it from one.'],
  'Both independent events': ['Check that the events are independent.', 'Multiply their probabilities.'],
  'At least one event': [
    'Add the individual probabilities.',
    'Subtract the probability of both events to count the overlap once.',
  ],
  'Conditional probability': [
    'Find the probability of both events together.',
    'Divide it by the probability of the condition.',
  ],
  Permutations: ['Start with n choices and decrease by one each time.', 'Multiply the first r factors.'],
  Combinations: ['Calculate ordered selections.', 'Divide by r factorial to remove duplicate orderings.'],
  'Circular arrangements': [
    'Fix one participant to remove rotations.',
    'Take the factorial of the remaining count.',
  ],
  'Ordered selection with repetition': [
    'Use all n choices at each position.',
    'Raise n to the number of positions.',
  ],
  'Pie chart angle': ['Divide the category value by the total.', 'Multiply this fraction by 360 degrees.'],
  'Value from a pie chart': [
    'Divide the angle by 360 degrees.',
    'Multiply the resulting share by the total.',
  ],
  'Index number': ['Divide the current value by its base value.', 'Multiply by 100.'],
  'Compound annual growth rate': [
    'Divide ending value by starting value and take the nth root.',
    'Subtract one and multiply by 100.',
  ],
  'Product of powers': ['Keep the common base and add the exponents.', 'Raise the base to the sum.'],
  'Quotient of powers': [
    'Subtract the denominator exponent from the numerator exponent.',
    'Raise the common base to the difference.',
  ],
  'Nested powers': ['Multiply the inner and outer exponents.', 'Raise the base to the product.'],
  'Product of square roots': ['Multiply the radicands.', 'Take the square root of the product.'],
  'Square root estimate': [
    'Find the difference from the nearby perfect square.',
    'Divide by twice its root and add that correction to the root.',
  ],
  'Reciprocal near one': [
    'Check that the change is small compared with one.',
    'Subtract the change from one for a first approximation.',
  ],
  'Small repeated growth': [
    'Multiply the small change by the number of periods.',
    'Add one, ignoring higher powers of the change.',
  ],
  'Product near round values': [
    'Multiply the two round values.',
    'Add each round value times the opposite offset, ignoring the product of the offsets.',
  ],
};
export function working(item: Formula, values: number[]) {
  const [a, b, c] = values;
  const answer = item.calculate(values);
  if (!answer) return [];
  if (item.expand) {
    const steps = item.expand(...values);
    return steps.length === 2 ? [item.explanation, ...steps] : steps;
  }
  if (item.steps) return item.steps(a);
  const show = (n: number) => String(Number(n.toPrecision(10)));
  const [hint, how] = methods[item.label] || [item.explanation, 'Substitute the given values.'];
  let line = '';
  switch (item.label) {
    case 'Profit percentage':
      line =
        'Profit = ' +
        b +
        ' − ' +
        a +
        ' = ' +
        show(b - a) +
        '.   ' +
        show(b - a) +
        ' ÷ ' +
        a +
        ' × 100 = ' +
        show(answer[0]) +
        '%';
      break;
    case 'Loss percentage':
    case 'Discount percentage':
      line =
        (item.label === 'Loss percentage' ? 'Loss' : 'Discount') +
        ' = ' +
        a +
        ' − ' +
        b +
        ' = ' +
        show(a - b) +
        '.   ' +
        show(a - b) +
        ' ÷ ' +
        a +
        ' × 100 = ' +
        show(answer[0]) +
        '%';
      break;
    case 'Percentage change':
      line =
        'Difference = ' +
        show(a - b) +
        '.   ' +
        show(a - b) +
        ' ÷ ' +
        b +
        ' × 100 = ' +
        show(answer[0]) +
        '%';
      break;
    case 'Simple interest':
    case 'Simple amount':
      line =
        'Yearly interest = ' +
        show((a * b) / 100) +
        '. Interest over ' +
        c +
        ' years = ' +
        show((a * b * c) / 100);
      break;
    case 'Compound amount':
    case 'Compound interest':
      line = 'Annual multiplier = ' + show(1 + b / 100) + '. Final amount ≈ ' + show(a * (1 + b / 100) ** c);
      break;
    case 'Selling price at p% profit':
      line =
        'Profit = ' +
        show((a * b) / 100) +
        '. SP = ' +
        a +
        ' + ' +
        show((a * b) / 100) +
        ' = ' +
        show(answer[0]);
      break;
    case 'Selling price after d% discount':
      line =
        'Discount = ' +
        show((a * b) / 100) +
        '. SP = ' +
        a +
        ' − ' +
        show((a * b) / 100) +
        ' = ' +
        show(answer[0]);
      break;
  }
  return [
    hint,
    how,
    line || 'Use ' + item.inputs.map((v, i) => v.short + ' = ' + values[i]).join(', ') + '.',
  ];
}
