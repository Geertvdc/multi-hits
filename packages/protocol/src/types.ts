/** Messages between the app and the server. Change with care: both sides depend on it. */
import type { Action, SessionView, Settings, TeamId } from '@multi-hits/game';

export const PLAYER_COLOURS = [
  'coral',
  'amber',
  'lime',
  'mint',
  'sky',
  'violet',
  'pink',
  'sand',
  'teal',
  'orange',
  'lilac',
  'ice',
] as const;
export type PlayerColour = (typeof PLAYER_COLOURS)[number];

export type PlaybackProblem =
  | 'notInstalled'
  | 'notPremium'
  | 'cancelled'
  | 'offline'
  | 'connectionLost'
  | 'unplayable'
  | 'unknown';

export type JukeboxStatus = 'idle' | 'connecting' | 'playing' | 'paused' | 'failed';

export type ClientMessage =
  /** `canPlayMusic` is true in the phone app, where Spotify can be controlled. */
  | { readonly type: 'create'; readonly name: string; readonly canPlayMusic: boolean }
  | {
      readonly type: 'join';
      readonly code: string;
      readonly name: string;
      readonly canPlayMusic: boolean;
    }
  | { readonly type: 'rejoin'; readonly code: string; readonly secret: string }
  | { readonly type: 'updateSettings'; readonly settings: Settings }
  | { readonly type: 'setFavourites'; readonly songIds: readonly string[] }
  /** Host only. Null means playing without music from the app. */
  | { readonly type: 'setJukebox'; readonly playerId: string | null }
  | { readonly type: 'kick'; readonly playerId: string }
  /** In the lobby. Everyone may move themselves, the host may move anybody. */
  | { readonly type: 'setTeam'; readonly playerId: string; readonly team: TeamId }
  /** Host only, in the lobby. */
  | { readonly type: 'shuffleTeams' }
  | { readonly type: 'start' }
  /** Ignored when `round` is no longer the current round. */
  | { readonly type: 'action'; readonly round: number; readonly action: Action }
  | {
      readonly type: 'jukeboxStatus';
      readonly round: number;
      readonly status: JukeboxStatus;
      readonly problem?: PlaybackProblem;
    }
  /** Host only: back to the lobby with the same players. */
  | { readonly type: 'playAgain' }
  | { readonly type: 'leave' };

export interface RoomPlayer {
  readonly id: string;
  readonly name: string;
  readonly colour: PlayerColour;
  readonly online: boolean;
  readonly canPlayMusic: boolean;
  /** Only the number is shared, so nobody can spoil Whose song. */
  readonly favouriteCount: number;
  /** Joined during a game and plays from the next one. */
  readonly waiting: boolean;
  /** Games won in this room. In a draw every winner gets one. */
  readonly wins: number;
  /** Always set, but only used in games for teams. */
  readonly team: TeamId;
}

export type StartProblem =
  | 'needMorePlayers'
  | 'tooManyPlayers'
  | 'needBothTeams'
  | 'notEnoughSongs'
  | 'needFavourites'
  | 'jukeboxOffline';

export interface RoomView {
  readonly code: string;
  readonly you: string;
  readonly hostId: string;
  readonly jukeboxId: string | null;
  readonly jukebox: { readonly status: JukeboxStatus; readonly problem: PlaybackProblem | null };
  readonly players: readonly RoomPlayer[];
  readonly settings: Settings;
  readonly matchingSongs: number;
  readonly startBlockedBy: StartProblem | null;
  /** Null in the lobby. */
  readonly session: SessionView | null;
}

export type ErrorCode =
  | 'badMessage'
  | 'badName'
  | 'nameTaken'
  | 'roomNotFound'
  | 'roomFull'
  | 'roomGone'
  | 'removed'
  | 'notAllowed'
  | 'tooManyRequests';

export type ServerMessage =
  /** The secret lets this player return. Keep it private and out of links. */
  | { readonly type: 'joined'; readonly code: string; readonly secret: string }
  | { readonly type: 'room'; readonly room: RoomView }
  /** Sent only to the jukebox. `uri` is a secret until the reveal and comes with `play`. */
  | {
      readonly type: 'playback';
      readonly round: number;
      readonly command: 'play' | 'pause' | 'resume' | 'stop';
      readonly uri?: string;
    }
  | { readonly type: 'error'; readonly code: ErrorCode };

/** Without letters that are easily confused, such as I and O. */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CODE_LENGTH = 4;
export const MAX_NAME_LENGTH = 16;
export const DEFAULT_PORT = 8787;
/** Path of the WebSocket on the server. */
export const SOCKET_PATH = '/ws';
