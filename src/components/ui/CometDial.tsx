// Read-only dashboard instrument. Only the needle and its illuminated arc sweep on hover or tap.
import { useEffect, useRef, useId } from 'react';
import { useSceneMotion } from '@/hooks/useSceneMotion';
export default function CometDial({ value }: { value: number }) {
  const id = useId().replaceAll(':', '');
  const active = useSceneMotion();
  const gauge = useRef<SVGSVGElement>(null);
  const pct = Math.min(100, Math.max(0, Math.round(value)));
  const angle = pct * 2.9 - 145;
  useEffect(() => {
    const el = gauge.current;
    return () => el?.getAnimations({ subtree: true }).forEach((a) => a.cancel());
  }, [pct, active]);
  function sweep() {
    const el = gauge.current;
    if (!el || !active || el.getAnimations({ subtree: true }).length) return;
    const timings = { duration: 1220, easing: 'ease-in-out' };
    const positions = [pct, 0, 100, 100, pct];
    const offsets = [0, 0.13, 0.48, 0.55, 1];
    el.querySelector('.tach-needle')?.animate(
      positions.map((p, i) => ({
        transform: 'rotate(' + (p * 2.9 - 145) + 'deg)',
        offset: offsets[i],
        easing: 'ease-in-out',
      })),
      timings,
    );
    el.querySelector('.tach-arc')?.animate(
      positions.map((p, i) => ({
        strokeDashoffset: String(100 - p),
        offset: offsets[i],
        easing: 'ease-in-out',
      })),
      timings,
    );
  }
  return (
    <svg
      ref={gauge}
      width="164"
      height="164"
      viewBox="0 0 180 180"
      role="meter"
      aria-label="Day complete"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      onPointerUp={(e) => {
        if (e.pointerType !== 'mouse') sweep();
      }}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') sweep();
      }}
    >
      <defs>
        <linearGradient id={id}>
          <stop stopColor="#52e3f1" />
          <stop offset=".55" stopColor="#82b4ff" />
          <stop offset="1" stopColor="#c8a3ff" />
        </linearGradient>
      </defs>
      <g fill="none" strokeWidth="5" strokeLinecap="round" transform="rotate(125 90 90)">
        <path stroke="#b8d3ff38" d="M168 90 A78 78 0 1 1 116.677 16.704" />
        <path
          className="tach-arc"
          pathLength={100}
          stroke={'url(#' + id + ')'}
          strokeDasharray="100"
          strokeDashoffset={100 - pct}
          d="M168 90 A78 78 0 1 1 116.677 16.704"
        />
      </g>
      {Array.from({ length: 51 }, (_, i) => (
        <path
          key={i}
          transform={'rotate(' + (i * 5.8 - 145) + ' 90 90)'}
          stroke={i > 44 ? '#ff999e' : '#b4dbff'}
          opacity={i % 5 ? 0.43 : 0.99}
          strokeWidth={i % 5 ? 1 : 2}
          d={'M90 20v' + (i % 5 ? 4 : 9)}
        />
      ))}
      <g
        className="tach-needle"
        style={{
          transformOrigin: '90px 90px',
          transform: 'rotate(' + angle + 'deg)',
        }}
      >
        <path fill="#fff" d="M86 12H94L90 37Z" />
        <circle cx="90" cy="12" r="5" fill="#7eeaff" stroke="#fff" />
      </g>
      <text x="90" y="96" textAnchor="middle" fill="white" fontSize="34" fontWeight="650">
        {pct}
        <tspan fontSize="18">%</tspan>
      </text>
      <text x="90" y="115" textAnchor="middle" fill="#d3e7ff" fontSize="12">
        Day complete
      </text>
    </svg>
  );
}
