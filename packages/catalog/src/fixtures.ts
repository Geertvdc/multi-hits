/** Only for tests. */
import type { Random } from './shuffle';
import type { Song } from './songs';

export const makeSong = (id: string, song: Partial<Song> = {}): Song => ({
  id,
  uri: `spotify:track:${id}`,
  title: `Title ${id}`,
  artist: `Artist ${id}`,
  year: 1980,
  genres: ['pop'],
  ...song,
});

export const makeSongs = (count: number, prefix: string, song: Partial<Song> = {}): Song[] =>
  Array.from({ length: count }, (_, i) => makeSong(`${prefix}${i}`, song));

export function seeded(seed: number): Random {
  let state = seed + 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

export const SEEDS = Array.from({ length: 50 }, (_, i) => i * 7919);

export const idsOf = (songs: readonly Song[]): string[] => songs.map(({ id }) => id);

/** Length of the longest series of neighbours for which `same` holds. */
export function longestRun<T>(items: readonly T[], same: (a: T, b: T) => boolean): number {
  let longest = 0;
  let run = 0;
  items.forEach((item, i) => {
    const previous = items[i - 1];
    run = i > 0 && same(previous as T, item) ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  return longest;
}
