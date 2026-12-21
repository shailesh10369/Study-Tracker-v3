import { describe, expect, it } from 'vitest';
import { topicGroup, weeklyTopicFor, weekdays } from './weeklyTopics';

describe('Weekly topics', () => {
  const maths = { slug: 'maths', id: 'm' };
  const calculation = { slug: 'calculation', id: 'calc' };
  const subject = { slug: 'programming', id: 'code' };
  const topics = {
    'maths-calculation': weekdays,
    'custom-code': ['JavaScript', '', '', '', '', '', 'TypeScript'],
  };
  it('resolves Monday-first overrides on a Sunday-first timetable', () => {
    expect(weeklyTopicFor(maths, 1, topics)).toBe('Monday');
    expect(weeklyTopicFor(calculation, 0, topics)).toBe('Sunday');
    expect(weeklyTopicFor(calculation, 6, topics)).toBe('Saturday');
  });
  it('keeps custom subjects distinct and honors days left blank', () => {
    expect(topicGroup(subject)).toBe('custom-code');
    expect(weeklyTopicFor(subject, 1, topics)).toBe('JavaScript');
    expect(weeklyTopicFor(subject, 2, topics)).toBe('');
    expect(weeklyTopicFor(undefined, 2, topics)).toBeUndefined();
    expect(weeklyTopicFor(subject, 2, {})).toBeUndefined();
  });
});
