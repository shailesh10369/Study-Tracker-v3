// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { CalculationSheet } from './CalculationSheet';
import { formulas } from '@/features/subjects/formulas';
import { readRounds } from '@/features/subjects/drill';
import katex from 'katex';
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.useRealTimers();
});
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
it('renders each product, masks and reveals products', () => {
  render(<CalculationSheet id="a" />);
  for (const [label, start, end] of [
    ['2–10', 2, 10],
    ['11–20', 11, 20],
    ['21–30', 21, 30],
  ] as const) {
    click(label);
    const cells = document.querySelectorAll('tbody td');
    expect(cells.length).toBe(10 * (end - start + 1));
    cells.forEach((c, i) =>
      expect(+c.textContent!).toBe((start + (i % (end - start + 1))) * (1 + Math.floor(i / (end - start + 1)))),
    );
  }
  click('Hide products');
  click('30 times 10');
  expect(screen.getByText('30 × 10 = 300')).toBeTruthy();
});
it('typesets every formula and saves favourites per profile', async () => {
  Object.values(formulas)
    .flat()
    .forEach(([, tex]) => expect(katex.renderToString(tex, { throwOnError: true })).toContain('math'));
  render(<CalculationSheet id="a" initial="Formulas" />);
  fireEvent.click(await screen.findByRole('button', { name: 'Save Percentage change' }, {timeout:4500}));
  expect(localStorage.getItem('bp.formulas.a')).toContain('Percentage change');
  expect(localStorage.getItem('bp.formulas.b')).toBeNull();
  fireEvent.change(screen.getByLabelText('Search all formulas'), { target: { value: 'compound amount' } });
  expect(screen.getByText('Compound amount')).toBeTruthy();
});
it('records a round and retries misses', () => {
  render(<CalculationSheet id="a" initial="Speed drill" />);
  fireEvent.change(screen.getByLabelText('Question type'), { target: { value: 'Tables' } });
  click('Start round');
  const answer = () => {
    const [a, b] = screen.getByRole('status').textContent!.split(' =')[0].split(' × ').map(Number);
    return a * b;
  };
  const send = (n: number) => {
    fireEvent.change(screen.getByLabelText('Answer'), { target: { value: String(n) } });
    click('Check');
  };
  send(answer());
  send(0);
  click('Skip');
  click('Finish');
  expect(readRounds('a')[0]).toMatchObject({ right: 1, wrong: 1, skipped: 1 });
  expect(readRounds('b')).toHaveLength(0);
  click('Retry missed (2)');
  send(answer());
  send(answer());
  expect(readRounds('a')[0].right).toBe(2);
});
it('ends timed drills at deadline', () => {
  vi.useFakeTimers();
  render(<CalculationSheet id="a" initial="Speed drill" />);
  click('30s');
  click('Start round');
  click('Skip');
  act(() => {
    vi.advanceTimersByTime(30100);
  });
  expect(readRounds('a')[0]).toMatchObject({ elapsed: 30, skipped: 1 });
  expect(screen.queryByLabelText('Answer')).toBeNull();
});
it('navigates a custom matrix with the keyboard and preserves its multiplier', () => {
  const { unmount } = render(<CalculationSheet id="student" />);
  click('41–50');
  fireEvent.change(screen.getByLabelText('Multiplier'), { target: { value: '20' } });
  expect(document.querySelectorAll('tbody td')).toHaveLength(200);
  const cell = screen.getByRole('button', { name: '49 times 20 equals 980' });
  expect(document.querySelectorAll('tbody tr')).toHaveLength(10);
  fireEvent.keyDown(cell, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '50 times 10 equals 500' }));
  fireEvent.keyDown(document.activeElement!, {key:'ArrowRight'});
  const last = screen.getByRole('button', { name: '50 times 20 equals 1000' });
  expect(document.activeElement).toBe(last);
  fireEvent.click(last);
  expect(screen.getByText('50 × 20 = 1000')).toBeTruthy();
  unmount();
  render(<CalculationSheet id="student" />);
  expect(screen.getByRole('button', { name: '50 times 20 equals 1000' })).toBeTruthy();
  click('Practise range');
  expect((screen.getByLabelText('Minimum') as HTMLInputElement).value).toBe('41');
  expect((screen.getByLabelText('Maximum') as HTMLInputElement).value).toBe('50');
});

it('renders newly restored history and calculation targets without a reload', () => {
  render(<CalculationSheet id="student" initial="History" />);
  localStorage.setItem(
    'bp.rounds.student',
    JSON.stringify([
      {
        at: Date.now(),
        mode: 'Tables',
        right: 3,
        wrong: 1,
        skipped: 2,
        seconds: 0,
        elapsed: 30,
        streak: 2,
        missed: [],
      },
    ]),
  );
  localStorage.setItem('bp.defaults.student', JSON.stringify({ target: 20 }));
  act(() => {
    window.dispatchEvent(new Event('bp-study-restore'));
  });
  expect(screen.getByText('Last drill · Tables · 3 correct · 75% accuracy')).toBeTruthy();
  expect(screen.getByText('/20').parentElement!.textContent).toBe('4/20');
});

it('keeps an active drill across tab switches and rejects submissions after the deadline', () => {
  vi.useFakeTimers();
  render(<CalculationSheet id="student" initial="Speed drill" />);
  click('30s');
  click('Start round');
  fireEvent.change(screen.getByLabelText('Answer'), { target: { value: '1/0' } });
  click('Check');
  expect(screen.getByRole('alert').textContent).toContain('nonzero');
  click('Skip');
  click('Roots');
  click('Resume drill');
  act(() => {
    vi.setSystemTime(Date.now() + 31000);
  });
  click('Skip');
  expect(readRounds('student')[0]).toMatchObject({ skipped: 1, wrong: 0, right: 0, elapsed: 30 });
});

it('ends survival on a skip and counts a complete fixed challenge', () => {
  render(<CalculationSheet id="student" initial="Speed drill" />);
  click('Survival');
  click('Start round');
  click('Skip');
  expect(readRounds('student')[0]).toMatchObject({ skipped: 1 });
  click('Change settings');
  click('Mistake revision');
  click('Accuracy challenge');
  expect((screen.getByLabelText('Question type') as HTMLSelectElement).value).toBe('Mixed');
  click('Start round');
  for (let i = 0; i < 20; i++) click('Skip');
  expect(readRounds('student')[0]).toMatchObject({ skipped: 20 });
  expect(screen.getByText('Target missed · 0/20 correct')).toBeTruthy();
});

it('charges one shield per expired target and freezes time when paused', () => {
  vi.useFakeTimers();
  render(<CalculationSheet id="pilot" initial="Speed drill" />);
  click('Orbit guard');
  click('Start round');
  act(() => {
    vi.advanceTimersByTime(12100);
  });
  expect(screen.getByLabelText('2 shields left')).toBeTruthy();
  click('Pause game');
  act(() => {
    vi.advanceTimersByTime(45000);
  });
  click('Resume game');
  expect(screen.getByLabelText('2 shields left')).toBeTruthy();
  click('Skip');
  click('Skip');
  expect(readRounds('pilot')[0]).toMatchObject({ skipped: 3, elapsed: 12.1, gameResult: 'Shields depleted' });
});
it('ends the race when its rival finishes and never awards a late boost', () => {
  vi.useFakeTimers();
  render(<CalculationSheet id="race" initial="Speed drill" />);
  click('Neon rally');
  click('30s');
  click('Start round');
  click('Skip');
  act(() => {
    vi.advanceTimersByTime(30001);
  });
  expect(readRounds('race')[0]).toMatchObject({ gameResult: 'Rival finished first', right: 0, elapsed: 30 });
});
