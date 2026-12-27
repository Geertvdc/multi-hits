/** Shared contract for all modes. Screens and the server depend on it; change it with care. */
import type { Genre, Song } from '@multi-hits/catalog';

export type Mode = 'timeline' | 'year' | 'whose' | 'teamTimeline' | 'tugOfWar' | 'proveIt';

/** Modes in which two teams play against each other. */
export const TEAM_MODES = [
  'teamTimeline',
  'tugOfWar',
  'proveIt',
] as const satisfies readonly Mode[];

/** Like the two sides of a record. */
export const TEAM_IDS = ['A', 'B'] as const;
export type TeamId = (typeof TEAM_IDS)[number];

export interface Settings {
  readonly mode: Mode;
  /** Timeline and Team Timeline only. */
  readonly songsToWin: number;
  /** Closest year and Whose song only. */
  readonly rounds: number;
  /** Empty means all. */
  readonly decades: readonly number[];
  /** Empty means all. */
  readonly genres: readonly Genre[];
  /** `taste` favours artists that several players picked. */
  readonly mix: 'catalogue' | 'taste';
  readonly answerSeconds: 30 | 60 | null;
}

export type Action =
  | { readonly type: 'place'; readonly slot: number }
  | { readonly type: 'challenge'; readonly slot: number }
  /** This player does not challenge. */
  | { readonly type: 'pass' }
  | { readonly type: 'guessYear'; readonly year: number }
  | { readonly type: 'guessOwner'; readonly playerId: string }
  /**
   * Teams only: shows your team what you would answer, while someone else decides. A slot, or null
   * for not betting. In Prove it: a bid, null for "Prove it!", or the year.
   */
  | { readonly type: 'suggest'; readonly answer: number | null }
  /** Prove it: "we can name the year, give or take this many years". Lower than the last bid. */
  | { readonly type: 'bid'; readonly years: number }
  /** Prove it: the other team has to name the year now. */
  | { readonly type: 'doubt' }
  | { readonly type: 'reveal' }
  | { readonly type: 'awardBonus' }
  | { readonly type: 'next' }
  /** Replaces a song that cannot be played, at no cost. */
  | { readonly type: 'skipSong' };

export type ActionType = Action['type'];

export interface PlayerSeat {
  readonly id: string;
  readonly name: string;
  /** Song IDs. Needed for Whose song and the taste mix. */
  readonly favourites?: readonly string[];
  /** Needed when teams play. The team of the first seat starts. */
  readonly team?: TeamId;
}

export interface TeamMemberView {
  readonly id: string;
  readonly name: string;
  readonly online: boolean;
  /** What they would answer. Only their own team sees it. Undefined when they said nothing. */
  readonly suggestion?: number | null;
  /** Tug of war: whether they have guessed. In other modes true. */
  readonly answered: boolean;
  /** Tug of war, once revealed: their own guess, or null without one. */
  readonly guess?: number | null;
}

export interface TeamView {
  readonly id: TeamId;
  readonly members: readonly TeamMemberView[];
  /** The member who decides in this turn. */
  readonly captainId: string;
}

/** Someone who plays for themselves, or a whole team. */
export interface PlayerView {
  readonly id: string;
  readonly name: string;
  /** Songs won in Timeline, points in the other modes. */
  readonly score: number;
  readonly tokens: number;
  readonly timeline: readonly Song[];
  /** Has nothing left to do before the reveal. */
  readonly answered: boolean;
  readonly online: boolean;
}

export interface RoundResult {
  readonly playerId: string;
  /** A slot, a year or a player ID, depending on the mode. Null means no answer. */
  readonly answer: number | string | null;
  readonly correct: boolean;
  readonly points: number;
}

export type EndReason = 'target' | 'rounds' | 'songsOut' | 'tooFewPlayers';

export type AwardId =
  // Timeline
  | 'pickpocket'
  | 'onARoll'
  | 'highRoller'
  // Closest year
  | 'bullseye'
  | 'timeTraveller'
  | 'stuckInThePast'
  // Whose song
  | 'mindReader'
  | 'pokerFace'
  | 'lieDetector';

export interface Award {
  readonly id: AwardId;
  readonly playerId: string;
  /** What it was won with, such as the number of steals or the years off. */
  readonly value: number;
}

/** Everything one viewer may know. Holds nothing about the song until it is revealed. */
export interface SessionView {
  readonly settings: Settings;
  /** Goes up with every new song, also when a song is replaced. Use it to recognise late messages. */
  readonly round: number;
  /**
   * The round to show to people. A replaced song keeps its number, so it fits `settings.rounds`.
   * Higher than `settings.rounds` means an encore, in Closest year and Whose song.
   */
  readonly turn: number;
  readonly songsLeft: number;
  readonly phase: 'answering' | 'challenging' | 'revealed';
  /** Who the viewer plays for: themselves or their team. Null when they do not play. */
  readonly you: string | null;
  /** The viewer as a person. The same as `you` without teams. */
  readonly me: string | null;
  /** What the viewer may do now. Screens never work this out themselves. */
  readonly can: readonly ActionType[];
  /** When teams play, these are the two teams. */
  readonly players: readonly PlayerView[];
  /** The people in each team. Empty without teams. */
  readonly teams: readonly TeamView[];
  /** Timeline only. */
  readonly activePlayerId: string | null;
  /** Places the viewer may choose now, in the active player's timeline. */
  readonly openSlots: readonly number[];
  readonly placement: number | null;
  readonly challenges: readonly { readonly playerId: string; readonly slot: number }[];
  /** Prove it: the last bid, by the team with this ID. */
  readonly bid: { readonly playerId: string; readonly years: number } | null;
  /** Prove it: the bidding is over and the active team names the year. */
  readonly proving: boolean;
  readonly yourAnswer: number | string | null;
  /** Null until revealed. */
  readonly song: Song | null;
  /** Empty until revealed. */
  readonly results: readonly RoundResult[];
  readonly songWinnerId: string | null;
  /** Whose song only: everyone who picked the song. Empty until revealed. */
  readonly ownerIds: readonly string[];
  readonly bonusAwarded: boolean;
  /** Milliseconds since 1970 on the clock that `serverNow` was read from. */
  readonly deadlineAt: number | null;
  readonly serverNow: number;
  /** Not empty means the game is over. Several winners means a draw. */
  readonly winnerIds: readonly string[];
  readonly endReason: EndReason | null;
  /** At most three, for different people, also when teams play. Empty until the game is over. */
  readonly awards: readonly Award[];
}

export const LIMITS = {
  songsToWin: { min: 3, max: 15 },
  rounds: { min: 5, max: 20 },
  favourites: { min: 3, max: 10 },
  players: {
    timeline: { min: 2, max: 6 },
    year: { min: 2, max: 12 },
    whose: { min: 3, max: 12 },
    teamTimeline: { min: 3, max: 12 },
    tugOfWar: { min: 2, max: 12 },
    proveIt: { min: 2, max: 12 },
  },
} as const;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'timeline',
  songsToWin: 7,
  rounds: 10,
  decades: [],
  genres: [],
  mix: 'catalogue',
  answerSeconds: null,
};
