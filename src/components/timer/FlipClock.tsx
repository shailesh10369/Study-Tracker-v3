import './flip.css';
import { useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { cn } from '@/lib/utils';

type FlipClockSize = 'sm' | 'md' | 'xl';

interface SizeSpec {
  digit: string;
  text: string;
  topRadius: string;
  bottomRadius: string;
  colon: string;
  dot: string;
  gap: string;
}

/**
 * Digit boxes scale with the viewport on the xl size, so four digits (MM:SS)
 * and six digits (H:MM:SS) both fit a 360 px phone without overflow.
 */
const SIZE_SPECS: { sm: SizeSpec; md: SizeSpec; xl4: SizeSpec; xl6: SizeSpec } = {
  sm: {
    digit: 'h-10 w-[28px]',
    text: 'text-[24px]',
    topRadius: 'rounded-t-md',
    bottomRadius: 'rounded-b-md',
    colon: 'w-[7px] gap-[4px]',
    dot: 'h-[5px] w-[5px]',
    gap: 'gap-[3px]',
  },
  md: {
    digit: 'h-[62px] w-[43px] sm:h-[70px] sm:w-[49px]',
    text: 'text-[40px] sm:text-[46px]',
    topRadius: 'rounded-t-[10px]',
    bottomRadius: 'rounded-b-[10px]',
    colon: 'w-[10px] gap-[6px] sm:gap-[7px]',
    dot: 'h-[6px] w-[6px] sm:h-[7px] sm:w-[7px]',
    gap: 'gap-[4px] sm:gap-[5px]',
  },
  xl4: {
    digit: 'h-[clamp(4.6rem,25vw,8rem)] w-[clamp(2.9rem,16vw,5.2rem)]',
    text: 'text-[clamp(3.1rem,17.5vw,6rem)]',
    topRadius: 'rounded-t-2xl',
    bottomRadius: 'rounded-b-2xl',
    colon: 'w-[clamp(0.6rem,3vw,1.4rem)] gap-[clamp(0.35rem,1.8vw,0.8rem)]',
    dot: 'h-[clamp(0.3rem,1.5vw,0.7rem)] w-[clamp(0.3rem,1.5vw,0.7rem)]',
    gap: 'gap-1 sm:gap-2',
  },
  xl6: {
    digit: 'h-[clamp(3.7rem,19vw,6.2rem)] w-[clamp(2.2rem,11vw,4rem)]',
    text: 'text-[clamp(2.5rem,12.4vw,4.6rem)]',
    topRadius: 'rounded-t-xl sm:rounded-t-2xl',
    bottomRadius: 'rounded-b-xl sm:rounded-b-2xl',
    colon: 'w-[clamp(0.45rem,2.2vw,1rem)] gap-[clamp(0.25rem,1.3vw,0.6rem)]',
    dot: 'h-[clamp(0.22rem,1.1vw,0.5rem)] w-[clamp(0.22rem,1.1vw,0.5rem)]',
    gap: 'gap-[3px] sm:gap-1.5',
  },
};

/**
 * One half of a split-flap tile. The glyph is twice the tile height, so top
 * and bottom halves line up on the hinge line.
 */
function FaceContent({
  digit,
  half,
  spec,
  rounded,
}: {
  digit: string;
  half: 'top' | 'bottom';
  spec: SizeSpec;
  rounded: string;
}) {
  return (
    <span
      className={cn(
        'relative block h-full w-full overflow-hidden border border-line/80',
        half === 'top' ? 'flip-face border-b-0' : 'flip-face-bottom border-t-0',
        rounded,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-x-0 flex h-[200%] items-center justify-center font-mono font-semibold leading-none tracking-[-0.05em] tabular-nums text-ink',
          half === 'top' ? 'top-0' : '-top-full',
          spec.text,
        )}
      >
        {digit}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0',
          half === 'top'
            ? 'bg-gradient-to-b from-white/[0.09] via-transparent to-transparent'
            : 'bg-gradient-to-t from-black/30 via-transparent to-transparent',
        )}
      />
    </span>
  );
}

function FlipDigit({ digit, spec, reduce }: { digit: string; spec: SizeSpec; reduce: boolean }) {
  const [state, setState] = useState({ current: digit, previous: digit, key: 0, flipping: false });

  useEffect(() => {
    setState((prev) =>
      prev.current === digit
        ? prev
        : { current: digit, previous: prev.current, key: prev.key + 1, flipping: !reduce },
    );
  }, [digit, reduce]);

  const flipping = state.flipping && !reduce && state.previous !== state.current;
  const animationKey = state.key;

  return (
    <span
      aria-hidden="true"
      className={cn('flap-unit relative inline-block shrink-0', spec.digit)}
      style={{ perspective: '720px' }}
    >
      {/* Calm top half always shows the new digit. The old top flap covers it at first. */}
      <span className="absolute inset-x-0 top-0 z-0 block h-1/2">
        <FaceContent digit={state.current} half="top" spec={spec} rounded={spec.topRadius} />
      </span>

      {/* Bottom half shows the old digit while the new bottom flap falls into place. */}
      <span className="absolute inset-x-0 bottom-0 z-0 block h-1/2">
        <FaceContent
          digit={flipping ? state.previous : state.current}
          half="bottom"
          spec={spec}
          rounded={spec.bottomRadius}
        />
      </span>

      {flipping ? (
        <>
          <motion.span
            key={`${animationKey}-top`}
            className="absolute inset-x-0 top-0 z-20 block h-1/2"
            style={{
              transformOrigin: 'center bottom',
              transformStyle: 'preserve-3d',
              backfaceVisibility: 'hidden',
              willChange: 'transform',
            }}
            initial={{ rotateX: 0, filter: 'brightness(1)' }}
            animate={{ rotateX: -90, filter: 'brightness(.45)' }}
            transition={{ duration: 0.22, ease: [0.55, 0.06, 0.68, 0.19] }}
          >
            <FaceContent digit={state.previous} half="top" spec={spec} rounded={spec.topRadius} />
          </motion.span>

          <motion.span
            key={`${animationKey}-bottom`}
            className="absolute inset-x-0 bottom-0 z-20 block h-1/2"
            style={{
              transformOrigin: 'center top',
              transformStyle: 'preserve-3d',
              backfaceVisibility: 'hidden',
              willChange: 'transform',
            }}
            initial={{ rotateX: 90, filter: 'brightness(1.6)' }}
            animate={{ rotateX: 0, filter: 'brightness(1)' }}
            transition={{ duration: 0.29, delay: 0.21, ease: [0.2, 0.78, 0.35, 1.1] }}
            onAnimationComplete={() =>
              setState((prev) => (prev.key === animationKey ? { ...prev, flipping: false } : prev))
            }
          >
            <FaceContent digit={state.current} half="bottom" spec={spec} rounded={spec.bottomRadius} />
          </motion.span>
        </>
      ) : null}

      <span className="pointer-events-none absolute inset-x-0 top-1/2 z-30 block h-px -translate-y-1/2 bg-black/35" />
    </span>
  );
}

interface FlipClockProps {
  /** Clock text such as "25:00" or "1:05:09". Each digit gets its own flap. */
  value: string;
  running?: boolean;
  size?: FlipClockSize;
  className?: string;
  ariaLabel?: string;
}

/**
 * Split-flap clock. A digit flips only when it changes: the old top half
 * folds down, then the new bottom half falls into place. Reduced-motion users
 * get an instant digit change with no flap movement.
 */
export function FlipClock({ value, running = false, size = 'md', className, ariaLabel }: FlipClockProps) {
  const reduce = useReducedMotion() || ['Off', 'Reduced'].includes(document.documentElement.dataset.motion || '');
  const digitCount = value.replace(/\D/g, '').length;
  const spec = size === 'xl' ? (digitCount > 4 ? SIZE_SPECS.xl6 : SIZE_SPECS.xl4) : SIZE_SPECS[size];

  return (
    <div
      className={cn('flip-display flex items-center justify-center', spec.gap, className)}
      data-long={digitCount > 4}
      role="timer"
      aria-label={ariaLabel ?? value}
    >
      {value.split('').map((char, index) => {
        if (char === ':' || char === '.') {
          return (
            <span
              key={`sep-${index}`}
              aria-hidden="true"
              className={cn('flex shrink-0 flex-col items-center justify-center', spec.colon)}
            >
              <motion.span
                className={cn('block rounded-full bg-accent shadow-[0_0_12px_rgb(var(--accent)/0.6)]', spec.dot)}
                animate={
                  running && !reduce ? { opacity: [1, 0.25, 1], scale: [1, 0.82, 1] } : { opacity: 0.75, scale: 1 }
                }
                transition={
                  running && !reduce ? { duration: 1, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }
                }
              />
              <motion.span
                className={cn('block rounded-full bg-accent shadow-[0_0_12px_rgb(var(--accent)/0.6)]', spec.dot)}
                animate={
                  running && !reduce ? { opacity: [1, 0.25, 1], scale: [1, 0.82, 1] } : { opacity: 0.75, scale: 1 }
                }
                transition={
                  running && !reduce ? { duration: 1, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.2 }
                }
              />
            </span>
          );
        }
        return <FlipDigit key={`digit-${index}`} digit={char} spec={spec} reduce={reduce} />;
      })}
    </div>
  );
}
