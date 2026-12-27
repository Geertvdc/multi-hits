import {
  countSongs,
  type Genre,
  neededSongs,
  type Song,
  songs as allSongs,
} from '@multi-hits/catalog';
import { LIMITS, type Mode, type Settings } from '@multi-hits/game';

export const MODE_NAMES: Record<Mode, string> = {
  timeline: 'Timeline',
  year: 'Closest year',
  whose: 'Whose song?',
};

export const GENRE_NAMES: Record<Genre, string> = {
  pop: 'Pop',
  rock: 'Rock',
  'hip-hop': 'Hip-hop',
  'soul-rnb': 'Soul and R&B',
  dance: 'Dance',
};

/** A length that takes about half an hour. */
export function suggestedLength(playerCount: number): Pick<Settings, 'songsToWin' | 'rounds'> {
  const songsToWin = playerCount <= 2 ? 10 : playerCount === 3 ? 8 : playerCount === 4 ? 6 : 5;
  return { songsToWin, rounds: playerCount <= 6 ? 10 : 8 };
}

/** Rough playing time of Timeline, to the nearest five minutes. */
export const timelineMinutes = (songsToWin: number, playerCount: number): number =>
  Math.max(5, Math.round((playerCount * (songsToWin - 1) * 1.5) / 5) * 5);

/** Songs that fit the settings. Whose song only uses the players' own favourites. */
export const matchingSongs = (settings: Settings, from: readonly Song[] = allSongs): number =>
  countSongs(settings, from);

/** Why there is not enough music for a game with these settings, or null. */
export function songProblem(
  settings: Settings,
  playerCount: number,
  from: readonly Song[] = allSongs,
): string | null {
  if (settings.mode === 'whose') return null;
  const found = matchingSongs(settings, from);
  const needed = neededSongs(settings, Math.max(playerCount, LIMITS.players[settings.mode].min));
  if (found >= needed) return null;
  if (from.length < needed) return `There are only ${from.length} songs in the crate.`;
  const isFiltered = settings.decades.length > 0 || settings.genres.length > 0;
  const shorter = settings.mode === 'timeline' ? 'play for fewer records' : 'play fewer rounds';
  return `This game needs ${needed}. ${
    isFiltered ? `Add a decade or a genre, or ${shorter}.` : `Try to ${shorter}.`
  }`;
}

/** Why this number of players does not fit the mode, or null. */
export function playerProblem(mode: Mode, playerCount: number): string | null {
  const { min, max } = LIMITS.players[mode];
  if (playerCount < min) return `${MODE_NAMES[mode]} needs at least ${min} players.`;
  if (playerCount > max) return `${MODE_NAMES[mode]} is for up to ${max} players.`;
  return null;
}
