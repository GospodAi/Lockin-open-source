import type { AccentColor, CardDensity, ThemeMode, UserAppearance } from '../types/workout';

export const DEFAULT_APPEARANCE: UserAppearance = {
  themeMode: 'obsidian',
  accentColor: 'emerald',
  cardDensity: 'standard',
};

export interface ThemePalette {
  id: ThemeMode;
  label: string;
  description: string;
  colorScheme: 'dark' | 'light';
  bgApp: string;
  bgAppTranslucent: string;
  bgCard: string;
  bgSurface: string;
  bgSurfaceHover: string;
  bgInset: string;
  borderSubtle: string;
  borderStrong: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  statusGreenText: string;
  statusRedText: string;
  statusAmberText: string;
  statusBlueText: string;
}

export const THEME_PALETTES: Record<ThemeMode, ThemePalette> = {
  obsidian: {
    id: 'obsidian',
    label: 'Obsidian',
    description: 'Deep black',
    colorScheme: 'dark',
    bgApp: '#0D100F',
    bgAppTranslucent: 'rgba(13, 16, 15, 0.90)',
    bgCard: '#151917',
    bgSurface: '#1F2522',
    bgSurfaceHover: '#29312C',
    bgInset: '#0D100F',
    borderSubtle: '#29312C',
    borderStrong: '#3A4740',
    textPrimary: '#FFFFFF',
    textSecondary: '#CCD4CF',
    textMuted: '#9AA8A0',
    statusGreenText: '#00E676',
    statusRedText: '#FF6961',
    statusAmberText: '#FF9F0A',
    statusBlueText: '#0A84FF',
  },
  carbon: {
    id: 'carbon',
    label: 'Carbon Slate',
    description: 'Neutral slate',
    colorScheme: 'dark',
    bgApp: '#171A21',
    bgAppTranslucent: 'rgba(23, 26, 33, 0.92)',
    bgCard: '#21252E',
    bgSurface: '#2B303C',
    bgSurfaceHover: '#353B49',
    bgInset: '#171A21',
    borderSubtle: '#323846',
    borderStrong: '#444B5D',
    textPrimary: '#F7F8FA',
    textSecondary: '#D8DDE7',
    textMuted: '#9EA6B5',
    statusGreenText: '#00E676',
    statusRedText: '#FF6961',
    statusAmberText: '#FF9F0A',
    statusBlueText: '#3B9EFF',
  },
  daylight: {
    id: 'daylight',
    label: 'Daylight',
    description: 'High-contrast light',
    colorScheme: 'light',
    bgApp: '#F2F4F8',
    bgAppTranslucent: 'rgba(242, 244, 248, 0.92)',
    bgCard: '#FFFFFF',
    bgSurface: '#E8ECF3',
    bgSurfaceHover: '#DCE2EC',
    bgInset: '#F5F7FA',
    borderSubtle: '#D6DCE6',
    borderStrong: '#BCC4D2',
    textPrimary: '#101318',
    textSecondary: '#2B313C',
    textMuted: '#5B6474',
    statusGreenText: '#008744',
    statusRedText: '#D62820',
    statusAmberText: '#B86600',
    statusBlueText: '#0066CC',
  },
};

export interface AccentDefinition {
  id: AccentColor;
  label: string;
  swatch: string;
  accentDark: string;
  accentLight: string;
  fgDark: string;
  fgLight: string;
  textDark: string;
  textLight: string;
  softDark: string;
  softLight: string;
}

export const ACCENT_DEFINITIONS: Record<AccentColor, AccentDefinition> = {
  emerald: {
    id: 'emerald',
    label: 'Emerald',
    swatch: '#00E676',
    accentDark: '#00E676',
    accentLight: '#00B85C',
    fgDark: '#0B0B0E',
    fgLight: '#FFFFFF',
    textDark: '#00E676',
    textLight: '#008744',
    softDark: 'rgba(0, 230, 118, 0.14)',
    softLight: 'rgba(0, 184, 92, 0.13)',
  },
  blue: {
    id: 'blue',
    label: 'Electric Blue',
    swatch: '#0A84FF',
    accentDark: '#0A84FF',
    accentLight: '#006CE0',
    fgDark: '#FFFFFF',
    fgLight: '#FFFFFF',
    textDark: '#3B9EFF',
    textLight: '#0062CC',
    softDark: 'rgba(10, 132, 255, 0.16)',
    softLight: 'rgba(0, 108, 224, 0.12)',
  },
  crimson: {
    id: 'crimson',
    label: 'Crimson',
    swatch: '#FF2D55',
    accentDark: '#FF2D55',
    accentLight: '#D91B42',
    fgDark: '#FFFFFF',
    fgLight: '#FFFFFF',
    textDark: '#FF5C7C',
    textLight: '#C9183D',
    softDark: 'rgba(255, 45, 85, 0.16)',
    softLight: 'rgba(217, 27, 66, 0.12)',
  },
  volt: {
    id: 'volt',
    label: 'Neon Volt',
    swatch: '#CCFF00',
    accentDark: '#CCFF00',
    accentLight: '#9AC700',
    fgDark: '#0B0B0E',
    fgLight: '#101318',
    textDark: '#CCFF00',
    textLight: '#5C7800',
    softDark: 'rgba(204, 255, 0, 0.15)',
    softLight: 'rgba(154, 199, 0, 0.18)',
  },
  stealth: {
    id: 'stealth',
    label: 'Stealth Monochrome',
    swatch: '#E5E5EA',
    accentDark: '#E5E5EA',
    accentLight: '#181A20',
    fgDark: '#0B0B0E',
    fgLight: '#FFFFFF',
    textDark: '#F2F2F7',
    textLight: '#181A20',
    softDark: 'rgba(229, 229, 234, 0.14)',
    softLight: 'rgba(24, 26, 32, 0.1)',
  },
};

export function normalizeAppearance(input?: Partial<UserAppearance> | null): UserAppearance {
  const themeMode: ThemeMode =
    input?.themeMode && input.themeMode in THEME_PALETTES ? input.themeMode : 'obsidian';
  const accentColor: AccentColor =
    input?.accentColor && input.accentColor in ACCENT_DEFINITIONS ? input.accentColor : 'emerald';
  const cardDensity: CardDensity = input?.cardDensity === 'compact' ? 'compact' : 'standard';
  return { themeMode, accentColor, cardDensity };
}

export function resolveAppearanceVars(appearance: UserAppearance): Record<string, string> {
  const normalized = normalizeAppearance(appearance);
  const theme = THEME_PALETTES[normalized.themeMode];
  const accent = ACCENT_DEFINITIONS[normalized.accentColor];
  const isLight = theme.colorScheme === 'light';

  return {
    '--bg-app': theme.bgApp,
    '--bg-app-translucent': theme.bgAppTranslucent,
    '--bg-card': theme.bgCard,
    '--bg-surface': theme.bgSurface,
    '--bg-surface-hover': theme.bgSurfaceHover,
    '--bg-inset': theme.bgInset,
    '--border-subtle': theme.borderSubtle,
    '--border-strong': theme.borderStrong,
    '--text-primary': theme.textPrimary,
    '--text-secondary': theme.textSecondary,
    '--text-muted': theme.textMuted,
    '--status-green-text': theme.statusGreenText,
    '--status-red-text': theme.statusRedText,
    '--status-amber-text': theme.statusAmberText,
    '--status-blue-text': theme.statusBlueText,
    '--accent': isLight ? accent.accentLight : accent.accentDark,
    '--accent-fg': isLight ? accent.fgLight : accent.fgDark,
    '--accent-text': isLight ? accent.textLight : accent.textDark,
    '--accent-soft': isLight ? accent.softLight : accent.softDark,
    '--color-scheme': theme.colorScheme,
  };
}

export function applyAppearanceToDocument(appearance: UserAppearance): void {
  if (typeof document === 'undefined') return;
  const normalized = normalizeAppearance(appearance);
  const vars = resolveAppearanceVars(normalized);
  const root = document.documentElement;
  root.dataset.theme = normalized.themeMode;
  root.dataset.accent = normalized.accentColor;
  root.dataset.density = normalized.cardDensity;
  root.style.colorScheme = vars['--color-scheme'];
  for (const [key, value] of Object.entries(vars)) {
    if (key !== '--color-scheme') {
      root.style.setProperty(key, value);
    }
  }
}
