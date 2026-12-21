// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { elapsedAt } from '@/lib/timer-client';
import { nextStandaloneState as next, useStandaloneTimer } from './standalone';

afterEach(() => localStorage.clear());

it('freezes a countdown while paused, clamps expiry and discards its state', () => {
  const start = next('a', null, { action: 'start', mode: 'countdown', targetSeconds: 60 }, 0);
  const pause = next('a', start, { action: 'pause' }, 12050);
  expect(elapsedAt(pause, 78000)).toBeCloseTo(12.05);
  const resume = next('a', pause, { action: 'resume' }, 80000);
  expect(elapsedAt(resume, 80600)).toBeCloseTo(12.65);
  expect(elapsedAt(resume, 150000)).toBe(60);
  expect(next('a', resume, { action: 'finish' }, 150000)).toBeNull();
});

it('cycles through four focus blocks and a long break without attaching a task', () => {
  const settings = { focus: 25, short: 5, long: 15 };
  let clock = next('a', null, { action: 'start', mode: 'pomodoro', targetSeconds: 1500 }, 0);
  let now = 0;
  for (let i = 1; i <= 4; i++) {
    now += 1500000;
    clock = next('a', clock, { action: 'finish' }, now, settings);
    expect(clock?.phase).toBe(i === 4 ? 'long_break' : 'short_break');
    expect(clock?.target_seconds).toBe(i === 4 ? 900 : 300);
    now += clock!.target_seconds * 1000;
    clock = next('a', clock, { action: 'finish' }, now, settings);
    expect(clock).toMatchObject({ phase: 'focus', task_id: null, target_seconds: 1500, cycle_count: i });
  }
  expect(next('a', clock, { action: 'finish' }, now)).toBeNull();
});

it('shares a standalone timer across mounts for one account and ignores stale writes', async () => {
  const first = renderHook(() => useStandaloneTimer('a'));
  const second = renderHook(() => useStandaloneTimer('b'));
  await act(async () => {
    await first.result.current.apply({ action: 'start', mode: 'stopwatch' });
  });
  expect(second.result.current.state).toBeNull();
  const restored = renderHook(() => useStandaloneTimer('a'));
  expect(restored.result.current.state?.status).toBe('running');
  const stale = first.result.current;
  await act(async () => {
    await restored.result.current.apply({ action: 'reset' });
    expect(await stale.apply({ action: 'pause' })).toBeNull();
  });
  expect(first.result.current.state).toBeNull();
  first.unmount();
  restored.unmount();
  second.unmount();
});
