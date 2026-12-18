import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { BarChart3, CalendarCheck2, ShieldCheck, Sparkles, Timer } from 'lucide-react';
import { Brand } from '@/components/layout/Brand';
import { ThemeToggle } from '@/components/layout/ThemeToggle';

const HIGHLIGHTS = [
  {
    icon: CalendarCheck2,
    title: 'Your day, already laid out',
    text: 'Weekday and weekend timetables become daily plans automatically. Yesterday stays untouched.',
  },
  {
    icon: Timer,
    title: 'Real time, honestly counted',
    text: 'A timestamp-based focus timer adds actual minutes. Scheduled duration is never treated as study time.',
  },
  {
    icon: BarChart3,
    title: 'Mocks that tell you what to fix',
    text: 'Section accuracy, attempt rate, skipped questions and normalized score trends from your own entries.',
  },
  {
    icon: ShieldCheck,
    title: 'Your data, your account',
    text: 'Supabase Auth and row-level security keep every account separate, with offline task queuing when the network drops.',
  },
];

function AuthVisual() {
  return (
    <aside className="relative hidden min-h-[620px] overflow-hidden rounded-3xl border border-line bg-surface p-8 shadow-card lg:flex lg:flex-col">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-accent/[0.14] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-info/[0.08] blur-3xl" />
      <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:linear-gradient(rgb(var(--line)/0.55)_1px,transparent_1px),linear-gradient(90deg,rgb(var(--line)/0.55)_1px,transparent_1px)] [background-size:44px_44px] [mask-image:radial-gradient(ellipse_at_top,black,transparent_72%)]" />

      <div className="relative">
        <Brand />
      </div>

      <div className="relative mt-12 max-w-[520px]">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-2.5 py-1 text-[11px] font-medium text-accent">
          <Sparkles className="h-3 w-3" /> SBI · IBPS · RRB PO & Clerk
        </span>
        <h1 className="mt-4 text-[34px] font-semibold leading-[1.12] tracking-[-0.04em] text-ink">
          A calmer way to sit
          <br />
          for banking exams.
        </h1>
        <p className="mt-3 max-w-md text-[13.5px] leading-relaxed text-muted">
          One focused page for today&apos;s plan, one place for your mocks, and progress built only from what you
          actually recorded. No streak guilt, no auto-completed sessions.
        </p>
      </div>

      <ul className="relative mt-9 space-y-4">
        {HIGHLIGHTS.map((item, index) => (
          <motion.li
            key={item.title}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.08 * index, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-start gap-3"
          >
            <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border border-line bg-surface-2/80 text-accent">
              <item.icon className="h-4 w-4" strokeWidth={1.9} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-ink">{item.title}</span>
              <span className="mt-0.5 block max-w-[430px] text-[11.5px] leading-relaxed text-muted">
                {item.text}
              </span>
            </span>
          </motion.li>
        ))}
      </ul>

      <div className="relative mt-auto pt-10">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-surface-2/55 px-4 py-3 backdrop-blur-sm">
          <div>
            <p className="text-[11px] font-medium text-muted">Built for consistency</p>
            <p className="mt-0.5 text-[12.5px] font-semibold text-ink">Daily plan → real study → honest review</p>
          </div>
          <div className="flex shrink-0 gap-1.5">
            <span className="h-9 w-2 rounded-full bg-accent/80" />
            <span className="h-9 w-2 rounded-full bg-accent/50" />
            <span className="h-9 w-2 rounded-full bg-accent/25" />
            <span className="h-9 w-2 rounded-full bg-surface-3" />
          </div>
        </div>
      </div>
    </aside>
  );
}

export function AuthPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-dvh w-full">
      <div className="fixed right-4 top-4 z-30">
        <ThemeToggle />
      </div>
      <div className="mx-auto grid min-h-dvh w-full max-w-6xl items-stretch gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,1.05fr)_440px] lg:p-8">
        <AuthVisual />
        <main className="flex min-w-0 items-center justify-center lg:py-6">
          <div className="w-full max-w-[440px]">
            <div className="mb-5 lg:hidden">
              <Brand />
            </div>
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="surface-card p-5 sm:p-6"
            >
              {children}
            </motion.div>
          </div>
        </main>
      </div>
    </div>
  );
}
