import GradientText from '@/components/ui/GradientText';
import { useTheme } from '@/features/theme/useTheme';
import { Picker } from '@/components/ui/Picker';
import { ChevronLeft, ChevronRight, Flame, Clock3 } from 'lucide-react';
import { useProfile, useStudyStreak } from '@/hooks/useStudyData';
import { addDaysKey, formatLongDate, getGreeting, getTodayKey, relativeDayLabel } from '@/lib/date-utils';
export function DayHeader({
  dateKey,
  onChangeDate,
  onToday,
}: {
  dateKey: string;
  onChangeDate: (day: string) => void;
  onToday: () => void;
  isRestDay: boolean;
}) {
  const { data } = useProfile();
  const { data: streak } = useStudyStreak();
  const today = dateKey === getTodayKey();
  const { resolved } = useTheme();
  const name = data?.display_name?.trim().split(' ')[0];
  return (
    <div className="day-head">
      <div className="min-w-0">
        <h1 className="truncate text-[clamp(1.3rem,2.3vw,1.8rem)] font-semibold leading-tight tracking-[-.035em]">
          {today ? (
            <>
              {getGreeting()}
              {name && (
                <>
                  ,{' '}
                  <GradientText
                    className="welcome-name"
                    colors={
                      resolved === 'dark'
                        ? ['#86dfff', '#c6baff', '#67f0d5']
                        : ['#005ca1', '#7542c4', '#006b68']
                    }
                    animationSpeed={4}
                    glow={0.15}
                    followPointer
                  >
                    {name}
                  </GradientText>
                </>
              )}
            </>
          ) : (
            (relativeDayLabel(dateKey) ?? 'Study schedule')
          )}
        </h1>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
          <span>{formatLongDate(dateKey)}</span>
          {today && (
            <span className="inline-flex items-center gap-1.5">
              <Clock3 size={13} />
              {new Date().toLocaleTimeString('en-US', {
                timeZone: 'Asia/Kolkata',
                hour: 'numeric',
                minute: '2-digit',
              })}{' '}
              IST
            </span>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3">
        {streak && (
          <span className="bp-streak">
            <Flame size={16} fill="currentColor" />
            {streak.current} day streak
          </span>
        )}
        <div className="day-pick">
          <button onClick={() => onChangeDate(addDaysKey(dateKey, -1))} aria-label="Previous day">
            <ChevronLeft size={16} />
          </button>
          <button onClick={onToday}>{today ? 'Today' : 'Go to today'}</button>
          <Picker
            compact
            type="date"
            value={dateKey}
            aria-label="Choose date"
            onChange={(e) => e.target.value && onChangeDate(e.target.value)}
          />
          <button onClick={() => onChangeDate(addDaysKey(dateKey, 1))} aria-label="Next day">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
