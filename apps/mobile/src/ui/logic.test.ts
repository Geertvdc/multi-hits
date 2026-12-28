import { secondsLeft } from './countdown';
import { initials } from './initials';
import { seededRandom } from './sleeves/random';
import { gapLabel, sleeveSizeFor, stepsAside } from './timelineSlots';
import { clampYear, offsetOfYear, parseYear, YEAR_WIDTH, yearAtOffset } from './yearDialMath';

describe('gapLabel', () => {
  const years = [1967, 1984, 1991, 1991, 2003];

  test.each([
    [0, 'Before 1967'],
    [1, 'Between 1967 and 1984'],
    [3, 'Between two records from 1991'],
    [5, 'After 2003'],
  ])('slot %i is "%s"', (slot, label) => {
    expect(gapLabel(years, slot)).toBe(label);
  });

  test('works for one record and for none', () => {
    expect([0, 1].map((slot) => gapLabel([1984], slot))).toEqual(['Before 1984', 'After 1984']);
    expect(gapLabel([], 0)).toBe('First record');
  });
});

test('records move away from every opened gap, and the opened gap stays', () => {
  const positions = [0, 0.5, 1, 1.5, 2];
  expect(positions.map((position) => stepsAside(position, [1]))).toEqual([-1, -1, 0, 1, 1]);
  expect(positions.map((position) => stepsAside(position, [0, 2]))).toEqual([-1, 0, 0, 0, 1]);
  expect(positions.map((position) => stepsAside(position, []))).toEqual([0, 0, 0, 0, 0]);
});

test('two records and an opened gap fit on a phone of 320 points', () => {
  const opened = 44 + 2 * 32;
  expect(2 * sleeveSizeFor(320) + opened).toBeLessThanOrEqual(320);
});

describe('year dial', () => {
  test('keeps years within the range', () => {
    expect([1900, 1984, 2100].map((year) => clampYear(year, 1950, 2026))).toEqual([
      1950, 1984, 2026,
    ]);
  });

  test('only accepts a complete year within the range', () => {
    const read = (text: string) => parseYear(text, 1950, 2026);
    expect(['1984', '198', '', '1949', '2027', '19a4'].map(read)).toEqual([
      1984,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  test('every year is under the needle at its own position', () => {
    for (let year = 1950; year <= 2026; year++) {
      const offset = offsetOfYear(year, 1950);
      expect(yearAtOffset(offset, 1950, 2026)).toBe(year);
      expect(yearAtOffset(offset + YEAR_WIDTH * 0.4, 1950, 2026)).toBe(year);
    }
  });

  test('pulling past an end stays on the last year', () => {
    expect(yearAtOffset(80, 1950, 2026)).toBe(1950);
    expect(yearAtOffset(offsetOfYear(2026, 1950) - 80, 1950, 2026)).toBe(2026);
  });
});

test('initials', () => {
  expect(['Anna Bos', 'kim', ' J ', 'Bram de Wit', ''].map(initials)).toEqual([
    'AB',
    'KI',
    'J',
    'BD',
    '?',
  ]);
});

test('a started second still counts', () => {
  expect([4001, 4000, 1, 0, -500].map(secondsLeft)).toEqual([5, 4, 1, 0, 0]);
});

test('the same seed always gives the same sleeve', () => {
  const draw = (seed: string) => {
    const random = seededRandom(seed);
    return [random.between(0, 1), random.whole(1, 100), random.pick(['a', 'b', 'c'])];
  };
  expect(draw('song')).toEqual(draw('song'));
  expect(draw('song')).not.toEqual(draw('sonh'));
});
