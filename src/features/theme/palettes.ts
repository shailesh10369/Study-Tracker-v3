export const PALETTE_IDS = [
  'midnight',
  'ocean',
  'forest',
  'violet',
  'ember',
  'rose',
  'mono',
  'bento',
  'live',
] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];

export type ThemeMode = 'dark' | 'light';

export interface PalettePreview {
  bg: string;
  surface: string;
  line: string;
  accent: string;
  ink: string;
  muted: string;
}

export interface PaletteDefinition {
  id: PaletteId;
  label: string;
  tagline: string;
  previews: Record<ThemeMode, PalettePreview>;
}

export const PALETTES: PaletteDefinition[] = [
  {
    id: 'midnight',
    label: 'Midnight Blue',
    tagline: 'Alpine night',
    previews: {
      dark: {
        bg: '#0b101a',
        surface: '#121a28',
        line: '#253046',
        accent: '#76a5ff',
        ink: '#eff4ff',
        muted: '#abb9d0',
      },
      light: {
        bg: '#f4f7fc',
        surface: '#fff',
        line: '#dbe3f0',
        accent: '#225ed5',
        ink: '#17233a',
        muted: '#52627b',
      },
    },
  },
  {
    id: 'live',
    label: 'Live Aurora',
    tagline: 'Moving lights and reactive edges',
    previews: {
      dark: {
        bg: '#080f23',
        surface: '#101c34',
        line: '#324769',
        accent: '#60ecd3',
        ink: '#effbff',
        muted: '#abc2de',
      },
      light: {
        bg: '#eef6ff',
        surface: '#ffffff',
        line: '#c2d4ea',
        accent: '#00695f',
        ink: '#12243c',
        muted: '#465f78',
      },
    },
  },
  {
    id: 'bento',
    label: 'Magic Bento',
    tagline: 'Graphite and silver',
    previews: {
      dark: {
        bg: '#0b0a0d',
        surface: '#1a1820',
        line: '#36343d',
        accent: '#ebe9f4',
        ink: '#f4f4f5',
        muted: '#b4b1bd',
      },
      light: {
        bg: '#f4f3f7',
        surface: '#ffffff',
        line: '#dedce6',
        accent: '#40394f',
        ink: '#19171e',
        muted: '#595662',
      },
    },
  },
  {
    id: 'violet',
    label: 'Violet',
    tagline: 'Violet calm',
    previews: {
      dark: {
        bg: '#09090B',
        surface: '#111116',
        line: '#27272F',
        accent: '#8B7CF6',
        ink: '#F4F4F5',
        muted: '#A1A1AA',
      },
      light: {
        bg: '#F5F6FA',
        surface: '#FFFFFF',
        line: '#DFE2EC',
        accent: '#6857E8',
        ink: '#181820',
        muted: '#5C5F71',
      },
    },
  },
  {
    id: 'ocean',
    label: 'Ocean Blue',
    tagline: 'Cool blue focus',
    previews: {
      dark: {
        bg: '#050A14',
        surface: '#0A1220',
        line: '#1E304C',
        accent: '#38BDF8',
        ink: '#F0F9FF',
        muted: '#94A3B8',
      },
      light: {
        bg: '#F0F7FF',
        surface: '#FFFFFF',
        line: '#CADEF2',
        accent: '#0284C7',
        ink: '#0C2338',
        muted: '#475569',
      },
    },
  },
  {
    id: 'forest',
    label: 'Emerald Green',
    tagline: 'Green and grounded',
    previews: {
      dark: {
        bg: '#050E0C',
        surface: '#0A1814',
        line: '#203E35',
        accent: '#34D399',
        ink: '#F0FDF8',
        muted: '#94B3A7',
      },
      light: {
        bg: '#F0F9F5',
        surface: '#FFFFFF',
        line: '#C8E4D5',
        accent: '#059669',
        ink: '#0A261C',
        muted: '#475569',
      },
    },
  },
  {
    id: 'ember',
    label: 'Amber',
    tagline: 'Warm evening light',
    previews: {
      dark: {
        bg: '#0F0906',
        surface: '#1A100B',
        line: '#442B1C',
        accent: '#FB923C',
        ink: '#FFF7ED',
        muted: '#B4A091',
      },
      light: {
        bg: '#FFF8F0',
        surface: '#FFFFFF',
        line: '#F1D6BC',
        accent: '#C26204',
        ink: '#2B190C',
        muted: '#6E5846',
      },
    },
  },
  {
    id: 'rose',
    label: 'Rose',
    tagline: 'Soft plum energy',
    previews: {
      dark: {
        bg: '#12080F',
        surface: '#1C0E18',
        line: '#4A2940',
        accent: '#FB7185',
        ink: '#FFF1F6',
        muted: '#B496A4',
      },
      light: {
        bg: '#FFF5F9',
        surface: '#FFFFFF',
        line: '#F2CCDC',
        accent: '#E11D48',
        ink: '#2D121E',
        muted: '#6E5260',
      },
    },
  },
  {
    id: 'mono',
    label: 'Monochrome',
    tagline: 'Quiet graphite',
    previews: {
      dark: {
        bg: '#080808',
        surface: '#131313',
        line: '#343434',
        accent: '#D4D4D8',
        ink: '#FAFAFA',
        muted: '#A3A3A3',
      },
      light: {
        bg: '#F7F7F8',
        surface: '#FFFFFF',
        line: '#D8D8DC',
        accent: '#3F3F46',
        ink: '#111113',
        muted: '#52525B',
      },
    },
  },
];

export const DEFAULT_PALETTE: PaletteId = 'midnight';

export function isPaletteId(value: unknown): value is PaletteId {
  return typeof value === 'string' && (PALETTE_IDS as readonly string[]).includes(value);
}

const PALETTE_HEX: Record<PaletteId, Record<ThemeMode, string>> = {
  midnight: { dark: '#0b101a', light: '#f4f7fc' },
  violet: { dark: '#09090B', light: '#F5F6FA' },
  ocean: { dark: '#050A14', light: '#F0F7FF' },
  forest: { dark: '#050E0C', light: '#F0F9F5' },
  ember: { dark: '#0F0906', light: '#FFF8F0' },
  rose: { dark: '#12080F', light: '#FFF5F9' },
  mono: { dark: '#080808', light: '#F7F7F8' },
  live: { dark: '#080f23', light: '#eef6ff' },
  bento: { dark: '#0b0a0d', light: '#f4f3f7' },
};

/** Browser chrome color for the active palette. */
export function paletteThemeColor(palette: PaletteId, mode: ThemeMode): string {
  return PALETTE_HEX[palette][mode];
}
