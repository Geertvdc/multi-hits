/** What a room needs from the rules and the song list. Rooms never touch those packages directly. */
import type { Song } from '@multi-hits/catalog';
import type { Action, PlayerSeat, SessionView, Settings } from '@multi-hits/game';

export interface Viewpoint {
  readonly now: number;
  readonly isHost: boolean;
  /** Without a host, others may be allowed to continue. */
  readonly hostOnline: boolean;
}

/** One running game. Keeps the secrets; only `view` may be sent to players. */
export interface Game {
  /** Throws NotAllowedError when the rules do not allow it. */
  apply(actorId: string, action: Action, context: Viewpoint): void;
  /** Handles deadlines. Returns whether anything changed. */
  tick(now: number): boolean;
  setOnline(playerId: string, online: boolean, now: number): void;
  remove(playerId: string, now: number): void;
  /** Call when the music of this round starts. */
  startTimer(now: number): void;
  progress(): {
    readonly round: number;
    readonly isOver: boolean;
    readonly isRevealed: boolean;
    /** Who gets a win. Empty while playing, and when too few players were left to finish. */
    readonly winnerIds: readonly string[];
  };
  view(viewerId: string, context: Viewpoint): SessionView;
  /** Secret. Only for the jukebox. */
  song(): Pick<Song, 'id' | 'uri'>;
}

export interface GameLibrary {
  isSong(songId: string): boolean;
  countSongs(settings: Settings): number;
  neededSongs(settings: Settings, playerCount: number): number;
  /** The length to use until the host chooses one. */
  suggestedLength(
    mode: Settings['mode'],
    playerCount: number,
  ): Pick<Settings, 'songsToWin' | 'rounds'>;
  start(settings: Settings, seats: readonly PlayerSeat[], now: number): Game;
}

export class NotAllowedError extends Error {
  override name = 'NotAllowedError';
}
