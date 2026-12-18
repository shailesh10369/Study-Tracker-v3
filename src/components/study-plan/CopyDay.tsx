import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/useToast';
import { copyStudyDay } from '@/lib/database';
import type { TimetableTemplateWithItems as Day } from '@/types/database.types';

export function CopyDay({ source, days, refresh }: { source: Day; days: Day[]; refresh: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [selected, set] = useState<string[]>([]);
  const [busy, save] = useState(false);
  const { toast } = useToast();
  const empty = days.filter((d) => !d.items.length);
  if (!empty.length) return null;
  async function apply() {
    save(true);
    try {
      const count = await copyStudyDay(source.id, selected);
      await refresh();
      setOpen(false);
      toast({ title: 'Copied to ' + count + (count === 1 ? ' day' : ' days'), variant: 'success' });
    } catch {
      toast({ title: 'Copy failed. Refresh and choose empty days.', variant: 'error' });
    } finally {
      save(false);
    }
  }
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        onClick={() => {
          set([]);
          setOpen(true);
        }}
      >
        <Copy size={15} /> Copy day
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!busy) setOpen(o);
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Copy {source.name}</DialogTitle>
            <DialogDescription>
              Select empty days in {source.plan_name}. Each copy can be edited independently.
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2">
            {empty.map((d) => (
              <label key={d.id} className="flex items-center gap-2 rounded-xl border border-line p-3 text-xs">
                <input
                  type="checkbox"
                  checked={selected.includes(d.id)}
                  onChange={(e) =>
                    set(e.target.checked ? [...selected, d.id] : selected.filter((id) => id !== d.id))
                  }
                />
                {d.name}
              </label>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button disabled={!selected.length} loading={busy} onClick={() => void apply()}>
              Copy to selected days
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
