import { useTaskActions } from '@/features/tasks/useTaskActions';
import { weeklyTopicFor, type WeeklyTopics } from '@/features/study-plan/weeklyTopics';
import { formatDuration, formatTime12h, getDayOfWeek, getTodayKey } from '@/lib/date-utils';
import type { Subject, Task, Topic } from '@/types/database.types';

export function BreakStrip({ task }: { task: Task }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2.5 text-xs text-muted"
      data-rest
    >
      <span>
        {task.activity_name} · {formatDuration(task.planned_minutes)}
      </span>
      <span className="font-mono text-[11px]">
        {formatTime12h(task.scheduled_start)} – {formatTime12h(task.scheduled_end)}
      </span>
    </div>
  );
}

function TopicChoice({ task, options }: { task: Task; options: Topic[] }) {
  const { updateTask, isUpdating } = useTaskActions();
  return (
    <label className="relative z-10 inline-flex max-w-full min-w-0 flex-wrap items-center gap-1 text-xs text-muted">
      {task.topic_id && (task.scheduled_date === getTodayKey() ? 'Today’s topic' : 'Day topic')}
      <select
        aria-label={'Choose topic for ' + task.activity_name}
        value={task.topic_id ?? ''}
        className="field field-sm max-w-full"
        disabled={isUpdating || !options.length}
        onChange={(event) => {
          const topic_id = event.target.value || null;
          // The mutation hook shows an error and restores the previous selection on failure.
          void updateTask({ task, patch: { topic_id } }).catch(() => {});
        }}
      >
        <option value="">
          {task.topic_id && !options.length
            ? 'Loading topic…'
            : options.length
              ? 'Choose topic'
              : 'No topics available'}
        </option>
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  );
}

export function TaskTopic({
  task,
  subject,
  topics,
  weeklyTopics,
  dashboard = false,
}: {
  task: Task;
  subject?: Subject;
  topics: Topic[];
  weeklyTopics: WeeklyTopics;
  dashboard?: boolean;
}) {
  if (task.is_break) return null;
  const selected = topics.find((t) => t.id === task.topic_id);
  const weekly = weeklyTopicFor(subject, getDayOfWeek(task.scheduled_date), weeklyTopics, task.topic_key);
  // Maths practice shares the concept slot's topic_key for the selected date.
  const canPick =
    dashboard &&
    task.status !== 'rescheduled' &&
    (subject?.slug === 'general_awareness' ||
      (subject?.slug === 'english' && /^English Learning\b/i.test(task.activity_name.trim())) ||
      (subject?.slug === 'maths' && !/^(Practice questions|Same topic)/i.test(task.activity_name.trim())));
  return (
    <>
      {weekly && <span className="min-w-0 break-words text-xs text-accent">Weekly focus · {weekly}</span>}
      {canPick ? (
        <TopicChoice task={task} options={topics.filter((t) => t.subject_id === task.subject_id)} />
      ) : selected ? (
        <span className="min-w-0 break-words text-xs text-accent">
          {task.scheduled_date === getTodayKey() ? 'Today’s topic' : 'Day topic'} · {selected.name}
        </span>
      ) : null}
    </>
  );
}
