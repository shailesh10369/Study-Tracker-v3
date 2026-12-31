import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';
import type { Subject } from '@/types/database.types';

export type WeeklyTopics = Record<string, string[]>;

export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function topicGroup(subject: Pick<Subject, 'slug' | 'id'>) {
  const section = SUBJECT_SECTIONS.find((section) => section.dbSlugs.includes(subject.slug));
  return section?.slug ?? 'custom-' + subject.id;
}

// Weekday numbers in the planner start on Sunday, subject rotations start on Monday.
// A timetable can opt a session into the subject rotation. Explicit edits take priority.
export function weeklyTopicFor(
  subject: Pick<Subject, 'slug' | 'id'> | undefined,
  day: number,
  topics: WeeklyTopics,
  key?: string | null,
) {
  if (!subject) return undefined;
  const group = topicGroup(subject);
  const dayIndex = (day + 6) % 7;
  const value = topics[group]?.[dayIndex];
  if (value !== undefined || (key !== 'maths_focus' && key !== 'reasoning_focus')) return value;
  return SUBJECT_SECTIONS.find((section) => section.slug === group)?.rotation[dayIndex];
}
