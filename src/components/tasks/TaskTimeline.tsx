import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { GripVertical } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useTheme } from '@/features/theme/useTheme';
import { useTimer } from '@/features/timer/useTimer';
import { usePreferences } from '@/features/records/usePreferences';
import { useAuth } from '@/features/auth/useAuth';
import { useToast } from '@/components/ui/useToast';
import { requireSupabase } from '@/lib/supabase';
import { toAppError } from '@/lib/errors';
import { durationOf, reorder, toSlot, type Slot } from '@/features/study-plan/schedule';
import { SlotEditor, type Draft } from '@/components/study-plan/SlotEditor';
import { weeklyTopicFor } from '@/features/study-plan/weeklyTopics';
import { getDayOfWeek } from '@/lib/date-utils';
import type { Task, Subject, Topic } from '@/types/database.types';
import AnimatedList from '@/components/ui/AnimatedList';
import { TaskRow } from './TaskRow';

interface TimelineProps {
  date: string;
  past: boolean;
  tasks: Task[];
  subjects: Subject[];
  topics: Topic[];
  currentId?: string;
  onFocusTimer: (task: Task) => void;
}

export function TaskTimeline({
  date,
  past,
  tasks,
  subjects,
  topics,
  currentId,
  onFocusTimer,
}: TimelineProps) {
  const { user } = useAuth();
  const uid = user?.id ?? '';
  const { prefs } = usePreferences(uid);
  const { resolved } = useTheme();
  const timer = useTimer();
  const active = timer.isIdle ? null : timer.state?.task_id;
  const { toast } = useToast();
  const query = useQueryClient();
  const root = useRef<HTMLDivElement>(null);
  // Let the document position the timeline before handing the wheel or the next
  // touch gesture to the inner list. At a page edge the list must remain usable.
  useLayoutEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('[role=list]');
    if (!list) return;
    const sync = () => {
      const box = list.getBoundingClientRect();
      const center = box.top + box.height / 2;
      const distance = center - (innerHeight / 2 + (innerWidth >= 768 ? 28 : 0));
      const reachable =
        Math.abs(distance) <= Math.max(76, innerHeight * 0.13) ||
        (distance > 0 && innerHeight + scrollY >= document.documentElement.scrollHeight - 2) ||
        (distance < 0 && scrollY <= 2);
      const overflow = reachable ? 'auto' : 'hidden';
      if (list.style.overflowY !== overflow) list.style.overflowY = overflow;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(list);
    observer.observe(document.body);
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', sync);
      window.removeEventListener('resize', sync);
    };
  }, []);
  const ghost = useRef<HTMLDivElement>(null);
  const cancel = useRef<(() => void) | null>(null);
  const dragged = useRef(false);
  const [saving, busy] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  // Use independent translate animations so the list can keep its pop transform.
  const previous = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const offsets = new Map<string, number>();
    root.current?.querySelectorAll<HTMLElement>('.daily-item').forEach((row, i) => {
      const id = tasks[i].id;
      offsets.set(id, row.offsetTop);
      const before = previous.current.get(id);
      if (
        before === undefined ||
        before === row.offsetTop ||
        prefs.motion !== 'Full' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      )
        return;
      const distance = Math.max(-100, Math.min(100, before - row.offsetTop));
      row.animate(
        [
          { translate: '0 ' + distance + 'px', opacity: 0.45 },
          { translate: '0 0', opacity: 1 },
        ],
        { duration: 360, easing: 'cubic-bezier(.22,.8,.25,1)' },
      );
    });
    previous.current = offsets;
  }, [tasks, prefs.motion]);
  const items = useMemo(() => tasks.map((t) => ({ id: t.id, title: t.activity_name })), [tasks]);
  useEffect(() => () => cancel.current?.(), [tasks, active]);
  const locked = (task: Task) =>
    past ||
    task.id === active ||
    task.status !== 'not_started' ||
    Boolean(
      task.actual_minutes ||
        task.measured_seconds ||
        task.attempted_questions ||
        task.correct_answers ||
        task.incorrect_answers,
    );
  async function saveSchedule(entries: Slot[], snapshot: Task[]) {
    busy(true);
    try {
      const { error } = await requireSupabase().rpc('save_day_schedule', {
        p_date: date,
        p_entries: entries,
        p_versions: Object.fromEntries(snapshot.map((t) => [t.id, t.version])),
      });
      if (error) throw error;
      await Promise.all(
        ['day', 'plans', 'task-range', 'streak'].map((key) =>
          query.invalidateQueries({ queryKey: [key, uid] }),
        ),
      );
    } finally {
      busy(false);
    }
  }
  async function move(from: number, to: number, keyboard = false) {
    if (
      saving ||
      from === to ||
      !tasks[to] ||
      tasks.slice(Math.min(from, to), Math.max(from, to) + 1).some(locked)
    )
      return;
    try {
      await saveSchedule(reorder(tasks.map(toSlot), from, to), tasks);
      toast({
        variant: 'success',
        title: 'Schedule updated',
        description: 'Moved ' + tasks[from].activity_name + ' to position ' + (to + 1),
      });
      if (keyboard)
        requestAnimationFrame(() =>
          root.current?.querySelector<HTMLButtonElement>('[data-index="' + to + '"] .task-grip')?.focus(),
        );
    } catch (e) {
      toast({
        variant: 'error',
        title: 'Schedule unchanged',
        description: toAppError(e).userMessage,
      });
    }
  }
  function start(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary || saving || cancel.current) return;
    const target = event.target as HTMLElement;
    const grip = target.closest('.task-grip');
    if (grip) grip.setPointerCapture(event.pointerId);
    if (!grip && (event.pointerType !== 'mouse' || !target.closest('.task-hit'))) return;
    const viewport = root.current!.querySelector<HTMLElement>('[role=list]')!;
    const from = Number(target.closest<HTMLElement>('[data-index]')?.dataset.index);
    if (!tasks[from] || locked(tasks[from])) return;
    const rows = Array.from(viewport.querySelectorAll<HTMLElement>('.daily-item'));
    const id = event.pointerId;
    let min = from,
      max = from;
    while (min > 0 && !locked(tasks[min - 1])) min--;
    while (max < tasks.length - 1 && !locked(tasks[max + 1])) max++;
    let frame = 0,
      to = from,
      y = event.clientY,
      prev = performance.now();
    const origin = y;
    function tick(now: number) {
      const rect = viewport.getBoundingClientRect();
      const top = Math.max(64, rect.top),
        bottom = Math.min(innerHeight - (window.innerWidth < 768 ? 64 : 0), rect.bottom);
      const threshold = Math.max(1, Math.min(80, (bottom - top) / 3));
      const edge =
        y > bottom - threshold ? y - bottom + threshold : y < top + threshold ? y - top - threshold : 0;
      const distance =
        Math.sign(edge) *
        Math.min(1, Math.abs(edge) / Math.max(1, threshold)) *
        Math.min(32, now - prev) *
        0.92;
      prev = now;
      if (distance) {
        const initial = window.scrollY;
        if ((distance > 0 && rect.bottom > bottom + 1) || (distance < 0 && rect.top < 63))
          window.scrollBy({ top: distance, behavior: 'instant' });
        if (initial === window.scrollY) viewport.scrollTop += distance;
      }
      let next = from,
        nearest = Infinity;
      for (let i = min; i <= max; i++) {
        const bounds = rows[i].getBoundingClientRect();
        const delta = Math.abs(bounds.top + bounds.height / 2 - y);
        if (delta < nearest) {
          next = i;
          nearest = delta;
        }
      }
      if (next !== to) {
        to = next;
        setDrag({ from, to });
      }
      if (ghost.current) {
        ghost.current.style.width = Math.min(440, rect.width - 20) + 'px';
        ghost.current.style.transform =
          'translate3d(' +
          (rect.left + 10) +
          'px,' +
          Math.max(5, Math.min(innerHeight - 60, y - 24)) +
          'px,0)';
        ghost.current.style.visibility = 'visible';
      }
      frame = requestAnimationFrame(tick);
    }
    function pointer(e: PointerEvent) {
      if (e.pointerId !== id) return;
      y = e.clientY;
      if (!frame && Math.abs(y - origin) > 5) {
        dragged.current = true;
        setDrag({ from, to });
        prev = performance.now();
        frame = requestAnimationFrame(tick);
      }
      if (frame) e.preventDefault();
    }
    function clear() {
      cancelAnimationFrame(frame);
      controller.abort();
      cancel.current = null;
      setDrag(null);
      window.setTimeout(() => {
        dragged.current = false;
      }, 0);
    }
    const controller = new AbortController();
    const options = { signal: controller.signal };
    cancel.current = clear;
    window.addEventListener('pointermove', pointer, {
      ...options,
      passive: false,
    });
    window.addEventListener(
      'pointerup',
      (e) => {
        if (e.pointerId !== id) return;
        clear();
        const rect = viewport.getBoundingClientRect();
        if (
          frame &&
          e.clientX >= rect.left - 20 &&
          e.clientX <= rect.right + 20 &&
          e.clientY >= rect.top - 50 &&
          e.clientY <= rect.bottom + 50
        )
          void move(from, to);
      },
      options,
    );
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') clear();
      },
      options,
    );
    window.addEventListener('pointercancel', clear, options);
    window.addEventListener('blur', clear, options);
  }
  return (
    <div
      ref={root}
      aria-busy={saving}
      className="daily-wrap"
      data-dragging={!!drag}
      onPointerDown={start}
      onClickCapture={(e) => {
        if (dragged.current) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
    >
      <AnimatedList
        items={items}
        interactiveRows
        frame={false}
        width="100%"
        className="daily-list"
        itemClassName="daily-item"
        radius={12}
        maxHeight="clamp(380px,65vh,680px)"
        fadeSize={24}
        displayScrollbar={false}
        animation={prefs.motion === 'Full' ? 'pop' : 'none'}
        theme={resolved}
        stagger={0.025}
        accentColor="rgb(var(--accent))"
        onItemSelect={(_, i) =>
          root.current?.querySelector<HTMLButtonElement>('[data-index="' + i + '"] .task-hit')?.click()
        }
        renderItem={(_, i) => {
          const task = tasks[i];
          return (
            <div
              className="daily-row"
              data-source={drag?.from === i}
              data-insert={
                drag?.to === i && drag.from !== i ? (drag.from < i ? 'after' : 'before') : undefined
              }
            >
              {!locked(task) && (
                <button
                  type="button"
                  aria-label={'Move ' + task.activity_name}
                  title="Drag to reschedule or use ↑ and ↓"
                  disabled={saving}
                  className="task-grip focus-ring"
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                      e.preventDefault();
                      e.stopPropagation();
                      void move(i, i + (e.key === 'ArrowDown' ? 1 : -1), true);
                    }
                  }}
                >
                  <GripVertical size={17} />
                </button>
              )}
              <TaskRow
                embedded
                task={task}
                subjects={subjects}
                topics={topics}
                isCurrent={task.id === currentId}
                onFocusTimer={onFocusTimer}
                weeklyTopic={
                  !past && !task.is_break && task.status === 'not_started'
                    ? weeklyTopicFor(
                        subjects.find((s) => s.id === task.subject_id),
                        getDayOfWeek(date),
                        prefs.weeklyTopics,
                      )
                    : undefined
                }
                onEdit={
                  locked(task) || saving
                    ? undefined
                    : () => {
                        const slot = toSlot(task);
                        setDraft({
                          slot,
                          minutes: String(durationOf(slot)),
                          snapshot: tasks,
                        });
                      }
                }
              />
            </div>
          );
        }}
      />
      {draft && (
        <SlotEditor
          draft={draft}
          subjects={subjects}
          date={date}
          saving={saving}
          close={() => setDraft(null)}
          submit={async (entries, snapshot) => {
            await saveSchedule(entries, snapshot);
            setDraft(null);
            toast({ variant: 'success', title: 'Activity updated' });
          }}
        />
      )}
      {drag &&
        tasks[drag.from] &&
        createPortal(
          <div ref={ghost} className="task-ghost">
            {drag.to + 1} · {tasks[drag.from].activity_name}
          </div>,
          document.body,
        )}
    </div>
  );
}
