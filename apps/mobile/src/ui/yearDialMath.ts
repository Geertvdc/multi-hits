/** Width of one year on the tape. */
export const YEAR_WIDTH = 13;

export const clampYear = (year: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(year)));

/** Reads a typed year. Null while it is incomplete or outside the range. */
export function parseYear(text: string, min: number, max: number): number | null {
  if (!/^\d{4}$/.test(text)) return null;
  const year = Number(text);
  return year >= min && year <= max ? year : null;
}

/** Position of the tape that puts a year under the needle. */
export function offsetOfYear(year: number, min: number): number {
  'worklet';
  return (min - year) * YEAR_WIDTH;
}

/** The year under the needle, also when the tape is pulled past an end. */
export function yearAtOffset(offset: number, min: number, max: number): number {
  'worklet';
  return Math.min(max, Math.max(min, min + Math.round(-offset / YEAR_WIDTH)));
}
