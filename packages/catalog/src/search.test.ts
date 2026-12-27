import { describe, expect, test } from 'vitest';

import { idsOf, longestRun, makeSong, makeSongs } from './fixtures';
import { searchSongs } from './search';
import { countSongs, decadeOf, songById } from './songs';

const songs = [
  makeSong('halo', { title: 'Halo', artist: 'Beyoncé', year: 2008 }),
  makeSong('acdc', { title: 'Back in Black', artist: 'AC/DC' }),
  makeSong('rhapsody', { title: 'Bohemian Rhapsody', artist: 'Queen', year: 1975 }),
  makeSong('dancing', { title: 'Dancing Queen', artist: 'ABBA', year: 1976 }),
  makeSong('killer', { title: 'Killer Queen', artist: 'Queen', year: 1974 }),
  makeSong('stop', { title: "Don't Stop Me Now", artist: 'Queen', year: 1978 }),
  makeSong('pink', { title: 'So What', artist: 'P!nk', year: 2008 }),
  makeSong('on', { title: 'Take On Me', artist: 'a-ha', year: 1985 }),
];
const search = (query: string, limit?: number) => idsOf(searchSongs(query, limit, songs));

describe('search', () => {
  test.each([
    ['beyonce', 'halo'],
    ['BEYONCÉ', 'halo'],
    ['acdc', 'acdc'],
    ['ac dc', 'acdc'],
    ['dont stop', 'stop'],
    ['don’t stop', 'stop'],
    ['pink', 'pink'],
    ['p!nk', 'pink'],
    ['aha', 'on'],
    ['rhap', 'rhapsody'],
    ['queen bohem', 'rhapsody'],
  ])('%s finds %s', (query, id) => {
    expect(search(query)[0]).toBe(id);
  });

  test('puts an exact artist before a word in a title', () => {
    expect(search('queen')).toEqual(['rhapsody', 'killer', 'stop', 'dancing']);
  });

  test('respects the limit and finds nothing for nonsense', () => {
    expect(search('queen', 2)).toHaveLength(2);
    expect(search('queen', 0)).toEqual([]);
    expect(search('zzzz')).toEqual([]);
  });

  test('without a query suggests different artists and decades, always the same', () => {
    const many = [
      ...makeSongs(10, 'x', { artist: 'Same', year: 1990 }),
      ...makeSongs(4, 'y', { year: 1970 }),
      ...makeSongs(4, 'z', { year: 2010 }),
    ];
    const result = searchSongs('  ', 9, many);
    expect(new Set(result.map(({ artist }) => artist)).size).toBe(9);
    expect(longestRun(result, (a, b) => decadeOf(a.year) === decadeOf(b.year))).toBeLessThan(5);
    expect(searchSongs('', 9, many)).toEqual(result);
  });
});

test('counts and finds songs', () => {
  expect(countSongs({}, songs)).toBe(8);
  expect(countSongs({ decades: [1970], genres: ['pop'] }, songs)).toBe(4);
  expect(countSongs({ genres: ['dance'] }, songs)).toBe(0);
  expect(songById('halo', songs)?.title).toBe('Halo');
  expect(songById('nope', songs)).toBeUndefined();
});
