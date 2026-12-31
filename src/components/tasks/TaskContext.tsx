import { useTaskActions } from '@/features/tasks/useTaskActions';
import { weeklyTopicFor, type WeeklyTopics } from '@/features/study-plan/weeklyTopics';
import { formatDuration, formatTime12h, getDayOfWeek } from '@/lib/date-utils';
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
    <div className="relative z-10 min-w-0 max-w-full">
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
    </div>
  );
}

export function TaskTopic({
  task,
  subject,
  topics,
  weeklyTopics,
}: {
  task: Task;
  subject?: Subject;
  topics: Topic[];
  weeklyTopics: WeeklyTopics;
}) {
  if (task.is_break) return null;
  const selected = topics.find((t) => t.id === task.topic_id);
  const weekly = weeklyTopicFor(subject, getDayOfWeek(task.scheduled_date), weeklyTopics, task.topic_key);
  const canPick =
    (subject?.slug === 'english' || subject?.slug === 'general_awareness') && task.status !== 'rescheduled';
  return (
    <>
      {!selected && weekly && (
        <span className="min-w-0 break-words text-xs text-accent">Weekly focus · {weekly}</span>
      )}
      {canPick ? (
        <TopicChoice task={task} options={topics.filter((t) => t.subject_id === task.subject_id)} />
      ) : selected ? (
        <span className="min-w-0 break-words text-xs text-accent">Topic · {selected.name}</span>
      ) : null}
    </>
  );
}
