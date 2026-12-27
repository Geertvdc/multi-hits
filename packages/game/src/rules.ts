/** Rules that need no session: where songs belong and what answers are worth. */

export const STARTING_TOKENS = 2;
export const MAX_TOKENS = 5;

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
