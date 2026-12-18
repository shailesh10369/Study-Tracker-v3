import { useState } from 'react';
import { TimetableManager } from '@/components/study-plan/TimetableManager';
import { SubjectsPanel } from '@/components/study-plan/SubjectsPanel';
import { DayPlanner } from '@/components/study-plan/DayPlanner';
import { PillTabs } from '@/components/ui/pill-tabs';
import { usePreferences } from '@/features/records/usePreferences';
import { useAuth } from '@/features/auth/useAuth';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/useToast';
import { Picker } from '@/components/ui/Picker';

export function ScheduleSettings() {
  const [pane, set] = useState('Week');
  const { prefs, save } = usePreferences(useAuth().user!.id);
  const [start, setStart] = useState(prefs.start),
    [end, setEnd] = useState(prefs.end),
    [goal, setGoal] = useState(String(prefs.goal));
  const [saving, busy] = useState(false);
  const { toast } = useToast();
  return (
    <div className="space-y-4 min-w-0">
      <PillTabs
        layoutId="schedule-tab"
        options={['Week', 'Day', 'Calendar', 'Subjects', 'Study hours'].map((value) => ({ value, label: value }))}
        value={pane}
        onChange={set}
      />
      <div key={pane} className="settings-view">
        {pane === 'Week' ? (
          <TimetableManager />
        ) : pane === 'Subjects' ? (
          <SubjectsPanel />
        ) : pane === 'Study hours' ? (
          <form
            className="surface-card p-5 space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (start >= end) return toast({ variant: 'warning', title: 'Choose an end time after the start.' });
              busy(true);
              try {
                await save({ ...prefs, start, end, goal: Number(goal) });
                toast({ title: 'Study hours saved', variant: 'success' });
              } catch {
                toast({ title: 'Unable to save study hours', variant: 'error' });
              } finally {
                busy(false);
              }
            }}
          >
            <h3 className="font-bold">Daily study window</h3>
            <p className="text-sm text-muted">
              Set your preferred hours and daily target. Edit individual activities in Week, or change a specific
              date in Day.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label>
                Study starts
                <Picker
                  className="field"
                  type="time"
                  value={start}
                  required
                  onChange={(e) => setStart(e.target.value)}
                />
              </label>
              <label>
                Study ends
                <Picker
                  className="field"
                  type="time"
                  value={end}
                  required
                  onChange={(e) => setEnd(e.target.value)}
                />
              </label>
              <label>
                Daily goal in minutes
                <input
                  className="field"
                  type="number"
                  min="1"
                  max="1440"
                  required
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                />
              </label>
            </div>
            <Button loading={saving} type="submit">
              Save study hours
            </Button>
          </form>
        ) : (
          <DayPlanner calendar={pane === 'Calendar'} />
        )}
      </div>
    </div>
  );
}
