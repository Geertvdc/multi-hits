import rawSongs from './songs.json';

export const GENRES = ['pop', 'rock', 'hip-hop', 'soul-rnb', 'dance'] as const;
export type Genre = (typeof GENRES)[number];

export interface Song {
  /** Spotify track ID. */
  readonly id: string;
  readonly uri: string;
  readonly title: string;
  /** All performers, separated by commas. */
  readonly artist: string;
  /** Year of the original release, not of the album on Spotify. */
  readonly year: number;
  readonly genres: readonly Genre[];
}

export const songs = rawSongs as readonly Song[];

export const decadeOf = (year: number): number => Math.floor(year / 10) * 10;

export const DECADES: readonly number[] = [
  ...new Set(songs.map(({ year }) => decadeOf(year))),
].sort((a, b) => a - b);

export interface SongFilter {
  /** Empty means every decade. */
  readonly decades?: readonly number[];
  /** Empty means every genre. A song matches when it has at least one of them. */
  readonly genres?: readonly Genre[];
}

/** Picks the matching songs, in list order. */
export function filterSongs({ decades = [], genres = [] }: SongFilter, from = songs): Song[] {
  return from.filter(
    (song) =>
      (decades.length === 0 || decades.includes(decadeOf(song.year))) &&
      (genres.length === 0 || song.genres.some((genre) => genres.includes(genre))),
  );
}

export const countSongs = (filter: SongFilter, from = songs): number =>
  filterSongs(filter, from).length;

export const songById = (id: string, from = songs): Song | undefined =>
  from.find((song) => song.id === id);
