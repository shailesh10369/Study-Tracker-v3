import { lazy, Suspense, useEffect, useState } from 'react';
import { useLightEffects, useSceneMotion } from '@/hooks/useSceneMotion';
import './racing.css';
const Hyperspeed = lazy(() => import('@/components/ui/Hyperspeed'));

export function RacingTrack({ score }: { score?: number }) {
  const play = score !== undefined;
  const lite = useLightEffects();
  const motion = useSceneMotion() && !lite;
  // Mount the GPU scene after the page has slid into place.
  const [ready, setReady] = useState(play);
  useEffect(() => {
    if (play || !motion) return;
    const handle = setTimeout(() => setReady(true), 480);
    return () => clearTimeout(handle);
  }, [play, motion]);
  const [boost, setBoost] = useState(false);
  useEffect(() => {
    if (!score) return;
    setBoost(true);
    const reset = setTimeout(() => setBoost(false), 920);
    return () => clearTimeout(reset);
  }, [score]);
  return (
    <div
      className="racing-track"
      data-boost={boost}
      data-lite={lite}
      onPointerDown={
        lite && !play
          ? (e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setBoost(true);
            }
          : undefined
      }
      onPointerMove={
        lite && !play
          ? (e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const bounds = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty(
                '--steer',
                (e.clientX - bounds.left - bounds.width / 2) * 0.14 + 'px',
              );
            }
          : undefined
      }
      onLostPointerCapture={
        lite && !play
          ? (e) => {
              setBoost(false);
              e.currentTarget.style.removeProperty('--steer');
            }
          : undefined
      }
      aria-hidden="true"
    >
      <div className="retro-road" />
      {motion && ready && (
        <Suspense fallback={null}>
          <Hyperspeed
            curve={play ? 'gentle' : 'racing'}
            density={28}
            dust={65}
            glow={0.65}
            reflections={0.75}
            steer={0.65}
            speed={play ? 1 : 0.65}
            boosting={boost}
            interactive={!play}
            onBoostStart={() => setBoost(true)}
            onBoostEnd={() => setBoost(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
