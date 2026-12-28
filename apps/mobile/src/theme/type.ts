import type { TextStyle } from 'react-native';

/** Each weight is its own family, so never combine these with `fontWeight`. */
export const fonts = {
  display: 'ArchivoBlack_400Regular',
  regular: 'Archivo_400Regular',
  semibold: 'Archivo_600SemiBold',
  bold: 'Archivo_700Bold',
} as const;

const poster = (fontSize: number, lineHeight: number, letterSpacing: number): TextStyle => ({
  fontFamily: fonts.display,
  fontSize,
  lineHeight,
  letterSpacing,
});

const text = (fontFamily: string, fontSize: number, lineHeight: number): TextStyle => ({
  fontFamily,
  fontSize,
  lineHeight,
});

export const typeScale = {
  /** One per screen: a year, a winner, the app name. */
  hero: poster(68, 66, -2.5),
  display: poster(44, 45, -1.4),
  title: poster(30, 33, -0.8),
  heading: poster(21, 26, -0.3),
  body: text(fonts.regular, 17, 25),
  strong: text(fonts.bold, 17, 25),
  label: text(fonts.bold, 15, 20),
  small: text(fonts.semibold, 13, 18),
} as const satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof typeScale;
