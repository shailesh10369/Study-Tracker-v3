import { useGlide } from '@/components/ui/useGlide';
import { lazy, Suspense, useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BookOpen, ChartNoAxesCombined, Grid3X3, ListChecks, Zap } from 'lucide-react';
import { Waves } from '@/components/ui/Waves';
import {
  accuracy,
  defaults,
  initialConfig,
  readRounds,
  todayCount,
  type DrillConfig,
} from '@/features/subjects/drill';
import { Tables, Powers, Roots } from './RevisionTools';
import { Drill } from './Drill';
import { History } from './PracticeHistory';
import './calculation.css';

const SimplificationMock = lazy(() => import('./SimplificationMock'));
const MentalMaths = lazy(() => import('./MentalMaths'));
const FractionTools = lazy(() => import('./FractionTools'));
const FormulaBook = lazy(() => import('./FormulaBook').then((m) => ({ default: m.FormulaBook })));
const tabs = [
  'Tables',
  'Simplification',
  'Squares',
  'Cubes',
  'Roots',
  'Fractions & percentages',
  'Mental maths',
  'Formulas',
  'Speed drill',
  'History',
];
const icons = [Grid3X3, ListChecks, null, null, null, null, null, BookOpen, Zap, ChartNoAxesCombined];

export function CalculationSheet({ id, initial = 'Tables' }: { id: string; initial?: string }) {
  const [tab, setTab] = useState(
    () => tabs.find((t) => t.toLowerCase() === initial.toLowerCase()) ?? 'Tables',
  );
  const [setup, configure] = useState(() => ({
    key: 0,
    config: initialConfig(id),
  }));
  const [active, setActive] = useState(false);
  const [rows, setRows] = useState(() => readRounds(id));
  const [target, setTarget] = useState(() => defaults(id).target);
  useEffect(() => {
    const refresh = () => {
      setRows(readRounds(id));
      setTarget(defaults(id).target);
    };
    window.addEventListener('storage', refresh);
    window.addEventListener('bp-study-change', refresh);
    window.addEventListener('bp-study-restore', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('bp-study-change', refresh);
      window.removeEventListener('bp-study-restore', refresh);
    };
  }, [id]);
  function open(values: Partial<DrillConfig>) {
    if (!active)
      configure({
        key: setup.key + 1,
        config: { ...initialConfig(id), ...values },
      });
    setTab('Speed drill');
  }
  const visible = tab === 'Speed drill';
  const last = rows[0];
  const glide = useGlide<HTMLElement>(tab);
  return (
    <section aria-label="Calculation sheet" className="math-lab surface-card">
      <header className="lab-hero">
        <Waves />
        <div className="relative min-w-0">
          <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">Calculation sheet</h2>
          <p className="mt-1 text-sm text-muted">
            {last
              ? 'Last drill · ' +
                last.mode +
                ' · ' +
                last.right +
                ' correct · ' +
                accuracy(last) +
                ' accuracy'
              : 'Reference tables, shortcuts and timed practice'}
          </p>
        </div>
        {active && !visible ? (
          <button className="lab-action relative" onClick={() => setTab('Speed drill')}>
            <Zap size={15} /> Resume drill
          </button>
        ) : (
          target > 0 && (
            <div className="relative flex items-baseline gap-2 text-sm text-muted">
              Today{' '}
              <b className="font-mono text-lg text-ink">
                {todayCount(rows)}
                <span className="text-muted">/{target}</span>
              </b>
            </div>
          )
        )}
      </header>
      <nav ref={glide} data-glide-group="math" className="math-tabs" aria-label="Calculation tools">
        {tabs.map((t, i) => {
          const Icon = icons[i];
          return (
            <button
              key={t}
              className="lab-tab"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              onKeyDown={(e) => {
                if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
                e.preventDefault();
                const next = (i + (e.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
                (e.currentTarget.parentElement?.children[next] as HTMLElement)?.focus();
                setTab(tabs[next]);
              }}
            >
              {Icon && <Icon size={15} />}
              <span className="relative">{t}</span>
            </button>
          );
        })}
      </nav>
      <div hidden={!visible} className="math-panel">
        <Drill
          key={setup.key}
          id={id}
          initial={setup.config}
          onRunning={setActive}
          rows={rows}
          visible={visible}
          onSave={() => setRows(readRounds(id))}
        />
      </div>
      {!visible && (
        <motion.div
          key={tab}
          className="math-panel"
          initial={tab === 'Simplification' ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          <Suspense
            fallback={
              <p className="p-8 text-center text-sm text-muted" role="status">
                Loading {tab.toLowerCase()}…
              </p>
            }
          >
            {tab === 'Simplification' && <SimplificationMock id={id} />}
            {tab === 'Tables' && <Tables id={id} open={open} />}
            {(tab === 'Squares' || tab === 'Cubes') && <Powers id={id} category={tab} open={open} />}
            {tab === 'Roots' && <Roots open={open} />}
            {tab === 'Fractions & percentages' && <FractionTools />}
            {tab === 'Mental maths' && <MentalMaths />}
            {tab === 'Formulas' && <FormulaBook id={id} />}
            {tab === 'History' && <History rows={rows} open={open} />}
          </Suspense>
        </motion.div>
      )}
    </section>
  );
}
