import { useMemo } from 'react';
import { useStudyRecords } from './useStudyRecords';
export const exams = [
  'SBI PO',
  'SBI Clerk',
  'IBPS PO',
  'IBPS Clerk',
  'RRB PO',
  'RRB Clerk',
  'SSC CGL',
  'SSC CHSL',
];
export const defaults = {
  id: 'main',
  image: '',
  exams: [] as string[],
  weeklyTopics: {} as Record<string, string[]>,
  dates: {} as Record<string, string>,
  goal: 420,
  target: 25,
  score: 80,
  mode: 'Mixed',
  seconds: 60,
  start: '12:30',
  end: '20:00',
  weekend: true,
  intervals: [1, 3, 7, 14, 30],
  sound: true,
  quietStart: '22:00',
  quietEnd: '08:00',
  lead: true,
  atStart: true,
  atEnd: false,
  timerAlert: true,
  breakAlert: true,
  pending: true,
  revision: true,
  mock: true,
  font: 16,
  compact: false,
  motion: 'Full',
};
export type Preferences = typeof defaults;
export function usePreferences(id: string) {
  const { rows, save, isLoading } = useStudyRecords<Preferences>(id, 'preferences');
  const prefs = useMemo(() => ({ ...defaults, ...rows[0] }), [rows]);
  return { prefs, save, isLoading };
}
