/** The answer comes in steps, so there is a moment to hold your breath. Milliseconds from the start. */
export const REVEAL_AT = {
  /** The hidden sleeve lands. */
  sleeve: 0,
  flip: 500,
  year: 820,
  verdict: 1000,
  /** Points, bets, confetti and buttons. */
  score: 1100,
} as const;

export type RevealStep = keyof typeof REVEAL_AT;
export const REVEAL_STEPS = Object.keys(REVEAL_AT) as readonly RevealStep[];

export const hasReached = (step: RevealStep, wanted: RevealStep): boolean =>
  REVEAL_AT[step] >= REVEAL_AT[wanted];
