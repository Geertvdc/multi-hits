/**
 * A slot is a place between songs: 0 is before the first song, 1 is between the first and second,
 * and so on. `years` are sorted, oldest first.
 */
export function gapLabel(years: readonly number[], slot: number): string {
  const before = years[slot - 1];
  const after = years[slot];
  if (before === undefined && after === undefined) return 'First record';
  if (before === undefined) return `Before ${after}`;
  if (after === undefined) return `After ${before}`;
  if (before === after) return `Between two records from ${before}`;
  return `Between ${before} and ${after}`;
}

/**
 * How many steps an item moves aside for the opened gaps: away from each one, so the total width
 * stays equal. Songs sit at half positions: song 0 is between slot 0 and slot 1.
 */
export function stepsAside(position: number, openedSlots: readonly number[]): number {
  return openedSlots.reduce((steps, slot) => steps + Math.sign(position - slot), 0);
}

/** Sleeves shrink a little on narrow screens, so two always fit next to a gap. */
export function sleeveSizeFor(width: number): number {
  return Math.round(Math.min(136, Math.max(100, width * 0.32)));
}
