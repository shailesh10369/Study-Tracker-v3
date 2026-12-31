import ShinyText from '@/components/ui/ShinyText';
import { RacingTrack } from '@/components/subjects/RacingTrack';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Gamepad2, History, PlaneTakeoff, ArrowUpRight } from 'lucide-react';
import { Drill } from '@/components/subjects/Drill';
import { initialConfig, readRounds } from '@/features/subjects/drill';
import { useAuth } from '@/features/auth/useAuth';
import '@/components/subjects/calculation.css';
export default function Games() {
  const id = useAuth().user!.id;
  const [rows, set] = useState(() => readRounds(id));
  const [playing, play] = useState(false);
  return (
    <section className="games-page math-lab">
      {!playing && (
        <div className="games-intro flex items-center gap-3 flex-wrap">
          <RacingTrack />
          <div className="flex-1">
            <p className="inline-flex items-center gap-2 text-accent">
              <Gamepad2 size={18} /> MATHS ARCADE
            </p>
            <h2>
              <ShinyText text="Games" />
            </h2>
            <span className="boost-hint">Move to steer · Hold to boost</span>
          </div>
          <Link className="lab-control" to="/subjects/maths-calculation?tool=History">
            <History size={16} /> History
          </Link>
        </div>
      )}
      {!playing && (
        <a className="sky-link" href={import.meta.env.BASE_URL + 'sky-strike.html?from=games'}>
          <span>
            <PlaneTakeoff size={23} />
          </span>
          <div>
            <strong>Sky Strike</strong>
            <small>Fighter survival · 3 lives · Keyboard</small>
          </div>
          <ArrowUpRight size={20} />
        </a>
      )}
      <div className="math-panel">
        <Drill
          id={id}
          initial={{ ...initialConfig(id), game: 'Crystal rush', seconds: 60 }}
          rows={rows}
          visible
          onSave={() => set(readRounds(id))}
          onRunning={play}
        />
      </div>
    </section>
  );
}
