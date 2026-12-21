import { AnimatePresence, motion } from 'motion/react';
import { useSearchParams } from 'react-router-dom';
import { isValidDateKey } from '@/lib/date-utils';
import { DayPlanner } from '@/components/study-plan/DayPlanner';
import { PillTabs } from '@/components/ui/pill-tabs';
import { TimetableManager } from '@/components/study-plan/TimetableManager';
import { SubjectsPanel } from '@/components/study-plan/SubjectsPanel';
import { PendingRevisionPanel } from '@/components/study-plan/PendingRevisionPanel';

type PlanTab = 'today' | 'timetable' | 'calendar' | 'subjects' | 'pending';

const TABS: { value: PlanTab; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'timetable', label: 'Weekly' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'subjects', label: 'Subjects' },
  { value: 'pending', label: 'Pending & revision' },
];

export default function StudyPlan() {
  const [params, setParams] = useSearchParams();
  const date = params.get('date') ?? '';
  const requested = params.get('tab');
  const tab: PlanTab = TABS.find((item) => item.value === requested)?.value ?? 'today';

  const setTab = (next: PlanTab) => {
    setParams(next === 'today' ? {} : { tab: next }, { replace: true });
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="flex flex-col gap-3 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-faint">Your routine</p>
          <h1 className="mt-1 text-[22px] font-semibold tracking-[-0.03em] text-ink sm:text-[26px]">
            Study Plan
          </h1>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Edit one date or use Weekly to create and switch templates.
          </p>
        </div>
        <PillTabs
          options={TABS.map((t) => ({ value: t.value, label: t.label }))}
          value={tab}
          onChange={setTab}
          layoutId="study-plan-tab"
          ariaLabel="Study plan sections"
          className="flex-wrap self-start xl:self-auto"
        />
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4, transition: { duration: 0.1 } }}
          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        >
          {(tab === 'today' || tab === 'calendar') && <DayPlanner calendar={tab === 'calendar'} />}
          {tab === 'timetable' ? (
            <TimetableManager initialDate={isValidDateKey(date) ? date : undefined} />
          ) : null}
          {tab === 'subjects' ? <SubjectsPanel /> : null}
          {tab === 'pending' ? <PendingRevisionPanel /> : null}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
