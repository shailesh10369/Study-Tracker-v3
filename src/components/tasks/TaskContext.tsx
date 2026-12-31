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
  const title = task.scheduled_date === getTodayKey() ? 'Today’s topic' : 'Day topic';
  if (!selected && !weekly) return null;
  return (
    <span className="min-w-0 break-words text-xs text-accent">
      {selected ? title + ' · ' + selected.name : 'Weekly focus · ' + weekly}
    </span>
  );
}
