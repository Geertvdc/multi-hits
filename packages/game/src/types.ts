/** Shared contract for all modes. Screens and the server depend on it; change it with care. */
import type { Genre, Song } from '@multi-hits/catalog';

export type Mode = 'timeline' | 'year' | 'whose';

export interface Settings {
  readonly mode: Mode;
  /** Timeline only. */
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
}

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
  | 'pokerFace';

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
  /** The viewer, or null when someone who does not play is looking. */
  readonly you: string | null;
  /** What the viewer may do now. Screens never work this out themselves. */
  readonly can: readonly ActionType[];
  readonly players: readonly PlayerView[];
  /** Timeline only. */
  readonly activePlayerId: string | null;
  /** Places the viewer may choose now, in the active player's timeline. */
  readonly openSlots: readonly number[];
  readonly placement: number | null;
  readonly challenges: readonly { readonly playerId: string; readonly slot: number }[];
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
  /** At most three, for different players. Empty until the game is over. */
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
