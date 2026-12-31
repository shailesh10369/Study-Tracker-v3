import { touchLayout } from '@/components/ui/touchFocus';
import { useState } from 'react';
import { Layers3, Copy, Plus, Check, Pencil, Undo2, ListFilter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { AnimatedPopover } from '@/components/ui/animated-popover';
import { HoldConfirm } from '@/components/ui/HoldConfirm';
import { useToast } from '@/components/ui/useToast';
import { manageWeek, type WeekAction } from '@/lib/database';
import { formatDuration } from '@/lib/date-utils';
import type { TimetableTemplateWithItems as Day } from '@/types/database.types';

export function WeekPicker({
  all,
  name,
  select,
  refresh,
}: {
  all: Day[];
  name: string;
  select: (s: string) => void;
  refresh: () => Promise<void>;
}) {
  const { toast } = useToast();
  const [modal, setModal] = useState<WeekAction>();
  const [menu, openMenu] = useState(false);
  const [working, setWorking] = useState(false);
  const [title, setTitle] = useState('');
  const [issue, setIssue] = useState('');
  const list = all.filter((t) => t.day_of_week === 1);
  const current = list.find((t) => t.plan_name === name);
  const active = all.find((t) => t.is_active)?.plan_name ?? 'Bank exam';
  const archived = list.filter((t) => t.archived);
  const days = all.filter((t) => t.plan_name === name);
  const duration = days
    .flatMap((t) => t.items)
    .reduce((sum, item) => sum + (item.is_break ? 0 : item.planned_minutes), 0);
  const schedule = days.filter((t) => t.items.length).length;
  function show(type: WeekAction) {
    openMenu(false);
    setIssue('');
    setTitle(type === 'rename' ? name : type === 'clone' ? name.slice(0, 53) + ' copy' : '');
    setModal(type);
  }
  async function save(type: WeekAction, source = name) {
    if (working) return;
    if (
      ['new', 'clone', 'rename'].includes(type) &&
      (!title.trim() || list.some((t) => t.plan_name.toLowerCase() === title.trim().toLowerCase()))
    ) {
      setIssue('Choose a new, unique name. Archived names are reserved too.');
      return;
    }
    setWorking(true);
    try {
      const next = await manageWeek(type, source, title.trim());
      await refresh();
      select(type === 'archive' ? active : next);
      setModal(undefined);
      openMenu(false);
      toast({
        title: {
          new: 'Template created',
          clone: 'Independent copy created',
          activate: 'Default week changed',
          archive: 'Template archived',
          restore: 'Template restored',
          rename: 'Template renamed',
        }[type],
        variant: 'success',
      });
    } catch {
      const msg = 'Could not save. Check your connection and the study weeks migration, then refresh.';
      if (modal) setIssue(msg);
      else toast({ title: msg, variant: 'error' });
    } finally {
      setWorking(false);
    }
  }
  if (!current)
    return (
      <p className="text-sm text-warning">
        Install the study weeks migration to enable custom templates. The current week remains editable.
      </p>
    );
  return (
    <section className="surface-card week-picker mb-4 p-4 sm:p-5" aria-label="Template library">
      <div className="flex flex-wrap items-center gap-2">
        <span className="hidden sm:grid size-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Layers3 size={22} />
        </span>
        <label className="min-w-0 flex-1 basis-44">
          <span className="label">Weekly template</span>
          <select
            className="field font-semibold"
            aria-label="Weekly template"
            value={name}
            disabled={working}
            onChange={(e) => select(e.target.value)}
          >
            {list
              .filter((t) => !t.archived)
              .map((t) => (
                <option key={t.id} value={t.plan_name}>
                  {t.plan_name}
                  {t.plan_name === active && name !== active ? ' · Default' : ''}
                </option>
              ))}
          </select>
        </label>
        <div className="template-actions flex flex-wrap gap-2 self-end">
          <Button disabled={working} variant="secondary" onClick={() => show('clone')}>
            <Copy size={15} />
            Duplicate
          </Button>
          <Button disabled={working} onClick={() => show('new')}>
            <Plus size={16} />
            New template
          </Button>
          <AnimatedPopover
            open={menu}
            onOpenChange={openMenu}
            ariaLabel="Manage templates"
            className="w-60 space-y-2 p-3"
            trigger={
              <Button variant="secondary" aria-label="Manage templates">
                <ListFilter size={16} />
              </Button>
            }
          >
            <p className="break-words text-sm font-semibold">{name}</p>
            {name === 'Bank exam' ? (
              <p className="text-xs text-muted">
                Edit the original bank week below or duplicate it to keep a separate version.
              </p>
            ) : (
              <>
                <button className="lab-control w-full" disabled={working} onClick={() => show('rename')}>
                  <Pencil size={14} />
                  Rename
                </button>
                {active !== name ? (
                  <HoldConfirm action={() => void save('archive')} disabled={working} />
                ) : (
                  <p className="text-xs text-muted">Choose another default before archiving.</p>
                )}
              </>
            )}
            {!!archived.length && <p className="label">Archived</p>}
            {archived.map((t) => (
              <button
                key={t.id}
                className="lab-control w-full"
                disabled={working}
                onClick={() => void save('restore', t.plan_name)}
              >
                <Undo2 size={14} />
                Restore <span className="truncate">{t.plan_name}</span>
              </button>
            ))}
          </AnimatedPopover>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted">
        <span>
          {schedule} scheduled {schedule === 1 ? 'day' : 'days'} · {formatDuration(duration)} study / week
        </span>
        {active === name ? (
          <span className="flex items-center gap-1 text-success">
            <Check size={15} />
            Default for new dates
          </span>
        ) : (
          <>
            <span className="min-w-0 break-words">Default week · {active}</span>
            <Button
              size="sm"
              className="sm:ml-auto"
              disabled={working || !duration}
              onClick={() => show('activate')}
            >
              Make default
            </Button>
          </>
        )}
      </div>
      {!duration && (
        <p className="mt-2 text-xs text-accent">Choose a day and add a study activity to get started.</p>
      )}
      <Dialog
        open={!!modal}
        onOpenChange={(o) => {
          if (!o && !working) setModal(undefined);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {modal === 'activate'
                ? 'Change default week?'
                : modal === 'new'
                  ? 'Create a weekly template'
                  : modal === 'clone'
                    ? 'Duplicate this week'
                    : 'Rename template'}
            </DialogTitle>
            <DialogDescription>
              {modal === 'activate'
                ? name +
                  ' will be used for newly generated dates. Existing schedules and history stay intact. Use the one-day override for today.'
                : modal === 'new'
                  ? 'Start with seven blank days. Add any subject, activity or break.'
                  : modal === 'clone'
                    ? 'All seven days will be copied. Your original week stays independent.'
                    : 'Give this week a unique name.'}
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (modal) void save(modal);
            }}
          >
            {modal !== 'activate' && (
              <label className="block">
                <span className="label">Template name</span>
                <input
                  autoFocus={!touchLayout()}
                  required
                  maxLength={60}
                  placeholder="e.g. Semester 2 · Physics"
                  className="field"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setIssue('');
                  }}
                />
              </label>
            )}
            {issue && (
              <p role="alert" className="text-sm text-danger">
                {issue}
              </p>
            )}
            <DialogFooter>
              <Button variant="ghost" disabled={working} onClick={() => setModal(undefined)}>
                Cancel
              </Button>
              <Button type="submit" loading={working}>
                {modal === 'activate'
                  ? 'Use this week'
                  : modal === 'rename'
                    ? 'Save name'
                    : modal === 'new'
                      ? 'Create template'
                      : 'Create copy'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
