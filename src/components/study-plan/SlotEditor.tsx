import { useMemo, useState } from 'react';
import { Picker } from '@/components/ui/Picker';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { schedule, toSlot, type Slot } from '@/features/study-plan/schedule';
import { formatLongDate, formatTime12h, minutesToTime, timeToMinutes } from '@/lib/date-utils';
import { toAppError } from '@/lib/errors';
import type { Subject, Task } from '@/types/database.types';

export interface Draft {
  slot: Slot;
  minutes: string;
  snapshot: Task[];
}

export function SlotEditor({
  draft,
  subjects,
  date,
  saving,
  close,
  submit,
}: {
  draft: Draft;
  subjects: Subject[];
  date: string;
  saving: boolean;
  close: () => void;
  submit: (slots: Slot[], snapshot: Task[]) => Promise<void>;
}) {
  const [slot, setSlot] = useState(draft.slot);
  const [minutes, setMinutes] = useState(draft.minutes);
  const [adjust, setAdjust] = useState(false);
  const [error, setError] = useState('');
  const preview = useMemo(() => {
    try {
      const entries = schedule(draft.snapshot.map(toSlot), slot, Number(minutes), adjust);
      const shifted = entries.filter(
        (s) =>
          s.id !== slot.id &&
          draft.snapshot.find((t) => t.id === s.id)?.scheduled_start.slice(0, 5) !== s.scheduled_start,
      );
      return { entries, shifted };
    } catch (e) {
      return { error: toAppError(e).userMessage };
    }
  }, [draft.snapshot, slot, minutes, adjust]);
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{slot.id ? 'Edit activity' : 'Add activity'}</DialogTitle>
          <DialogDescription>{formatLongDate(date)} only. Weekly templates stay unchanged.</DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!preview.entries) return;
            void submit(preview.entries, draft.snapshot).catch((e) => setError(toAppError(e).userMessage));
          }}
        >
          <label>
            <span className="label">Activity name</span>
            <input
              required
              maxLength={160}
              className="field"
              value={slot.activity_name}
              onChange={(event) => setSlot({ ...slot, activity_name: event.target.value })}
            />
          </label>
          <label>
            <span className="label">Subject</span>
            <select
              className="field"
              value={slot.is_break ? 'break' : (slot.subject_id ?? '')}
              onChange={(event) =>
                setSlot({
                  ...slot,
                  is_break: event.target.value === 'break',
                  subject_id: event.target.value === 'break' ? null : event.target.value || null,
                })
              }
            >
              <option value="">General study</option>
              <option value="break">Break</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="min-w-0">
              <span className="label">Start time</span>
              <Picker
                className="field min-w-0"
                type="time"
                required
                value={slot.scheduled_start}
                onChange={(event) => setSlot({ ...slot, scheduled_start: event.target.value })}
              />
            </label>
            <label>
              <span className="label">Duration (min)</span>
              <input
                className="field"
                type="number"
                min="1"
                max="1439"
                required
                inputMode="numeric"
                value={minutes}
                onChange={(event) => setMinutes(event.target.value)}
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-accent"
              checked={adjust}
              onChange={(e) => setAdjust(e.target.checked)}
            />
            Shift following activities to avoid overlap
          </label>
          {preview.error && slot.activity_name && (
            <p role="alert" className="text-sm text-warning">
              {preview.error}
            </p>
          )}
          {preview.entries && (
            <div className="space-y-1 text-xs text-muted">
              <p>
                Ends at {formatTime12h(minutesToTime(timeToMinutes(slot.scheduled_start) + Number(minutes)))}
              </p>
              {preview.shifted.map((s) => (
                <p key={s.id}>
                  {s.activity_name} moves to {formatTime12h(s.scheduled_start)}
                </p>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button disabled={saving} variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button disabled={!preview.entries} loading={saving} type="submit">
              Save activity
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
