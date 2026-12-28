/** Whole seconds to show: a started second still counts, and it never goes below zero. */
export const secondsLeft = (milliseconds: number): number =>
  Math.max(0, Math.ceil(milliseconds / 1000));

/** Seconds at which screen readers hear the time. */
export const SPOKEN_SECONDS: readonly number[] = [30, 10, 5];
