import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';
import type { Subject } from '@/types/database.types';

export type WeeklyTopics = Record<string, string[]>;

export const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function topicGroup(subject: Pick<Subject, 'slug' | 'id'>) {
  const section = SUBJECT_SECTIONS.find((section) => section.dbSlugs.includes(subject.slug));
  return section?.slug ?? 'custom-' + subject.id;
}

// Weekday numbers in the planner start on Sunday, subject rotations start on Monday.
// Only explicit overrides appear on tasks. Defaults are suggestions in the subject guide.
export function weeklyTopicFor(
  subject: Pick<Subject, 'slug' | 'id'> | undefined,
  day: number,
  topics: WeeklyTopics,
) {
  return subject ? topics[topicGroup(subject)]?.[(day + 6) % 7] : undefined;
}
