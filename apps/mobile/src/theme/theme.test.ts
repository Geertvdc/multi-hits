import { PLAYER_COLOURS } from '../../../../packages/protocol/src/types';
import {
  colours,
  contrast,
  decadeLabel,
  decadeThemes,
  playerColours,
  textPairs,
  THEMED_DECADES,
  themedDecade,
} from '.';

const READABLE = 4.5;

test('measures contrast like WCAG', () => {
  expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21);
  expect(contrast('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  expect(() => contrast('red', '#FFFFFF')).toThrow('red');
});

test.each(textPairs)('text %s is readable on %s', (text, background) => {
  expect(contrast(text, background)).toBeGreaterThanOrEqual(READABLE);
});

test('control borders stand out from every surface they sit on', () => {
  expect(contrast(colours.control, colours.background)).toBeGreaterThanOrEqual(3);
  expect(contrast(colours.control, colours.raised)).toBeGreaterThanOrEqual(3);
});

test.each(THEMED_DECADES)('text on the %s sleeve is readable', (decade) => {
  const theme = decadeThemes[decade];
  expect(contrast(theme.ink, theme.base)).toBeGreaterThanOrEqual(READABLE);
  expect(contrast(theme.accentInk, theme.accent)).toBeGreaterThanOrEqual(READABLE);
  expect(contrast(theme.onDark, colours.background)).toBeGreaterThanOrEqual(READABLE);
});

test('has a readable colour for every player colour the server hands out', () => {
  expect(Object.keys(playerColours)).toEqual([...PLAYER_COLOURS]);
  for (const { fill, ink } of Object.values(playerColours)) {
    expect(contrast(fill, ink)).toBeGreaterThanOrEqual(READABLE);
  }
});

test('years map to a themed decade and a short label', () => {
  expect([1932, 1959, 1960, 1999, 2000, 2031].map(themedDecade)).toEqual([
    1950, 1950, 1960, 1990, 2000, 2020,
  ]);
  expect([1950, 2000, 2010].map(decadeLabel)).toEqual(['50s', '00s', '10s']);
});
