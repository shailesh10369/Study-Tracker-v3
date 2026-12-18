import { minutesToTime, timeToMinutes } from '@/lib/date-utils';
import type { Task } from '@/types/database.types';

export type Slot = Pick<
  Task,
  'activity_name' | 'is_break' | 'scheduled_start' | 'scheduled_end' | 'subject_id'
> & {
  id: string | null;
};
export const durationOf = (slot: Slot) => timeToMinutes(slot.scheduled_end) - timeToMinutes(slot.scheduled_start);

export function toSlot({ id, activity_name, is_break, subject_id, scheduled_start, scheduled_end }: Task): Slot {
  return {
    id,
    activity_name,
    is_break,
    subject_id,
    scheduled_start: scheduled_start.slice(0, 5),
    scheduled_end: scheduled_end.slice(0, 5),
  };
}

function place(slot: Slot, start: number, duration: number): Slot {
  if (!Number.isInteger(duration) || duration < 1 || start < 0 || start + duration > 1439) {
    throw new Error('Keep work within this day and allow at least one minute per session.');
  }
  return { ...slot, scheduled_start: minutesToTime(start), scheduled_end: minutesToTime(start + duration) };
}

/** Insert or edit a single activity, preserving gaps and the duration of following activities. */
export function schedule(slots: Slot[], draft: Slot, duration: number, adjust: boolean) {
  if (!draft.activity_name.trim()) throw new Error('Enter an activity name.');
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.scheduled_start)) throw new Error('Enter a start time.');
  const next = place(draft, timeToMinutes(draft.scheduled_start), duration);
  const remaining = slots.filter((s) => s.id !== draft.id);
  const entries = [next, ...remaining].sort((a, b) => a.scheduled_start.localeCompare(b.scheduled_start));
  let end = 0;
  return entries.map((s) => {
    const start = timeToMinutes(s.scheduled_start);
    if (start < end && (!adjust || s === next)) {
      throw new Error(
        `“${s.activity_name}” overlaps the previous activity. Choose a later start or adjust the following activities.`,
      );
    }
    const placed = place(s, Math.max(start, end), durationOf(s));
    end = timeToMinutes(placed.scheduled_end);
    return placed;
  });
}

/** Reorder activities while keeping their durations and the gaps between slots. */
export function reorder(slots: Slot[], from: number, to: number): Slot[] {
  if (from < 0 || to < 0 || from >= slots.length || to >= slots.length || from === to) return slots;
  const order = [...slots];
  const [moving] = order.splice(from, 1);
  order.splice(to, 0, moving);
  let end = 0;
  return order.map((slot, index) => {
    const gap =
      timeToMinutes(slots[index].scheduled_start) - (index ? timeToMinutes(slots[index - 1].scheduled_end) : 0);
    const placed = place(slot, end + gap, durationOf(slot));
    end = timeToMinutes(placed.scheduled_end);
    return placed;
  });
}
