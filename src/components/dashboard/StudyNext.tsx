import { Lightbulb, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import { useStudyRecords } from '@/features/records/useStudyRecords';
import { useRevisions, useSubjectData, useTasksRange } from '@/hooks/useStudyData';
import { addDaysKey, getTodayKey, isWeekendKey, formatDuration } from '@/lib/date-utils';
import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';
import type { Task } from '@/types/database.types';
import { ProgressBar } from '@/components/ui/progress';
export function StudyNext({ current, next, actual }: { current: Task | null; next: Task | null; actual: number }) {
  const { user } = useAuth(),
    today = getTodayKey();
  const { prefs } = usePreferences(user!.id);
  const { data } = useSubjectData(),
    { data: revisions } = useRevisions();
  const { rows: words } = useStudyRecords<{ id: string; due: string; title: string }>(user!.id, 'vocabulary');
  const { rows: notes } = useStudyRecords<{ id: string; due: string; title: string }>(user!.id, 'awareness');
  const { rows: practice } = useStudyRecords<{ id: string; revision: string; topic: string; slug: string }>(
    user!.id,
    'practice',
  );
  const { rows: grammar } = useStudyRecords<{ id: string; due: string; title: string }>(user!.id, 'grammar');
  const dueSet = practice
    .filter((row) => row.revision && row.revision <= today)
    .sort((a, b) => a.revision.localeCompare(b.revision))[0];
  const { data: history } = useTasksRange(addDaysKey(today, -14), today);
  const due = revisions?.find((r) => r.status === 'pending' && r.revision_date <= today);
  const pending = history?.find(
    (t) => !t.is_break && (t.status === 'pending' || t.status === 'partial') && t.scheduled_date < today,
  );
  const weak = data?.topics.find((t) => t.status === 'needs_revision');
  const active = current && ['pending', 'partial', 'not_started', 'in_progress'].includes(current.status);
  const subject = (id: string | null) =>
    SUBJECT_SECTIONS.find((c) => data?.subjects.some((s) => s.id === id && c.dbSlugs.includes(s.slug)))?.slug;
  const destination = (id: string | null) => {
    const custom = data?.subjects.find((s) => s.id === id && s.slug.startsWith('custom-'));
    return custom
      ? '/study-plan?tab=subjects&subject=' + custom.slug
      : subject(id)
        ? '/subjects/' + subject(id)
        : '/timer';
  };
  const link = (task: Task) => destination(task.subject_id);
  const word = [...words, ...grammar].find((w) => w.due && w.due <= today),
    note = notes.find((n) => n.due && n.due <= today);
  const [action, to] = current?.is_break
    ? ['Take your scheduled break', '/study-plan']
    : active
      ? [current.activity_name, link(current)]
      : due
        ? ['Review ' + due.title, '/study-plan?tab=pending']
        : word
          ? ['Revise ' + word.title, '/subjects/english']
          : note
            ? ['Recall ' + note.title, '/subjects/general-awareness']
            : dueSet
              ? ['Revise ' + dueSet.topic, '/subjects/' + dueSet.slug]
              : weak
                ? ['Practise ' + weak.name, destination(weak.subject_id)]
                : pending
                  ? ['Resume ' + pending.activity_name, '/study-plan?tab=pending']
                  : isWeekendKey(today) && prefs.weekend
                    ? ['Review your mock test', '/mocks']
                    : next
                      ? [next.activity_name, link(next)]
                      : ['Practise calculations', '/subjects/maths-calculation?tool=Speed+drill'];
  return (
    <section className="surface-card mt-4 p-4 text-sm">
      <h3 className="flex items-center gap-2 font-semibold">
        <Lightbulb size={17} className="text-warning" />
        What should I study next?
      </h3>
      <Link to={to} className="my-3 flex items-center justify-between gap-2 text-accent">
        {action}
        <ArrowUpRight size={16} />
      </Link>
      <p className="flex justify-between text-xs text-muted">
        Daily goal{' '}
        <span>
          {formatDuration(actual)} / {formatDuration(prefs.goal)}
        </span>
      </p>
      <ProgressBar value={(100 * actual) / prefs.goal} className="mt-2" />
    </section>
  );
}
