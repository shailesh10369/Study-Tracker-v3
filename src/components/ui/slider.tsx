import * as SliderPrimitive from '@radix-ui/react-slider';
import { cn } from '@/lib/utils';

interface SliderProps {
  value: number;
  min?: number;
  max?: number;
  step?: number;
  onValueChange: (value: number) => void;
  className?: string;
  ariaLabel?: string;
  disabled?: boolean;
}

export function Slider({
  value,
  min = 1,
  max = 99,
  step = 1,
  onValueChange,
  className,
  ariaLabel,
  disabled,
}: SliderProps) {
  return (
    <SliderPrimitive.Root
      className={cn('relative flex h-5 w-full touch-none select-none items-center', className)}
      value={[value]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={(values) => onValueChange(values[0] ?? min)}
      aria-label={ariaLabel}
    >
      <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-surface-3">
        <SliderPrimitive.Range className="absolute h-full rounded-full bg-accent" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="focus-ring block h-4 w-4 rounded-full border-2 border-accent bg-surface shadow-md transition-transform duration-150 hover:scale-110 active:scale-95" />
    </SliderPrimitive.Root>
  );
}
