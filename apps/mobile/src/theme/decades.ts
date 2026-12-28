export interface DecadeTheme {
  /** Sleeve background. */
  readonly base: string;
  /** The strong partner of `base`. */
  readonly accent: string;
  /** A small third colour, for decoration only. */
  readonly extra: string;
  /** Text on `base`. */
  readonly ink: string;
  /** Text on `accent`. */
  readonly accentInk: string;
  /** This decade's colour as text on the app background. */
  readonly onDark: string;
}

const DARK = '#14110F';

export const decadeThemes = {
  1950: theme('#25B3A2', '#FFE7B8', '#F0562F', DARK, DARK),
  1960: theme('#F4402F', '#FFF3DF', '#14110F', DARK, DARK),
  1970: theme('#F79020', '#5F2010', '#FFD479', DARK, '#FFE3B0'),
  1980: theme('#FF4F93', '#10204A', '#35E0E6', DARK, '#FFD0E2'),
  1990: theme('#D3EC2B', '#2536B8', '#FF6A2B', DARK, '#F3FBC4'),
  2000: theme('#BCCBD8', '#1D4A6B', '#FFFFFF', DARK, '#F1F6FA'),
  2010: theme('#4C86FF', '#FFC4B0', '#F8EEDF', DARK, DARK),
  2020: theme('#17A35B', '#FFB9E4', '#FFE94D', DARK, DARK),
} as const satisfies Record<number, DecadeTheme>;

function theme(
  base: string,
  accent: string,
  extra: string,
  ink: string,
  accentInk: string,
): DecadeTheme {
  return { base, accent, extra, ink, accentInk, onDark: base };
}

export type Decade = keyof typeof decadeThemes;
export const THEMED_DECADES = Object.keys(decadeThemes).map(Number) as readonly Decade[];

/** Years outside the 1950s to 2020s borrow the nearest decade. */
export function themedDecade(year: number): Decade {
  const decade = Math.floor(year / 10) * 10;
  return Math.min(2020, Math.max(1950, decade)) as Decade;
}

export const decadeTheme = (year: number): DecadeTheme => decadeThemes[themedDecade(year)];

/** 1950 → "50s", 2000 → "00s". */
export const decadeLabel = (decade: number): string => `${String(decade % 100).padStart(2, '0')}s`;
