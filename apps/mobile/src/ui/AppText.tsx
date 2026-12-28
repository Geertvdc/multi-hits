import { Text, type TextProps } from 'react-native';

import { colours, typeScale, type TextVariant } from '../theme';

const tones = {
  default: colours.text,
  muted: colours.textMuted,
  ink: colours.ink,
  signal: colours.signal,
  good: colours.good,
  bad: colours.bad,
} as const;

/** Poster sizes are already large, so they grow less with the phone's text size setting. */
const maxGrowth: Record<TextVariant, number> = {
  hero: 1.15,
  display: 1.2,
  title: 1.3,
  heading: 1.5,
  body: 2,
  strong: 2,
  label: 1.8,
  small: 1.8,
};

const headings: readonly TextVariant[] = ['hero', 'display', 'title', 'heading'];

export type AppTextProps = TextProps & {
  variant?: TextVariant;
  tone?: keyof typeof tones;
  align?: 'left' | 'center' | 'right';
  /** Poster variants are announced as headings, unless this is false. */
  heading?: boolean;
};

export function AppText({
  variant = 'body',
  tone = 'default',
  align,
  heading = headings.includes(variant),
  style,
  ...rest
}: AppTextProps) {
  const { children } = rest;
  // Screen readers would glue the words around a line break together: "Phonein themiddle".
  const spoken =
    typeof children === 'string' && children.includes('\n')
      ? children.replaceAll('\n', ' ')
      : undefined;
  return (
    <Text
      accessibilityLabel={spoken}
      accessibilityRole={heading ? 'header' : undefined}
      maxFontSizeMultiplier={maxGrowth[variant]}
      style={[typeScale[variant], { color: tones[tone] }, align && { textAlign: align }, style]}
      {...rest}
    />
  );
}
