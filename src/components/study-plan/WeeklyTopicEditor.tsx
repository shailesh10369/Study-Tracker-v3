import { useState } from 'react';
import { CalendarRange, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/useToast';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences } from '@/features/records/usePreferences';
import { topicGroup, weekdays, type WeeklyTopics } from '@/features/study-plan/weeklyTopics';
import { SUBJECT_SECTIONS } from '@/features/subjects/subjectSections';
import { useSubjectData } from '@/hooks/useStudyData';

export function WeeklyTopicEditor({ section }: { section?: string }) {
  const { prefs, save, isLoading } = usePreferences(useAuth().user?.id ?? '');
  const { data } = useSubjectData();
  const { toast } = useToast();
  const [drafts, setDrafts] = useState<WeeklyTopics | null>(null);
  const [selected, select] = useState('');
  const [saving, setSaving] = useState(false);
  const groups = [
    ...SUBJECT_SECTIONS.map((s) => ({
      key: s.slug,
      label: s.navLabel,
      defaults: s.rotation,
    })),
    ...(data?.subjects ?? [])
      .filter((s) => topicGroup(s).startsWith('custom-'))
      .map((s) => ({
        key: topicGroup(s),
        label: s.name,
        defaults: weekdays.map(() => ''),
      })),
  ];
  const group = groups.find((g) => g.key === selected) ?? groups[0];
  const values = drafts?.[group.key] ?? prefs.weeklyTopics[group.key] ?? group.defaults;
  const update = (topics: string[]) => setDrafts((previous) => ({ ...previous, [group.key]: topics }));

  async function submit() {
    if (saving || !drafts) return;
    const weeklyTopics = { ...prefs.weeklyTopics };
    for (const [key, draft] of Object.entries(drafts)) {
      const topics = draft.map((value) => value.trim());
      const defaults = groups.find((g) => g.key === key)?.defaults;
      if (topics.every((value, i) => value === defaults?.[i])) delete weeklyTopics[key];
      else weeklyTopics[key] = topics;
    }
    try {
      setSaving(true);
      await save({ ...prefs, weeklyTopics });
      setDrafts(null);
      toast({ variant: 'success', title: 'Weekly topics saved' });
    } catch {
      toast({
        variant: 'error',
        title: 'Could not save weekly topics',
        description: 'Check available device storage and try again.',
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        disabled={isLoading}
        onClick={() => {
          select(section ?? groups[0].key);
          setDrafts({});
        }}
      >
        <CalendarRange size={15} /> Edit weekly topics
      </Button>
      <Dialog
        open={drafts !== null}
        onOpenChange={(open) => {
          if (!open && !saving) setDrafts(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Weekly topics</DialogTitle>
            <DialogDescription>
              Set a repeating focus for each day across your timetables. Leave a day blank to skip it. Topics
              assigned to individual tasks stay unchanged.
            </DialogDescription>
          </DialogHeader>
          <form
            className="grid min-w-0 gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="min-w-0">
              <span className="label">Subject</span>
              <select className="field" value={group.key} onChange={(e) => select(e.target.value)}>
                {groups.map((g) => (
                  <option key={g.key} value={g.key}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid min-w-0 gap-2">
              {weekdays.map((day, i) => (
                <label
                  key={day}
                  className="grid min-w-0 grid-cols-[82px_1fr] items-center gap-2 text-xs font-medium text-muted"
                >
                  {day}
                  <input
                    className="field field-sm min-w-0"
                    value={values[i]}
                    placeholder="No focus"
                    maxLength={120}
                    onChange={(e) => update(values.map((value, j) => (i === j ? e.target.value : value)))}
                  />
                </label>
              ))}
            </div>
            <DialogFooter>
              <Button
                variant="ghost"
                className="mr-auto"
                disabled={saving}
                onClick={() => update(group.defaults)}
              >
                <RotateCcw size={14} /> Restore defaults
              </Button>
              <Button variant="secondary" disabled={saving} onClick={() => setDrafts(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving} disabled={!drafts || !Object.keys(drafts).length}>
                Save topics
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
