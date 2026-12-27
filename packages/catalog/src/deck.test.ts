import { describe, expect, test } from 'vitest';

import { buildDeck, type DeckSeat, type DeckSettings, ENCORE_ROUNDS, neededSongs } from './deck';
import { idsOf, longestRun, makeSong, makeSongs, seeded, SEEDS } from './fixtures';
import { countSongs, decadeOf, GENRES, type Song } from './songs';

const settings: DeckSettings = {
  mode: 'timeline',
  decades: [],
  genres: [],
  mix: 'catalogue',
  rounds: 10,
  songsToWin: 7,
};
const sameDecade = (a: Song, b: Song) => decadeOf(a.year) === decadeOf(b.year);

test('needed songs depend on the mode', () => {
  expect(neededSongs({ ...settings, mode: 'timeline' }, 4)).toBe(42);
  expect(neededSongs({ ...settings, mode: 'timeline', songsToWin: 5 }, 3)).toBe(23);
  expect(neededSongs({ ...settings, mode: 'year' }, 4)).toBe(10);
  expect(neededSongs({ ...settings, mode: 'whose' }, 4)).toBe(10);
});

test('the real list is large enough for every length, and for every genre at a usual length', () => {
  const longest = { ...settings, songsToWin: 15, rounds: 20 };
  expect(neededSongs(longest, 6)).toBeLessThanOrEqual(countSongs({}));
  expect(neededSongs({ ...longest, mode: 'year' }, 12)).toBeLessThanOrEqual(countSongs({}));
  for (const genre of GENRES) {
    const usual = neededSongs({ ...settings, songsToWin: 5 }, 6);
    expect(countSongs({ genres: [genre] }), genre).toBeGreaterThanOrEqual(usual);
  }
});

describe('catalogue', () => {
  const songs = [
    ...makeSongs(30, 'a', { year: 1984 }),
    ...makeSongs(10, 'b', { year: 1995, genres: ['rock'] }),
    ...makeSongs(6, 'c', { year: 2003 }),
  ];

  test.each(SEEDS)('has every song once, decades spread (seed %i)', (seed) => {
    const deck = buildDeck({ settings, seats: [], songs, random: seeded(seed) });
    expect(idsOf(deck).sort()).toEqual(idsOf(songs).sort());
    expect(longestRun(deck, sameDecade)).toBeLessThanOrEqual(2);
  });

  test('applies the filter and differs per game', () => {
    const build = (seed: number, change: Partial<DeckSettings> = {}) =>
      idsOf(
        buildDeck({
          settings: { ...settings, ...change },
          seats: [],
          songs,
          random: seeded(seed),
        }),
      );
    expect(build(1, { genres: ['rock'] })).toHaveLength(10);
    expect(build(1, { decades: [2000] })).toHaveLength(6);
    expect(build(1, { decades: [1950] })).toEqual([]);
    expect(build(1)).toEqual(build(1));
    expect(build(1)).not.toEqual(build(2));
  });
});

describe('taste', () => {
  const taste: DeckSettings = { ...settings, mix: 'taste' };
  const songs = [
    ...makeSongs(20, 'shared', { artist: 'Guest, Beyoncé', year: 2005 }),
    ...makeSongs(20, 'picked', { artist: 'Solo', year: 1995 }),
    ...makeSongs(60, 'other', { year: 1985 }),
    makeSong('solo2', { artist: 'BEYONCE', genres: ['rock'] }),
  ];
  const seats: DeckSeat[] = [
    { id: 'p1', favourites: ['shared0', 'picked0', 'picked1', 'unknown'] },
    { id: 'p2', favourites: ['solo2'] },
    { id: 'p3' },
  ];
  const count = (deck: readonly Song[], prefix: string) =>
    deck.filter(({ id }) => id.startsWith(prefix)).length;

  test.each(SEEDS)('mixes 60, 30 and 10 percent, interleaved (seed %i)', (seed) => {
    const deck = buildDeck({
      settings: { ...taste, genres: ['pop'] },
      seats,
      songs,
      random: seeded(seed),
    });
    const start = deck.slice(0, 30);
    expect([count(start, 'shared'), count(start, 'picked'), count(start, 'other')]).toEqual([
      18, 9, 3,
    ]);
    const tier = ({ id }: Song) => id.replace(/\d+$/, '');
    expect(longestRun(start, (a, b) => tier(a) === tier(b))).toBeLessThanOrEqual(4);
    expect(new Set(deck).size).toBe(100);
    expect(deck).toHaveLength(100);
  });

  test('fills gaps when no artist is shared', () => {
    const deck = buildDeck({ settings: taste, seats: seats.slice(0, 1), songs, random: seeded(3) });
    expect(deck).toHaveLength(songs.length);
    expect(count(deck.slice(0, 10), 'other')).toBe(7);
  });

  test('without favourites equals the catalogue', () => {
    const none = [{ id: 'p1' }, { id: 'p2', favourites: ['unknown'] }];
    expect(buildDeck({ settings: taste, seats: none, songs, random: seeded(5) })).toEqual(
      buildDeck({ settings, seats: none, songs, random: seeded(5) }),
    );
  });
});

describe('whose', () => {
  const songs = [
    ...makeSongs(10, 'a'),
    ...makeSongs(10, 'b'),
    ...makeSongs(10, 'c'),
    makeSong('all'),
  ];
  const own = (prefix: string, count: number) =>
    Array.from({ length: count }, (_, i) => `${prefix}${i}`);
  const build = (favourites: readonly (readonly string[])[], rounds: number, seed: number) =>
    idsOf(
      buildDeck({
        settings: { ...settings, mode: 'whose', rounds, decades: [1950], genres: ['dance'] },
        seats: favourites.map((ids, i) => ({ id: `p${i}`, favourites: ids })),
        songs,
        random: seeded(seed),
      }),
    );
  /** The most songs in a row that one player picked. */
  const longest = (deck: readonly string[], favourites: readonly (readonly string[])[]) =>
    Math.max(
      ...favourites.map((ids) => {
        const flags = deck.map((id) => ids.includes(id));
        return longestRun(flags, (a, b) => a && b);
      }),
    );

  test.each(SEEDS)('spreads songs evenly and ignores the filter (seed %i)', (seed) => {
    const favourites = [own('a', 10), own('b', 5), own('c', 3)];
    const deck = build(favourites, 9, seed);
    // The songs for an encore come on top, and leave the normal rounds even.
    expect(new Set(deck).size).toBe(9 + ENCORE_ROUNDS);
    for (const ids of favourites) {
      expect(deck.slice(0, 9).filter((id) => ids.includes(id))).toHaveLength(3);
    }
    expect(longest(deck, favourites)).toBeLessThanOrEqual(2);
  });

  test.each(SEEDS)('avoids three in a row when one player has most songs (seed %i)', (seed) => {
    const favourites = [own('a', 8), own('b', 2), own('c', 1)];
    const deck = build(favourites, 20, seed);
    expect(deck).toHaveLength(11);
    expect(longest(deck, favourites)).toBeLessThanOrEqual(2);
  });

  test.each(SEEDS)('avoids three in a row with shared favourites (seed %i)', (seed) => {
    const favourites = [
      ['all', ...own('a', 4)],
      ['all', 'a0', ...own('b', 3)],
      ['all', 'b0', ...own('c', 3)],
    ];
    const deck = build(favourites, 20, seed);
    expect(deck).toHaveLength(11);
    expect(longest(deck, favourites)).toBeLessThanOrEqual(2);
  });

  test('includes shared songs once and ignores unknown and repeated IDs', () => {
    expect(build([['all', 'all', 'nope'], ['all'], ['all', 'a1']], 10, 1).sort()).toEqual([
      'a1',
      'all',
    ]);
    expect(build([['all'], [], ['nope']], 10, 1)).toEqual(['all']);
    expect(build([[], []], 10, 1)).toEqual([]);
  });
});
