import { Switch } from '@/components/ui/switch';
function Gloss() {
  const [on, set] = useState(() => document.documentElement.dataset.gloss !== 'off');
  return (
    <label className="gloss-option">
      <span>Glossy finish</span>
      <Switch
        checked={on}
        ariaLabel="Glossy finish"
        onCheckedChange={(next) => {
          set(next);
          document.documentElement.dataset.gloss = next ? 'on' : 'off';
          localStorage.setItem('study.gloss', next ? 'on' : 'off');
        }}
      />
    </label>
  );
}
import { useState } from 'react';
import { Check, Monitor, Moon, Palette, Sun, type LucideIcon } from 'lucide-react';
import { AnimatedPopover } from '@/components/ui/animated-popover';
import { PALETTES, type PaletteDefinition, type ThemeMode } from '@/features/theme/palettes';
import { useThemePreference } from '@/features/theme/useThemePreference';
import { cn } from '@/lib/utils';
import type { ThemePreference } from '@/types/database.types';

const MODE_OPTIONS: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'Auto', icon: Monitor },
];

function PalettePreview({
  definition,
  mode,
  active,
  onSelect,
  className,
}: {
  definition: PaletteDefinition;
  mode: ThemeMode;
  active: boolean;
  onSelect: () => void;
  className?: string;
}) {
  const preview = definition.previews[mode];
  return (
    <button
      type="button"
      aria-pressed={active}
      title={`${definition.label} — ${definition.tagline}`}
      onClick={onSelect}
      className={cn(
        'focus-ring group rounded-xl border p-1.5 text-left transition-all duration-200 active:scale-[0.97]',
        active
          ? 'border-accent/60 bg-accent/[0.08]'
          : 'border-line bg-surface/60 hover:border-faint/50 hover:bg-surface-2/70',
        className,
      )}
    >
      <span
        className="relative block h-[50px] overflow-hidden rounded-lg border"
        style={{ backgroundColor: preview.bg, borderColor: preview.line }}
        aria-hidden="true"
      >
        <span
          className="absolute bottom-0 left-2 right-2 top-2 rounded-t-md border border-b-0"
          style={{ backgroundColor: preview.surface, borderColor: preview.line }}
        >
          <span
            className="absolute left-2 top-2 h-1.5 w-7 rounded-full"
            style={{ backgroundColor: preview.accent }}
          />
          <span
            className="absolute left-2 top-5 h-1 w-10 rounded-full"
            style={{ backgroundColor: preview.muted, opacity: 0.7 }}
          />
          <span
            className="absolute left-2 top-[26px] h-1 w-6 rounded-full"
            style={{ backgroundColor: preview.muted, opacity: 0.45 }}
          />
          <span
            className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold"
            style={{ backgroundColor: preview.accent, color: preview.bg }}
          >
            A
          </span>
        </span>
        {active ? (
          <span className="absolute right-1 top-1 grid h-4 w-4 place-items-center rounded-full bg-accent text-[rgb(var(--on-accent))] shadow">
            <Check className="h-3 w-3" strokeWidth={3} />
          </span>
        ) : null}
      </span>
      <span className="mt-1.5 block px-0.5">
        <span
          className={cn(
            'block text-[11.5px] font-medium leading-4',
            active ? 'text-ink' : 'text-muted group-hover:text-ink',
          )}
        >
          {definition.label}
        </span>
        <span className="mt-0.5 block truncate text-[9.5px] leading-3 text-faint">{definition.tagline}</span>
      </span>
    </button>
  );
}

/** Grid of color palettes for the current light/dark mode. Used in Settings. */
export function PaletteGrid({ columns = 3, className }: { columns?: 2 | 3; className?: string }) {
  const { resolved, palette, changePalette } = useThemePreference();
  return (
    <div className={cn('grid gap-2', columns === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3', className)}>
      <div className="col-span-full">
        <Gloss />
      </div>
      {PALETTES.map((definition) => (
        <PalettePreview
          key={definition.id}
          definition={definition}
          mode={resolved}
          active={palette === definition.id}
          onSelect={() => changePalette(definition.id)}
        />
      ))}
    </div>
  );
}

/** Header popover: pick a color theme or switch dark / light / auto. */
export function ThemeMenu() {
  const [open, setOpen] = useState(false);
  const { preference, resolved, palette, changeTheme, changePalette } = useThemePreference();
  const active = PALETTES.find((item) => item.id === palette) ?? PALETTES[0];

  return (
    <AnimatedPopover
      open={open}
      onOpenChange={setOpen}
      align="end"
      className="max-h-[var(--radix-popover-content-available-height)] w-[310px] max-w-[calc(100vw-1.5rem)] overflow-y-auto p-3"
      ariaLabel="Theme picker"
      trigger={
        <button
          type="button"
          aria-label={`Color theme: ${active.label}. Open theme picker`}
          title={`Theme: ${active.label}`}
          className="focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface/60 text-muted transition-colors hover:bg-surface-2 hover:text-ink"
        >
          <Palette className="h-4 w-4" />
        </button>
      }
    >
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div>
          <p className="text-[12.5px] font-semibold text-ink">Color theme</p>
          <p className="text-[10.5px] text-faint">Saved on this device. Works in dark and light.</p>
        </div>
        <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-medium text-muted">
          {resolved === 'dark' ? 'Dark' : 'Light'}
        </span>
      </div>

      <Gloss />
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        {PALETTES.map((definition) => (
          <PalettePreview
            key={definition.id}
            definition={definition}
            mode={resolved}
            active={palette === definition.id}
            onSelect={() => changePalette(definition.id)}
          />
        ))}
      </div>

      <div className="mt-3 border-t border-line/70 pt-2.5">
        <p className="px-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-faint">Appearance</p>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {MODE_OPTIONS.map((option) => {
            const isActive = preference === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => void changeTheme(option.value)}
                className={cn(
                  'focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border text-[11.5px] font-medium transition-colors active:scale-[0.97]',
                  isActive
                    ? 'border-accent/40 bg-accent/10 text-accent'
                    : 'border-line bg-surface text-muted hover:border-faint/40 hover:text-ink',
                )}
              >
                <option.icon className="h-3.5 w-3.5" />
                {option.label}
              </button>
            );
          })}
        </div>
      </div>
    </AnimatedPopover>
  );
}
