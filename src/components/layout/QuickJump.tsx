import { touchLayout } from '@/components/ui/touchFocus';
import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Zap, Sigma, History, ArrowUpRight } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { NAV_ITEMS } from './navItems';

const entries = [
  { label: 'Weekly templates', icon: History, to: '/study-plan?tab=timetable' },
  { label: 'Arcade games', icon: Zap, to: '/games' },
  { label: 'Speed drill', icon: Zap, to: '/subjects/maths-calculation?tool=Speed+drill' },
  { label: 'Formula book', icon: Sigma, to: '/subjects/maths-calculation?tool=Formulas' },
  { label: 'Drill history', icon: History, to: '/subjects/maths-calculation?tool=History' },
  ...NAV_ITEMS,
];
export function QuickJump() {
  const [open, setOpen] = useState(false),
    [q, setQ] = useState(''),
    [index, setIndex] = useState(0);
  const go = useNavigate();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
        setQ('');
        setIndex(0);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const found = entries.filter((e) => e.label.toLowerCase().includes(q.toLowerCase().trim()));
  function jump(to: string) {
    setOpen(false);
    go(to);
    window.scrollTo(0, 0);
  }
  return (
    <>
      <button
        className="lab-control search-expand !p-2"
        aria-expanded={open}
        aria-label="Quick navigation"
        onClick={() => {
          setOpen(true);
          setQ('');
          setIndex(0);
        }}
      >
        <Search size={15} />
        <span className="hidden lg:inline">Search</span>
        <kbd className="hidden ml-10 rounded border border-line px-1.5 text-[11px] text-muted lg:inline">
          Ctrl K
        </kbd>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="!gap-2">
          <DialogTitle>Jump to</DialogTitle>
          <DialogDescription>Search subjects, tools and pages</DialogDescription>
          <input
            className="lab-control w-full"
            autoFocus={!touchLayout()}
            placeholder="Search Study Tracker"
            aria-label="Search Study Tracker"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIndex(0);
            }}
            onKeyDown={(e) => {
              if (!found.length) return;
              if (e.key === 'Enter') jump(found[index].to);
              if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
                e.preventDefault();
                const n = (index + (e.key === 'ArrowUp' ? -1 : 1) + found.length) % found.length;
                setIndex(n);
                document.getElementById('jump-' + n)?.scrollIntoView({ block: 'nearest' });
              }
            }}
          />
          <div className="max-h-[52vh] overflow-auto">
            {found.map(({ label, to, icon: Icon }, i) => (
              <button
                key={to}
                id={'jump-' + i}
                className={
                  'flex w-full items-center gap-3 rounded-lg p-3 text-sm hover:bg-surface-2 ' +
                  (index === i ? 'bg-accent/10 text-accent' : 'text-muted')
                }
                onClick={() => jump(to)}
              >
                <Icon size={16} />
                {label}
                <ArrowUpRight size={14} className="ml-auto" />
              </button>
            ))}
            {!found.length && <p className="py-4 text-sm text-muted">No matching pages</p>}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
