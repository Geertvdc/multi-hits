/** Rules that need no session: where songs belong and what answers are worth. */
import { isTeamMode } from './teams';
import { LIMITS, type Mode, type Settings } from './types';

export const STARTING_TOKENS = 2;
/** Tug of war: how far ahead a team must be to pull the rope over the line. */
export const ROPE_STEPS = 4;
/** Prove it: the widest bid, in years. */
export const MAX_BID = 10;
export const MAX_TOKENS = 5;

/**
 * A length that takes about half an hour. `songsToWin` counts on a timeline, `rounds` in the others.
 * Player counts outside the limits of the mode count as the nearest one that fits.
 */
export function suggestedLength(
  mode: Mode,
  players: number,
): Pick<Settings, 'songsToWin' | 'rounds'> {
  // Two teams talk about every song, which takes longer than two players.
  if (isTeamMode(mode)) return { songsToWin: 7, rounds: 12 };
  const { min, max } = LIMITS.players[mode];
  const count = Math.min(max, Math.max(min, players));
  return {
    songsToWin: count <= 2 ? 10 : count === 3 ? 8 : count === 4 ? 6 : 5,
    rounds: count <= 6 ? 10 : 8,
  };
}

interface Dated {
  readonly year: number;
}

/**
 * A slot is a place in a timeline: 0 is before the first song, 1 is between the first and second,
 * and so on. Songs from the same year may go in either order.
 */
export function isCorrectSlot(timeline: readonly Dated[], song: Dated, slot: number): boolean {
  const before = timeline[slot - 1]?.year ?? -Infinity;
  const after = timeline[slot]?.year ?? Infinity;
  return before <= song.year && song.year <= after;
}

export function insertByYear<S extends Dated>(timeline: readonly S[], song: S): S[] {
  return [...timeline, song].sort((a, b) => a.year - b.year);
}

/** Points in Closest year. */
export function yearPoints(guess: number, year: number): number {
  const off = Math.abs(guess - year);
  if (off === 0) return 5;
  if (off === 1) return 3;
  if (off <= 3) return 2;
  return off <= 5 ? 1 : 0;
}
