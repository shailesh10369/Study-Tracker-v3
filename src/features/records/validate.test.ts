import { expect, it } from 'vitest';
import { validEntry } from './validate';
import { defaults } from './usePreferences';
const check = (kind: string, data: unknown) =>
  validEntry({ user_id: 'a', kind, key: 'main', payload: { id: 'main', ...Object(data) } }, 'a');
it('protects preferences and notebook shapes before restoring', () => {
  expect(check('preferences', defaults)).toBe(true);
  expect(check('preferences', { weeklyTopics: { reasoning: Array(7).fill('Puzzles') } })).toBe(true);
  expect(check('preferences', { weeklyTopics: { reasoning: ['Puzzles'] } })).toBe(false);
  expect(check('preferences', { weeklyTopics: { reasoning: Array(7).fill('a'.repeat(121)) } })).toBe(false);
  expect(check('preferences', { intervals: '1,2,3' })).toBe(false);
  expect(check('preferences', { image: 'https://example.invalid/pic' })).toBe(false);
  expect(check('vocabulary', { title: 'Test' })).toBe(false);
  expect(check('toString', {})).toBe(false);
  expect(check('stars', { value: ['Percentage change'] })).toBe(true);
  expect(check('stars', { value: [{}] })).toBe(false);
});
it('bounds imported tables and rejects account mismatches', () => {
  expect(check('math', { value: { matrix: [1, 100, 20] } })).toBe(true);
  expect(check('math', { value: { matrix: [1, 1000000, 20] } })).toBe(false);
  expect(validEntry({ user_id: 'a', kind: 'preferences', key: 'main', payload: defaults }, 'b')).toBe(false);
});
