import { RacingTrack } from './RacingTrack';
import { Scenery, Robot, Crystal } from './PlayArt';
import { useId, useRef, type CSSProperties } from 'react';
import { motion, useSpring } from 'motion/react';
import { PlaneTakeoff, Maximize2, Gem, Bot, CheckCircle2, Heart, Orbit, Flag, Zap } from 'lucide-react';
import { points, games, type Game } from '@/features/subjects/arcade';
import type { Question, Answer } from '@/features/subjects/drill';
import './arcade.css';

function Rocket() {
  const fuselage = useId();
  return (
    <svg aria-hidden="true" className="ship" viewBox="0 0 120 112">
      <defs>
        <linearGradient id={fuselage}>
          <stop stopColor="#67b3ff" />
          <stop offset=".3" stopColor="#ecfbff" />
          <stop offset=".5" stopColor="#aaccff" />
          <stop offset=".56" stopColor="white" />
          <stop offset="1" stopColor="#337ac6" />
        </linearGradient>
      </defs>
      <path fill="#254078" d="M18 75 29 29 36 49 51 58 60 2 70 58 87 46 92 29 104 75 76 88 44 88Z" />
      <path
        fill={'url(#' + fuselage + ')'}
        d="M4 88 14 60 41 45 60 6 79 45 106 60 116 88 76 74 70 89 50 89 44 74Z"
      />
      <path fill="#5daaff" d="M4 88 41 49 49 61 21 82 35 66ZM116 88 79 49 71 61 99 82 85 66Z" />
      <path fill="#182651" d="M44 67 60 12 76 67 65 80 55 80Z" />
      <path fill="#42eefe" d="M51 56 60 29 69 56 60 63Z" />
      <path fill="#fff" d="M55 52 60 32 60 54Z" />
      <path fill="#387aec" d="M32 73h15l-4 13H32zM73 73h15v13H77z" />
      <path d="m14 75 22-14m70 14L84 61M54 74l6 4 6-4" fill="none" stroke="#0f5fbb" strokeWidth="2" />
      <path d="M31 78h12m34 0h12M51 84h18" stroke="#0f1441" strokeWidth="4" />
      <path className="thruster" fill="#7bfbff" d="M33 87h9l-5 17ZM78 87h9l-4 17ZM52 89h16l-8 23Z" />
    </svg>
  );
}
function Car({ rival = false }: { rival?: boolean }) {
  const id = useId();
  return (
    <svg aria-hidden="true" viewBox="0 0 152 80" className={rival ? 'rival-car' : 'player-car'}>
      <defs>
        <linearGradient id={id} x2="0" y2="1">
          <stop stopColor="#f1fcff" />
          <stop offset=".13" stopColor="currentColor" />
          <stop offset=".34" stopColor="#231944" />
          <stop offset=".57" stopColor="currentColor" />
          <stop offset=".62" stopColor="#c9ebff" />
          <stop offset=".7" stopColor="currentColor" />
          <stop offset="1" stopColor="#10112b" />
        </linearGradient>
        <linearGradient id={id + 'glass'} x1="0" y1="1" x2=".6" y2="0">
          <stop stopColor="#626bc8" />
          <stop offset=".5" stopColor="#1a123d" />
          <stop offset=".54" stopColor="#563075" />
          <stop offset="1" stopColor="#110f2b" />
        </linearGradient>
      </defs>
      <ellipse cx="76" cy="72" rx="74" ry="7" fill="#040319" opacity=".9" />
      <path d="M6 49h27v29H7zm113 0h27l-1 29h-26Z" fill="#080718" />
      <path
        fill={'url(#' + id + ')'}
        stroke="currentColor"
        d="m4 44 3-10 15-6L36 11Q40 5 76 5t40 6l14 17 15 6 3 10-5 23-28 4H37L9 67Z"
      />
      <path fill={'url(#' + id + 'glass)'} stroke="#8397ea" d="M27 31 42 11Q76 7 110 11l15 20Z" />
      <path d="m36 29 21-16h10L46 29Z" fill="#d8deff" opacity=".26" />
      <path stroke="#21193c" strokeWidth="4" d="M30 32v10m92-10v10M5 30h142" />
      <path stroke="#dcffff" strokeWidth="1.5" d="M4 29h144M8 38h19m98 0h19" />
      <path fill="#100d25" d="m9 44 134 0-6 14-31 2-11 9H57L46 60l-31-2Z" />
      <path fill="none" stroke="#ff144d" strokeWidth="7" d="m15 49 33 2 5 4m46 0 5-4 33-2" />
      <path fill="none" stroke="#ffddd6" strokeWidth="2" d="m15 49 33 2 5 4m46 0 5-4 33-2" />
      <path stroke="#acb4df" strokeWidth="3" d="M68 56h16M60 64v8m8-8v8m16-8v8m8-8v8" />
      <path className="thruster" stroke="#78faff" strokeWidth="4" d="M27 66h18m62 0h18" />
    </svg>
  );
}
function World({ game, score }: { game: Game; score?: number }) {
  if (game === 'Crystal rush' || game === 'Circuit check')
    return (
      <div className={'tile-graphic ' + (game === 'Crystal rush' ? 'cavern' : 'circuit')}>
        {game === 'Crystal rush' ? (
          <>
            <Crystal />
            <Crystal />
            <Crystal />
          </>
        ) : (
          <Robot />
        )}
      </div>
    );
  if (game === 'Classic')
    return (
      <div className="classic-art">
        <span>17 × 8</span>
        <i>√144</i>
        <b>25²</b>
      </div>
    );
  if (game === 'Orbit guard')
    return (
      <>
        <div className="starfield" />
        <div className="planet" />
        <div className="earth-line" />
        <svg viewBox="0 0 800 340" preserveAspectRatio="none" className="world-svg" aria-hidden="true">
          {Array.from({ length: 87 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 743) % 799}
              cy={((i + 3) * (i + 11) * 7) % 320}
              r={0.65 + (i % 4) * 0.26}
              fill={i % 3 ? 'white' : '#70edff'}
              opacity={0.2 + (i % 7) * 0.1}
            />
          ))}
          <path stroke="#97c8ff" opacity=".5" d="m99 67 63-28m478 166 82-29M37 236l25-11" />
        </svg>
        <Rocket />
      </>
    );
  return (
    <>
      <span className="race-sun" />
      <svg viewBox="0 0 800 340" preserveAspectRatio="none" className="world-svg" aria-hidden="true">
        <path
          fill="#581b75"
          d="M0 147 115 87 189 140 220 119 352 191 470 189 560 121 600 146 710 71 800 115V340H0"
        />
        {Array.from({ length: 38 }, (_, i) => {
          const x = i * 22,
            y = 98 + ((i * 49) % 69) + Math.min(i, 37 - i) * 3;
          return (
            <g key={i}>
              <path d={'M' + x + ' ' + y + 'h21v128h-21Z'} fill="#1b154d" />
              <path
                stroke="#f780e3"
                opacity=".65"
                strokeDasharray="3 5"
                strokeWidth="4"
                d={'M' + (x + 7) + ' ' + (y + 4) + 'v68'}
              />
            </g>
          );
        })}
        <path fill="#25174b" d="M0 183h800v157H0Z" />
        <path fill="#110f2e" d="M348 182h104l319 158H29Z" />
        <path stroke="#ff5eb5" strokeWidth="4" d="M0 333 348 183h104l348 150" fill="none" />
        <path
          className="road-lines"
          stroke="#ffbef0"
          strokeWidth="4"
          strokeDasharray="13 20"
          opacity=".8"
          fill="none"
          d="M343 184 15 340 M457 184 785 340"
        />
        <path stroke="#34e4fa" strokeWidth="2" d="m70 340 288-157m372 157L442 183" />
        <path
          className="road-lines"
          stroke="white"
          opacity=".8"
          strokeDasharray="16 17"
          strokeWidth="4"
          d="M400 186v154"
        />
      </svg>
      {score !== undefined && <RacingTrack score={score} />}
      <Car rival />
      <Car />
    </>
  );
}
const captions = [
  'Your usual drill',
  'Shoot falling sums',
  'Beat the rival',
  'Tap the right gem',
  'True or false?',
];
function GameTile({
  game,
  active,
  pick,
  index,
}: {
  game: Game;
  active: boolean;
  pick: () => void;
  index: number;
}) {
  const tilt = useSpring(0, { stiffness: 340, damping: 22 });
  const previous = useRef({ x: 0, t: 0 });
  const Icon = [Zap, Orbit, Flag, Gem, Bot][index];
  return (
    <motion.button
      type="button"
      className="game-tile"
      aria-label={game}
      aria-pressed={active}
      onClick={pick}
      style={{ rotateY: tilt, transformPerspective: 700 }}
      onPointerMove={(e) => {
        if (
          e.pointerType !== 'mouse' ||
          document.documentElement.dataset.motion === 'Off' ||
          document.documentElement.dataset.motion === 'Reduced' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches
        )
          return;
        const now = e.timeStamp,
          dt = now - previous.current.t;
        if (dt > 0 && dt < 100)
          tilt.set(Math.max(-7, Math.min(7, ((e.clientX - previous.current.x) * 4) / dt)));
        previous.current = { x: e.clientX, t: now };
      }}
      onPointerLeave={() => tilt.set(0)}
      onPointerEnter={(e) => {
        previous.current = { x: e.clientX, t: e.timeStamp };
      }}
    >
      <span aria-hidden="true" className="scene" data-game={game}>
        <World game={game} />
      </span>
      <span className="tile-text">
        <Icon size={16} />
        <span>
          {game}
          <small>{captions[index]}</small>
        </span>
        {active && <CheckCircle2 size={15} />}
      </span>
    </motion.button>
  );
}
export function ArcadePicker({ game, pick }: { game: Game; pick: (g: Game) => void }) {
  return (
    <div className="arcade-picker">
      {games.map((g, i) => (
        <GameTile index={i} key={g} game={g} pick={() => pick(g)} active={g === game} />
      ))}
      <a
        className="game-tile sky-tile"
        href={import.meta.env.BASE_URL + 'sky-strike.html?from=games'}
        aria-label="Sky Strike · Play full screen"
      >
        <span aria-hidden="true" className="scene sky-flight">
          <i />
        </span>
        <span className="tile-text">
          <PlaneTakeoff size={16} />
          <span>
            Sky Strike<small>Full screen · 3 lives</small>
          </span>
          <Maximize2 size={14} />
        </span>
      </a>
    </div>
  );
}
export function LiquidHeart({ on }: { on: boolean }) {
  return (
    <span className="liquid-heart" aria-hidden="true" data-on={on}>
      <Heart size={18} />
      <Heart size={18} fill="currentColor" />
    </span>
  );
}

type BoardProps = {
  game: Game;
  q: Question;
  count: number;
  right: number;
  best: number;
  lost: number;
  fall: number;
  elapsed: number;
  deadline: number;
  target: number;
  last?: Answer;
  age: number;
};
export function Arena({
  game,
  q,
  count,
  right,
  best,
  lost,
  fall,
  deadline,
  target,
  last,
  age,
  elapsed,
}: BoardProps) {
  const race = game === 'Neon rally';
  const player = Math.min(1, right / target);
  const rival = deadline ? Math.min(1, elapsed / deadline) : 0;
  const hitAt = Math.min(
    1,
    (last?.ms ?? 0) / (1000 * Math.max(6, 12 - Math.floor(Math.max(0, right - 1) / 3))),
  );
  const correct = last?.outcome === 'correct';
  const position = Math.min(1, age / Math.max(1, fall));
  return (
    <div
      className="scene playfield"
      data-hit={correct}
      data-game={game}
      style={
        {
          '--progress': player,
          '--rival': rival,
          '--lead': player - rival,
          '--strike': hitAt,
          '--pace': Math.max(0.14, 0.55 - right * 0.035) + 's',
        } as CSSProperties
      }
    >
      <World game={game} score={right} />
      <Scenery race={race} />
      {correct && (
        <div key={'shock' + count} className="blast" aria-hidden="true">
          {Array.from({ length: 18 }, (_, i) => (
            <i key={i} style={{ rotate: i * 20 + 'deg' }} />
          ))}
        </div>
      )}
      <div className="field-hud">
        <div>
          {race ? (
            <>
              <Flag size={14} />
              {right} / {target} boosts
            </>
          ) : (
            <>
              <Orbit size={15} />
              {right} {right === 1 ? 'hit' : 'hits'}
            </>
          )}
        </div>
        <div className="arc-points">{points(right, best)} pts</div>
        {race ? (
          <div>Rival {Math.floor(rival * 100)}%</div>
        ) : (
          <div aria-label={3 - lost + ' shields left'}>
            {[1, 2, 3].map((i) => (
              <Heart key={i} size={16} fill={i <= 3 - lost ? '#fe628c' : 'none'} color="#ff91ae" />
            ))}{' '}
            {Math.ceil(Math.max(0, fall - age))}s
          </div>
        )}
      </div>
      {race ? (
        <div className="race-bars">
          <i />
          <i />
        </div>
      ) : (
        <div className="shield-line" />
      )}
      <div
        key={count}
        className={'arcade-question' + (correct && !race ? ' incoming' : '')}
        style={race ? undefined : ({ '--drop': position } as CSSProperties)}
        role="status"
      >
        {q.text}
        {q.text.includes('□') ? '' : ' = ?'}
      </div>
      {last && (
        <div key={'feedback' + count} className={'impact ' + (correct ? 'win' : 'loss')} aria-hidden="true">
          {correct && !race && (
            <>
              <b />
              <em>
                {last.text} = {last.entered}
              </em>
            </>
          )}
          <span>{correct ? (race ? 'BOOST +1' : 'HIT +1') : race ? 'NO BOOST' : '−1 SHIELD'}</span>
        </div>
      )}
    </div>
  );
}
