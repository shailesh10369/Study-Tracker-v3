import { getTodayKey } from '@/lib/date-utils';
import { useAuth } from '@/features/auth/useAuth';
import { readRounds, accuracy } from '@/features/subjects/drill';
import { Link } from 'react-router-dom';
import { Zap } from 'lucide-react';
export function RoundSummary({ start, end }: { start: string; end: string }) {
  const { user } = useAuth();
  const rows = readRounds(user?.id ?? '').filter((r) => {
    const day = getTodayKey(new Date(r.at));
    return day >= start && day <= end;
  });
  if (!rows.length) return null;
  const totals = rows.reduce(
    (sum, r) => ({
      right: sum.right + r.right,
      wrong: sum.wrong + r.wrong,
      skipped: sum.skipped + r.skipped,
      best: Math.max(sum.best, r.streak),
    }),
    { right: 0, wrong: 0, skipped: 0, best: 0 },
  );
  return (
    <Link
      to="/subjects/maths-calculation?tool=History"
      className="surface-card flex flex-wrap items-center gap-4 p-4 hover:border-accent/40"
    >
      <div className="mr-auto">
        <h2 className="flex items-center gap-2 font-semibold">
          <Zap size={16} className="text-accent" />
          Speed drills
        </h2>
        <p className="text-xs text-muted">{rows.length} recent rounds in this period</p>
      </div>
      {[
        ['Accuracy', accuracy(totals)],
        ['Correct', totals.right],
        ['Skipped', totals.skipped],
        ['Best streak', totals.best],
      ].map(([label, value]) => (
        <div key={label} className="text-xs text-muted">
          {label}
          <strong className="block text-lg text-ink">{value}</strong>
        </div>
      ))}
    </Link>
  );
}
