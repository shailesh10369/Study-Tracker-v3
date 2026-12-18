import { CalculationSheet } from '@/components/subjects/CalculationSheet';
import { Moon, Sun, Orbit } from 'lucide-react';
import { useState } from 'react';
export default function Practice({ setup = false }: { setup?: boolean }) {
  const [light, setLight] = useState(false),
    [palette, setPalette] = useState('ocean');
  return (
    <div data-palette={palette} className={(light ? 'light' : 'dark') + ' min-h-dvh bg-bg text-ink'}>
      <main className="mx-auto max-w-5xl px-3 pb-12 sm:px-8">
        <header className="flex flex-wrap items-center gap-2 py-5 sm:py-7">
          <div className="mr-auto flex items-center gap-2 text-lg font-semibold tracking-tight">
            <Orbit className="text-accent" /> Study Tracker
          </div>
          <select
            className="lab-control capitalize"
            aria-label="Palette"
            value={palette}
            onChange={(e) => setPalette(e.target.value)}
          >
            {['ocean', 'forest', 'ember', 'rose', 'mono'].map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button className="lab-control" aria-label="Toggle theme" onClick={() => setLight(!light)}>
            {light ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </header>
        <CalculationSheet id="local-practice" />
        <footer className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-muted">
          Practice mode · History and starred formulas stay in this browser.
          {setup && (
            <a href="#/setup" className="text-accent">
              Set up full tracker →
            </a>
          )}
        </footer>
      </main>
    </div>
  );
}
