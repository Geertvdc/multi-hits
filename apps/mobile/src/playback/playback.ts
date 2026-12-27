// By path because `@multi-hits/protocol` is not a dependency of the app yet. Types only.
import type { JukeboxStatus, PlaybackProblem } from '@multi-hits/protocol';

export type { JukeboxStatus, PlaybackProblem };

/** What the music service last told us. Secret until the reveal: never show or log the `uri`. */
export interface PlaybackState {
  readonly connected: boolean;
  /** Null while unknown, just like the other fields. */
  readonly paused: boolean | null;
  readonly uri: string | null;
  readonly positionMs: number | null;
}

/** Tells a slow command that nobody is waiting for it any more. An `AbortSignal` also fits. */
export interface PlaybackSignal {
  readonly aborted: boolean;
}

/** The only way the app controls music, so the music service can be replaced. */
export interface Playback {
  /** False where the app can never play music, such as in a browser. */
  readonly available: boolean;
  /**
   * Starts a song from the beginning and keeps repeating it, connecting first if needed. This may
   * briefly switch to another app. Rejects with code `ABORTED` if the signal stopped it in time.
   */
  play(uri: string, signal?: PlaybackSignal): Promise<void>;
  /** Pauses without ever switching to another app. */
  pause(): Promise<void>;
  /**
   * Continues the paused song. If the connection was lost, `uri` starts from the beginning; without
   * a `uri` the music service continues whatever it had last.
   */
  resume(uri?: string, signal?: PlaybackSignal): Promise<void>;
  /** Asks for the latest state, reconnecting if that is possible without leaving our app. */
  refresh(): Promise<PlaybackState>;
  /** The song the music service says is loaded, or null when not connected. */
  currentUri(): Promise<string | null>;
  /** Also gives up on a connection or sign-in that is still under way. */
  disconnect(): Promise<void>;
  /** Calls the listener on every change. Returns a function that stops it. */
  subscribe(listener: (state: PlaybackState) => void): () => void;
}

/** A failure with a message that is safe to show: it never contains details of the song. */
export class PlaybackError extends Error {
  override readonly name = 'PlaybackError';

  constructor(
    readonly problem: PlaybackProblem,
    /** Technical reason for diagnosis, such as `CONNECTION_FAILED`. */
    readonly code: string,
    message: string = messages[problem],
  ) {
    super(message);
  }
}

const messages: Record<PlaybackProblem, string> = {
  notInstalled: 'Spotify is not installed on this phone.',
  notPremium: 'This Spotify account does not have Premium.',
  cancelled: 'Connecting to Spotify was not finished.',
  offline: 'There is no internet connection.',
  connectionLost: 'The connection to Spotify was lost.',
  unplayable: 'Spotify cannot play this song.',
  unknown: 'Spotify did not respond as expected.',
};
