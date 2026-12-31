import { useLightEffects } from '@/hooks/useSceneMotion';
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
import { isRestSlot } from '@/features/tasks/isRestSlot';
import { createTopic, queryKeys } from '@/lib/database';
import { useTaskActions } from '@/features/tasks/useTaskActions';
import type { Task, Subject, Topic, DayData } from '@/types/database.types';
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
  const lite = useLightEffects();
  const { resolved } = useTheme();
  const timer = useTimer(false, false);
  const active = timer.isIdle ? null : timer.state?.task_id;
  const liveId =
    timer.isRunning && timer.state?.phase === 'focus' && active && tasks.some((t) => t.id === active)
      ? active
      : currentId;
  const { toast } = useToast();
  const { updateTask } = useTaskActions();
  const query = useQueryClient();
  const root = useRef<HTMLDivElement>(null);
  // Center only on scroll intent over the timeline, never just because it
  // appeared on screen. Native scrolling takes over at both ends of the list.
  useLayoutEffect(() => {
    const list = root.current?.querySelector<HTMLElement>('[role=list]');
    const card = list?.closest<HTMLElement>('.timeline');
    if (!list || !card) return;
    const abort = new AbortController();
    const { signal } = abort;
    let wheelTarget = 0;
    let lastWheel = 0;
    let destination: number | undefined;
    let started = 0;
    const target = () => {
      const rect = card.getBoundingClientRect();
      const midpoint = innerHeight / 2 + (innerWidth >= 768 ? 28 : -6);
      const top = scrollY + rect.top + rect.height / 2 - midpoint;
      return Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, top));
    };
    const center = (event: WheelEvent, delta: number) => {
      if (
        !event.cancelable ||
        !delta ||
        event.defaultPrevented ||
        card.querySelector('[data-dragging=true]') ||
        (event.target instanceof Element &&
          event.target.closest('input,textarea,select,[role=dialog],.task-grip'))
      )
        return false;
      if (list.scrollHeight <= list.clientHeight + 1) return false;
      if (delta > 0 ? list.scrollTop + list.clientHeight >= list.scrollHeight - 1 : list.scrollTop <= 1)
        return false;
      const top = target();
      if (Math.abs(top - scrollY) < 12 || (top - scrollY) * delta <= 0) return false;
      event.preventDefault();
      if (destination !== undefined && Math.abs(destination - top) < 2 && performance.now() - started < 700)
        return true;
      started = performance.now();
      destination = top;
      const reduced =
        matchMedia('(prefers-reduced-motion: reduce)').matches ||
        document.documentElement.matches('[data-motion=Reduced],[data-motion=Off]');
      window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' });
      return true;
    };
    card.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
        if (center(e, e.deltaY) || !e.cancelable || e.defaultPrevented || innerWidth < 768) return;
        const inList = e.target instanceof Node && list.contains(e.target);
        const stepWheel =
          e.deltaMode === 1 || (e.deltaMode === 0 && Math.abs(e.deltaY) >= 90 && e.deltaY % 10 === 0);
        if (inList && !stepWheel) return;
        if (
          card.querySelector('[data-dragging=true]') ||
          (e.target instanceof Element && e.target.closest('input, textarea, select, [role=dialog]'))
        )
          return;
        // Trackpads can keep sending wheel events to the page/header they
        // started over, even after the list moves underneath the pointer.
        const room = e.deltaY > 0 ? list.scrollHeight - list.clientHeight - list.scrollTop : list.scrollTop;
        if (room <= 1 || Math.abs(target() - scrollY) > 24) return;
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? list.clientHeight : 1;
        const reduced = prefs.motion !== 'Full' || matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (!stepWheel || reduced) {
          list.scrollTop += e.deltaY * unit;
          return;
        }
        // Smooth discrete mouse notches. Leave high-resolution trackpad deltas native.
        const now = performance.now();
        if (now - lastWheel > 220 || (wheelTarget - list.scrollTop) * e.deltaY < 0)
          wheelTarget = list.scrollTop;
        lastWheel = now;
        wheelTarget = Math.min(
          list.scrollHeight - list.clientHeight,
          Math.max(0, wheelTarget + e.deltaY * unit * 0.85),
        );
        list.scrollTo({ top: wheelTarget, behavior: 'smooth' });
      },
      { passive: false, signal },
    );
    // Let the browser keep momentum and chain scroll at list boundaries.
    // Reposition the page once per vertical gesture, never intercept touchmove.
    let finger: Touch | undefined;
    card.addEventListener(
      'touchstart',
      (event) => {
        finger =
          event.touches.length === 1 &&
          !card.querySelector('[data-dragging=true]') &&
          !(
            event.target instanceof Element &&
            event.target.closest('.task-grip, input, textarea, select, [role=dialog]')
          )
            ? event.touches[0]
            : undefined;
      },
      { passive: true, signal },
    );
    card.addEventListener(
      'touchmove',
      (event) => {
        if (!finger || event.touches.length !== 1) return;
        const delta = finger.clientY - event.touches[0].clientY;
        const dx = finger.clientX - event.touches[0].clientX;
        if (Math.max(Math.abs(delta), Math.abs(dx)) < 8) return;
        finger = undefined;
        if (Math.abs(delta) <= Math.abs(dx) || list.scrollHeight <= list.clientHeight + 1) return;
        if (delta < 0 ? list.scrollTop <= 1 : list.scrollTop + list.clientHeight >= list.scrollHeight - 1)
          return;
        const top = target();
        if (Math.abs(top - scrollY) < 40 || (top - scrollY) * delta <= 0) return;
        const reduced =
          matchMedia('(prefers-reduced-motion: reduce)').matches ||
          document.documentElement.matches('[data-motion=Reduced],[data-motion=Off]');
        window.scrollTo({ top, behavior: reduced ? 'instant' : 'smooth' });
      },
      { passive: true, signal },
    );
    const observer = new ResizeObserver(() => {
      card.style.setProperty('--timeline-half', card.offsetHeight / 2 + 'px');
    });
    observer.observe(card);
    return () => {
      card.style.removeProperty('--timeline-half');
      abort.abort();
      observer.disconnect();
    };
  }, [prefs.motion]);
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
    isRestSlot(task) ||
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
  }
  async function move(from: number, to: number, keyboard = false) {
    if (
      saving ||
      from === to ||
      !tasks[to] ||
      tasks.slice(Math.min(from, to), Math.max(from, to) + 1).some(locked)
    )
      return;
    busy(true);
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
    } finally {
      busy(false);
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
        animation={!lite && prefs.motion === 'Full' ? 'pop' : 'none'}
        selectOnHover={!lite}
        showGradients={!lite}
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
                isCurrent={task.id === (task.is_break ? currentId : liveId)}
                onFocusTimer={onFocusTimer}
                weeklyTopics={prefs.weeklyTopics}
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
          topics={topics}
          subjects={subjects}
          date={date}
          saving={saving}
          close={() => setDraft(null)}
          submit={async (entries, snapshot, topic) => {
            const id = draft.slot.id;
            let task = snapshot.find((t) => t.id === id);
            const entry = entries.find((t) => t.id === id);
            if (!task || !entry || saving) return;
            busy(true);
            try {
              const previous = toSlot(task);
              const changed = (Object.keys(previous) as (keyof Slot)[]).some((k) => entry[k] !== previous[k]);
              if (changed) {
                await saveSchedule(entries, snapshot);
                if (topic) {
                  // The schedule write increments the task version. Retry topic edits
                  // against that saved version without repeating the schedule change.
                  const latest = query.getQueryData<DayData>(queryKeys.day(uid, date))?.tasks;
                  const saved = latest?.find((t) => t.id === id);
                  if (!latest || !saved)
                    throw new Error('Activity saved. Reopen the editor to set the topic.');
                  task = saved;
                  setDraft({
                    slot: toSlot(saved),
                    minutes: String(durationOf(entry)),
                    snapshot: latest,
                  });
                }
              }
              if (topic && task.subject_id) {
                let topicId: string | null;
                if ('name' in topic) {
                  const created = await createTopic(uid, task.subject_id, topic.name);
                  topicId = created.id;
                  await query.invalidateQueries({
                    queryKey: queryKeys.subjects(uid),
                  });
                } else topicId = topic.id;
                await updateTask({ task, patch: { topic_id: topicId } });
              }
              setDraft(null);
              toast({ variant: 'success', title: 'Activity updated' });
            } finally {
              busy(false);
            }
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
