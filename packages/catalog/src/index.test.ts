import { describe, expect, test } from 'vitest';

import { DECADES, decadeOf, filterSongs, GENRES, songs } from './index';

describe('song list', () => {
  test('is large enough and has no duplicates', () => {
    expect(songs.length).toBeGreaterThanOrEqual(200);
    expect(new Set(songs.map(({ id }) => id)).size).toBe(songs.length);
    const names = songs.map(({ title, artist }) => `${title} / ${artist}`.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  test.each(songs.map((song) => [song.title, song] as const))('%s is complete', (_, song) => {
    expect(song.id).toMatch(/^[A-Za-z0-9]{22}$/);
    expect(song.uri).toBe(`spotify:track:${song.id}`);
    expect(song.title.trim()).not.toBe('');
    expect(song.artist.trim()).not.toBe('');
    expect(song.year).toBeGreaterThanOrEqual(1950);
    expect(song.year).toBeLessThanOrEqual(new Date().getFullYear());
    expect(song.genres.length).toBeGreaterThan(0);
    expect(song.genres.every((genre) => GENRES.includes(genre))).toBe(true);
  });
});

describe('filtering', () => {
  test('without choices returns everything', () => {
    expect(filterSongs({})).toHaveLength(songs.length);
  });

  test('combines decades and genres', () => {
    const result = filterSongs({ decades: [1980], genres: ['rock'] });
    expect(result.length).toBeGreaterThan(0);
    for (const song of result) {
      expect(decadeOf(song.year)).toBe(1980);
      expect(song.genres).toContain('rock');
    }
  });

  test('decades are listed in order', () => {
    expect([...DECADES]).toEqual([...DECADES].sort((a, b) => a - b));
  });
});
