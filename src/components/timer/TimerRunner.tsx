import { useTimer } from '@/features/timer/useTimer';

/** Keep automatic finishes and Pomodoro cycles alive across route changes. */
export function TimerRunner() {
  useTimer(true);
  return null;
}
