/**
 * The same names as PLAYER_COLOURS in packages/protocol; a test keeps them equal.
 * Never use a player colour alone: always show initials or a name with it.
 */
export const playerColours = {
  coral: { fill: '#FF7A6B', ink: '#14110F' },
  amber: { fill: '#FFC233', ink: '#14110F' },
  lime: { fill: '#BEE83A', ink: '#14110F' },
  mint: { fill: '#6BE6AE', ink: '#14110F' },
  sky: { fill: '#4FB4FF', ink: '#14110F' },
  violet: { fill: '#6A48E8', ink: '#FFFFFF' },
  pink: { fill: '#FF66AE', ink: '#14110F' },
  sand: { fill: '#CDB288', ink: '#14110F' },
  teal: { fill: '#0B746C', ink: '#FFFFFF' },
  orange: { fill: '#FF8B1A', ink: '#14110F' },
  lilac: { fill: '#CDABFF', ink: '#14110F' },
  ice: { fill: '#CFF0FA', ink: '#14110F' },
} as const;

export type PlayerColourName = keyof typeof playerColours;
