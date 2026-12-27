export const space = { xxs: 4, xs: 8, s: 12, m: 16, l: 24, xl: 32, xxl: 48 } as const;

/** Printed cardboard has nearly square corners; only discs are round. */
export const radii = { sleeve: 2, control: 5, sheet: 10, disc: 9999 } as const;

/** Smallest size of anything that can be tapped. */
export const HIT = 44;

/** Widest a screen's content gets. */
export const CONTENT_WIDTH = 560;
/** From here there is room for the record shelves next to the content. */
export const WIDE = 760;

export const motion = {
  /** Button going down. */
  press: 60,
  /** Button coming back up. */
  release: 140,
  quick: 180,
  move: 320,
  reveal: 620,
  /** One turn of a record. A real 33 rpm single turn takes 1800 ms. */
  turn: 1800,
  /** Confetti for a round, and for the whole game. */
  cheer: 1800,
  celebrate: 3200,
} as const;
