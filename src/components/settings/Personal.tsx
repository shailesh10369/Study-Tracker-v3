import { Picker } from '@/components/ui/Picker';
import { Switch } from '@/components/ui/switch';
import { useEffect, useState } from 'react';
import { useAuth } from '@/features/auth/useAuth';
import { usePreferences, exams, type Preferences } from '@/features/records/usePreferences';
import { modes } from '@/features/subjects/drill';
import { useEntries } from '@/features/records/useStudyRecords';
import { resolve } from '@/features/records/store';
import { importPractice, legacyPractice } from '@/features/records/practiceSync';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/useToast';
import { useSync } from '@/features/sync/useSync';

const toggles = {
  compact: 'Compact layout',
  weekend: 'Weekend mock suggestions',
  sound: 'Notification sound',
  lead: 'Before sessions',
  atStart: 'Session start',
  atEnd: 'Before session ends',
  timerAlert: 'Timer completion',
  breakAlert: 'Break completion',
  pending: 'Pending work',
  revision: 'Daily revision',
  mock: 'Weekend mock',
};
export function Personal() {
  const id = useAuth().user!.id;
  const { prefs, save } = usePreferences(id);
  const [saving, busy] = useState(false);
  const [form, set] = useState<Preferences>(prefs);
  const [intervals, setIntervals] = useState(prefs.intervals.join(', '));
  const { toast } = useToast();
  const setField = (k: keyof Preferences, value: unknown) => set((previous) => ({ ...previous, [k]: value }));
  function input(k: keyof Preferences, name: string, type = 'number', min = 1, max = 1440) {
    if (type === 'time')
      return (
        <label className="block min-w-0">
          <span className="label">{name}</span>
          <Picker
            required
            type="time"
            className="field"
            value={String(form[k])}
            onChange={(e) => setField(k, e.target.value)}
          />
        </label>
      );
    return (
      <label className="block min-w-0">
        <span className="label">{name}</span>
        <input
          required
          className="field"
          type={type}
          min={type === 'number' ? min : undefined}
          max={type === 'number' ? max : undefined}
          value={String(form[k] || '')}
          onChange={(e) => setField(k, type === 'number' ? Number(e.target.value) : e.target.value)}
        />
      </label>
    );
  }
  function select(k: keyof Preferences, name: string, options: readonly (string | number)[]) {
    return (
      <label className="block min-w-0">
        <span className="label">{name}</span>
        <select
          className="field"
          value={String(form[k])}
          onChange={(e) => setField(k, typeof form[k] === 'number' ? Number(e.target.value) : e.target.value)}
        >
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt || 'Unlimited'}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <form
      className="space-y-4 text-[13px]"
      onSubmit={async (e) => {
        e.preventDefault();
        const days = intervals.split(',').map(Number);
        if (
          days.some((n, i) => !Number.isInteger(n) || n < 1 || n > 365 || (i > 0 && days[i - 1] >= n)) ||
          form.start >= form.end
        ) {
          toast({
            variant: 'warning',
            title: 'Check your library hours and increasing review intervals (1–365 days).',
          });
          return;
        }
        try {
          busy(true);
          await save({ ...form, weeklyTopics: prefs.weeklyTopics, intervals: days });
          toast({ variant: 'success', title: 'Study preferences saved' });
        } catch {
          toast({ variant: 'error', title: 'Unable to save. Check available device storage.' });
        } finally {
          busy(false);
        }
      }}
    >
      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3 sm:grid-cols-3">
        {input('goal', 'Goal · min per day')}
        {input('target', 'Calculations per day', 'number', 1, 10000)}
        {input('score', 'Mock target %', 'number', 1, 100)}
        {input('start', 'Library start', 'time')}
        {input('end', 'Library end', 'time')}
        <label>
          <span className="label">Review days</span>
          <input className="field" value={intervals} onChange={(e) => setIntervals(e.target.value)} />
        </label>
        {select('mode', 'Drill type', modes)}
        {select('seconds', 'Drill seconds', [0, 30, 60, 120, 300])}
        {select('motion', 'Motion', ['Full', 'Reduced', 'Off'])}
        {select('font', 'Text size · px', [16, 17, 18, 19])}
        <label>
          <span className="label">Desktop sidebar</span>
          <select
            className="field"
            defaultValue={localStorage.getItem('bankprep.sidebar.collapsed') ?? '0'}
            onChange={(e) => {
              localStorage.setItem('bankprep.sidebar.collapsed', e.target.value);
              window.dispatchEvent(new Event('sidebar-change'));
            }}
          >
            <option value="0">Expanded</option>
            <option value="1">Collapsed</option>
          </select>
        </label>
        <label>
          <span className="label">Profile photo</span>
          <input
            aria-label="Choose profile photo"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="w-full text-xs"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 300000) {
                toast({ title: 'Choose a JPG, PNG or WebP up to 300 KB.', variant: 'warning' });
                return;
              }
              const reader = new FileReader();
              reader.onload = () => setField('image', reader.result);
              reader.readAsDataURL(file);
            }}
          />
        </label>
      </div>
      {form.image && (
        <button type="button" className="text-accent" onClick={() => setField('image', '')}>
          Remove profile photo
        </button>
      )}
      <h3 className="font-semibold">Target exams and optional dates</h3>
      <div className="grid gap-2 sm:grid-cols-2">
        {exams.map((exam) => (
          <div key={exam} className="exam-row">
            <label className="flex flex-1 cursor-pointer items-center gap-3 self-stretch">
              <input
                type="checkbox"
                checked={form.exams.includes(exam)}
                onChange={(e) =>
                  setField(
                    'exams',
                    e.target.checked ? [...form.exams, exam] : form.exams.filter((x) => x !== exam),
                  )
                }
              />
              {exam}
            </label>
            {form.exams.includes(exam) && (
              <Picker
                compact
                showDate
                type="date"
                className="field min-w-0"
                aria-label={exam + ' date'}
                value={form.dates[exam] ?? ''}
                onChange={(e) => setField('dates', { ...form.dates, [exam]: e.target.value })}
              />
            )}
          </div>
        ))}
      </div>
      <h3 className="font-semibold">Display and reminders</h3>
      <div className="grid sm:grid-cols-2 gap-2 setting-options">
        {(Object.keys(toggles) as (keyof typeof toggles)[]).map((k) => (
          <label key={k} className="flex min-h-9 items-center gap-2">
            <Switch ariaLabel={toggles[k]} checked={form[k]} onCheckedChange={(v) => setField(k, v)} />
            {toggles[k]}
          </label>
        ))}
        {input('quietStart', 'Quiet from', 'time')}
        {input('quietEnd', 'Quiet until', 'time')}
      </div>
      <p className="text-xs text-muted">
        Turn on notifications in Preferences. Keep Study Tracker open for reminders. A background tab may be
        delayed or suspended by the browser.
      </p>
      <div className="border-t border-line pt-4">
        <Button loading={saving} type="submit">
          Save study preferences
        </Button>
      </div>
    </form>
  );
}

export function Storage() {
  const { user, configured } = useAuth(),
    id = user!.id;
  const sync = useSync();
  const { data } = useEntries(id);
  const [size, setSize] = useState('');
  const { toast } = useToast();
  const practice = legacyPractice(id);
  useEffect(() => {
    void navigator.storage
      ?.estimate()
      .then((s) => setSize(((s.usage ?? 0) / 1048576).toFixed(1) + ' MB used by this site'));
  }, []);
  return (
    <div className="mb-4 space-y-3 rounded-xl border border-line p-4 text-sm">
      <p>
        {configured
          ? sync.failedCount
            ? 'Sync failed'
            : sync.pendingCount
              ? sync.pendingCount + ' pending'
              : sync.status
          : 'On this device'}{' '}
        · {size}
      </p>
      {data
        ?.filter((row) => row.conflict)
        .map((row) => (
          <div key={row.kind + row.key}>
            <p>
              Conflicting changes to {row.kind} · {String((row.payload as { title?: string })?.title || row.key)}
            </p>
            {[true, false].map((keep) => (
              <button
                type="button"
                className="lab-control"
                key={String(keep)}
                onClick={() => {
                  if (confirm('Keep the ' + (keep ? 'device' : 'account') + ' version of this record?'))
                    void resolve(row, keep).catch(() =>
                      toast({ variant: 'error', title: 'Reconnect to resolve this change.' }),
                    );
                }}
              >
                {keep ? 'Keep device' : 'Keep account'}
              </button>
            ))}
          </div>
        ))}
      <p className="text-xs text-muted">
        Local maths practice on this device includes {practice.rounds.length} rounds and {practice.stars.length}{' '}
        starred formulas. Imports skip matching rounds and merge stars.
      </p>
      <Button
        variant="secondary"
        size="sm"
        disabled={!practice.rounds.length && !practice.stars.length}
        onClick={async () => {
          if (
            !confirm(
              'Merge the practice history and stars from this browser into ' +
                (configured ? user!.email : 'your local profile') +
                '?',
            )
          )
            return;
          try {
            await importPractice(id);
            toast({ variant: 'success', title: 'Practice merged' });
          } catch {
            toast({ variant: 'error', title: 'Practice could not be imported' });
          }
        }}
      >
        Import local practice
      </Button>
    </div>
  );
}
