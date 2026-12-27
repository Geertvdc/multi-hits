import {
  countSongs,
  type Genre,
  neededSongs,
  type Song,
  songs as allSongs,
} from '@multi-hits/catalog';
import {
  contestantCount,
  isTimelineMode,
  LIMITS,
  type Mode,
  type Settings,
} from '@multi-hits/game';

import { decadeLabel } from '../theme';
import { upperFirst } from './game';

export const MODE_NAMES: Record<Mode, string> = {
  timeline: 'Timeline',
  year: 'Closest year',
  whose: 'Whose song?',
  teamTimeline: 'Team Timeline',
  tugOfWar: 'Tug of war',
  proveIt: 'Prove it',
};

/** What a score counts. */
export const scoreUnit = (mode: Mode): string =>
  isTimelineMode(mode) ? 'records' : mode === 'tugOfWar' ? 'steps' : 'points';

export const GENRE_NAMES: Record<Genre, string> = {
  pop: 'Pop',
  rock: 'Rock',
  'hip-hop': 'Hip-hop',
  'soul-rnb': 'Soul and R&B',
  dance: 'Dance',
};

/** "All decades, every genre" or "80s, 90s, Pop". */
export const musicText = ({ decades, genres }: Pick<Settings, 'decades' | 'genres'>): string =>
  [
    decades.length === 0 ? 'All decades' : decades.map(decadeLabel).join(', '),
    genres.length === 0 ? 'every genre' : genres.map((genre) => GENRE_NAMES[genre]).join(', '),
  ].join(', ');

/** Rough playing time on a timeline, to the nearest five minutes. */
export const timelineMinutes = (mode: Mode, songsToWin: number, playerCount: number): number =>
  Math.max(5, Math.round((contestantCount(mode, playerCount) * (songsToWin - 1) * 1.5) / 5) * 5);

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
  return shortage(settings, found, needed);
}

/** "This game needs 36 songs and 19 match. Add another decade or lower the records to win." */
export function shortage(settings: Settings, found: number, needed: number): string {
  const { decades, genres, mode } = settings;
  const more = [decades.length > 0 && 'decade', genres.length > 0 && 'genre']
    .filter(Boolean)
    .join(' or ');
  const lower = `lower the ${isTimelineMode(mode) ? 'records to win' : 'number of rounds'}`;
  return `This game needs ${needed} songs and ${found} ${found === 1 ? 'matches' : 'match'}. ${
    more ? `Add another ${more} or ${lower}.` : `${upperFirst(lower)}.`
  }`;
}

/** Why this number of players does not fit the mode, or null. */
export function playerProblem(mode: Mode, playerCount: number): string | null {
  const { min, max } = LIMITS.players[mode];
  if (playerCount < min) return `${MODE_NAMES[mode]} needs at least ${min} players.`;
  if (playerCount > max) return `${MODE_NAMES[mode]} is for up to ${max} players.`;
  return null;
}
