import { Link } from 'react-router-dom';
import { Play } from 'lucide-react';
import { weeklyTopicFor, type WeeklyTopics } from '@/features/study-plan/weeklyTopics';
import { formatDuration, formatTime12h, getDayOfWeek, getTodayKey } from '@/lib/date-utils';
import type { Subject, Task, Topic } from '@/types/database.types';

export function BreakStrip({ task, active }: { task: Task; active?: boolean }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2.5 text-xs text-muted"
      data-live-break={active || undefined}
      data-rest
    >
      <span>
        {active && (
          <strong className="mr-2 inline-flex items-center gap-1.5">
            <i className="live-dot size-2 rounded-full bg-current" />
            On break
          </strong>
        )}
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
  const mock = /^Simplification\b/i.test(task.activity_name.trim()) && (
    <Link
      className="relative z-10 inline-flex items-center gap-1 rounded-lg border border-accent/40 bg-accent/10 px-2 py-1.5 text-xs font-semibold text-accent transition-colors hover:bg-accent/20 focus-ring"
      to="/subjects/maths-calculation?tool=Simplification"
      state={{ launchSimplification: true }}
      onClick={(e) => e.stopPropagation()}
    >
      <Play size={13} /> Start mock
    </Link>
  );
  const selected = topics.find((t) => t.id === task.topic_id);
  const weekly = weeklyTopicFor(subject, getDayOfWeek(task.scheduled_date), weeklyTopics, task.topic_key);
  const title = task.scheduled_date === getTodayKey() ? 'Today’s topic' : 'Day topic';
  if (!selected && !weekly) return mock;
  return (
    <>
      {mock}
      <span className="min-w-0 break-words text-xs text-accent">
        {selected ? title + ' · ' + selected.name : 'Weekly focus · ' + weekly}
      </span>
    </>
  );
}
