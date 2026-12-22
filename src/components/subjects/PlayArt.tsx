import { useState, useEffect, type CSSProperties } from 'react';
import { choicesFor, points } from '@/features/subjects/arcade';
import { type Question, type Answer } from '@/features/subjects/drill';
import { Check, X } from 'lucide-react';
export function Crystal() {
  return (
    <svg aria-hidden viewBox="0 0 120 130" className="crystal">
      <path fill="#473ab9" stroke="#b5fdff" strokeWidth="3" d="M6 47 29 15 90 15 114 47 60 118Z" />
      <path fill="#94fff8" d="M6 47 29 15 40 47Z" />
      <path fill="#fff" d="M29 15 40 47 60 15Z" />
      <path fill="#55c9ff" d="M60 15 40 47H80Z" />
      <path fill="#b1f3ff" d="M60 15 90 15 80 47Z" />
      <path fill="#6cf" d="M90 15 80 47H114Z" />
      <path fill="#5092ff" d="M6 47 40 47 60 118Z" />
      <path fill="#8163ea" d="M80 47 114 47 60 118Z" />
      <path fill="#19c8ff" d="M40 47H80L60 118Z" />
      <path fill="#fff" d="M27 3 30 23 47 26 30 29 27 47 24 29 7 26 24 23Z" />
    </svg>
  );
}
export function Robot() {
  return (
    <svg aria-hidden className="robot" viewBox="0 0 180 140">
      <path d="M90 34V11" stroke="#aeedfa" strokeWidth="6" />
      <circle className="beacon" cx="90" cy="10" r="8" fill="#ffec74" />
      <rect x="8" y="53" width="164" height="42" rx="14" fill="#5866d6" />
      <rect x="22" y="28" width="136" height="91" rx="32" fill="#8cbfff" />
      <rect x="22" y="23" width="136" height="88" rx="30" fill="#defaff" />
      <rect x="32" y="33" width="116" height="67" rx="25" fill="#131343" />
      <g fill="#5effd7">
        <rect x="54" y="50" width="15" height="26" rx="7" />
        <rect x="111" y="50" width="15" height="26" rx="7" />
      </g>
      <path d="M78 79 Q90 92 102 79" stroke="#5effd7" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path
        className="hover-engine"
        d="M58 129 H122"
        stroke="#49e6ff"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Scenery({ race }: { race: boolean }) {
  return (
    <div className={race ? 'speed-gates' : 'meteor-lane'} aria-hidden>
      {Array.from({ length: race ? 12 : 22 }, (_, i) => (
        <i
          key={i}
          style={
            {
              '--i': i,
              '--side': i % 2 ? 1 : -1,
              '--offset': ((i * 127) % 98) + '%',
              animationDelay: -(i % 2 === 1 && race ? i - 1 : i) * (race ? 0.125 : 0.47) + 's',
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
type Props = {
  q: Question;
  circuit: boolean;
  active: boolean;
  choose: (v: string, ok: boolean) => void;
  skip: () => void;
  right: number;
  best: number;
  streak: number;
  last?: Answer;
};
export function TapArena({ q, circuit, active, choose, skip, right, best, streak, last }: Props) {
  const [{ values, correct, proposal }] = useState(() => choicesFor(q));
  function decide(i: number) {
    if (circuit)
      choose((i === 0 ? 'Accepted ' : 'Rejected ') + proposal, (i === 0) === (proposal === correct));
    else choose(String(values[i]), values[i] === correct);
  }
  useEffect(() => {
    if (!active) return;
    function key(e: KeyboardEvent) {
      if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      if (/^[1-4]$/.test(e.key) && (!circuit || Number(e.key) <= 2)) {
        e.preventDefault();
        decide(+e.key - 1);
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return (
    <div className={'tap-arena ' + (circuit ? 'circuit' : 'cavern')}>
      <div className="tap-hud">
        <strong>{points(right, best)} pts</strong>
        <span>{streak} in a row</span>
        <button onClick={skip}>Skip →</button>
      </div>
      {circuit && <Robot />}
      {last && (
        <span aria-hidden className={'tap-burst ' + last.outcome}>
          {last.outcome === 'correct' ? '+100' : 'Miss'}
        </span>
      )}
      <div className="tap-question" role="status">
        {q.text}
        {circuit ? (q.text.includes('□') ? ' · □ = ' : ' = ') + proposal : ' '}
      </div>
      {q.hint && <small>{q.hint}</small>}
      <div className={'tap-options ' + (circuit ? 'binary' : '')}>
        {circuit
          ? ['True', 'False'].map((label, i) => (
              <button aria-label={label} key={i} onClick={() => decide(i)}>
                {i ? <X /> : <Check />}
                {label}
                <kbd>{i + 1}</kbd>
              </button>
            ))
          : values.map((v, i) => (
              <button aria-label={String(v)} key={i} onClick={() => decide(i)}>
                <Crystal />
                <strong>{v}</strong>
                <kbd>{i + 1}</kbd>
              </button>
            ))}
      </div>
    </div>
  );
}
