import {
  AppRemote,
  Auth,
  Player,
  type PlayerState,
  SpotifyError,
  type SpotifySession,
  SpotifyURI,
} from '@wwdrew/expo-spotify-sdk';

import {
  type Playback,
  PlaybackError,
  type PlaybackProblem,
  type PlaybackSignal,
  type PlaybackState,
} from './playback';

const EXPIRY_MARGIN_MS = 60_000;
const REPEAT_TRACK = 1;

const disconnected: PlaybackState = { connected: false, paused: null, uri: null, positionMs: null };

let session: SpotifySession | null = null;

function validToken(): string | null {
  return session && session.expirationDate - EXPIRY_MARGIN_MS > Date.now()
    ? session.accessToken
    : null;
}

async function getAccessToken(): Promise<string> {
  const token = validToken();
  if (token) return token;
  if (!Auth.isAvailable()) throw new PlaybackError('notInstalled', 'SPOTIFY_NOT_INSTALLED');
  // Clears a sign-in that never returned, which would otherwise block every later attempt.
  await Auth.cancelPending();
  session = await Auth.authenticate({ scopes: ['app-remote-control'] });
  return session.accessToken;
}

const problems: Record<string, PlaybackProblem> = {
  SPOTIFY_NOT_INSTALLED: 'notInstalled',
  PREMIUM_REQUIRED: 'notPremium',
  USER_CANCELLED: 'cancelled',
  NETWORK_ERROR: 'offline',
  CONNECTION_FAILED: 'connectionLost',
  CONNECTION_LOST: 'connectionLost',
  NOT_CONNECTED: 'connectionLost',
  INVALID_URI: 'unplayable',
  INVALID_PARAMETER: 'unplayable',
  OPERATION_NOT_ALLOWED: 'unplayable',
};

/** The package's own message is dropped on purpose, because it can contain the song's address. */
function toPlaybackError(error: unknown): PlaybackError {
  if (error instanceof PlaybackError) return error;
  if (!(error instanceof SpotifyError)) return new PlaybackError('unknown', 'UNKNOWN');

  const { code, message } = error;
  // Two failures that the package only describes in words.
  if (code === 'CONNECTION_FAILED' && /is it installed/i.test(message)) {
    return new PlaybackError('notInstalled', code);
  }
  if (code === 'AUTH_ERROR' && /access_denied/i.test(message)) {
    return new PlaybackError('cancelled', code);
  }
  return new PlaybackError(problems[code] ?? 'unknown', code);
}

async function safely<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action();
  } catch (error) {
    throw toPlaybackError(error);
  }
}

function stopIfAborted(signal?: PlaybackSignal) {
  if (signal?.aborted) throw new PlaybackError('cancelled', 'ABORTED');
}

function isConnectionGone(error: unknown): boolean {
  return (
    error instanceof SpotifyError &&
    (error.code === 'CONNECTION_LOST' || error.code === 'NOT_CONNECTED')
  );
}

/**
 * Runs an action on the current connection. Returns null if there is none. After our app was in
 * the background the package can still say "connected" while the connection is already dead.
 */
async function whileConnected<T>(action: () => Promise<T>): Promise<{ result: T } | null> {
  if (!AppRemote.isConnected()) return null;
  try {
    return { result: await action() };
  } catch (error) {
    if (!isConnectionGone(error)) throw error;
    await AppRemote.disconnect();
    return null;
  }
}

/** Reconnects only if that needs no sign-in and no switch to Spotify. */
async function connectQuietly(): Promise<void> {
  const token = validToken();
  if (!token) throw new PlaybackError('connectionLost', 'NOT_CONNECTED');
  await AppRemote.connect(token);
}

/** Not awaited: the song already plays, and an account that refuses this can still play. */
function repeatSong() {
  void Player.setRepeatMode(REPEAT_TRACK).catch(() => {});
}

async function start(uri: string, signal?: PlaybackSignal): Promise<void> {
  if (!SpotifyURI.isValid(uri)) throw new PlaybackError('unplayable', 'INVALID_URI');
  const spotifyUri = SpotifyURI.from(uri);

  stopIfAborted(signal);
  if (!(await whileConnected(() => Player.play(spotifyUri)))) {
    stopIfAborted(signal);
    const token = await getAccessToken();
    stopIfAborted(signal);
    if (await connectOrWake(token, spotifyUri, signal)) {
      stopIfAborted(signal);
      await Player.play(spotifyUri);
    }
  }
  repeatSong();
}

/** Returns false if Spotify had to be woken up, because that already starts the song. */
async function connectOrWake(
  token: string,
  uri: SpotifyURI,
  signal?: PlaybackSignal,
): Promise<boolean> {
  try {
    await AppRemote.connect(token);
    return true;
  } catch (error) {
    if (!(error instanceof SpotifyError) || error.code !== 'CONNECTION_FAILED') throw error;
  }
  stopIfAborted(signal);
  try {
    // Spotify is asleep. This opens it, starts the song and returns to our app.
    await AppRemote.authorizeAndPlay(token, uri);
    return false;
  } catch (error) {
    // Perhaps the permission was withdrawn, so the next attempt signs in again.
    session = null;
    throw error;
  }
}

function toState(player: PlayerState): PlaybackState {
  return {
    connected: true,
    paused: player.isPaused,
    uri: player.track.uri || null,
    positionMs: player.playbackPosition,
  };
}

export const spotifyPlayback: Playback = {
  available: true,

  play: (uri, signal) => safely(() => start(uri, signal)),

  pause: () =>
    safely(async () => {
      if (await whileConnected(() => Player.pause())) return;
      await connectQuietly();
      await Player.pause();
    }),

  resume: (uri, signal) =>
    safely(async () => {
      if (await whileConnected(() => Player.resume())) return;
      if (uri !== undefined) {
        await start(uri, signal);
        return;
      }
      await AppRemote.authorizeAndPlay(await getAccessToken());
    }),

  refresh: () =>
    safely(async () => {
      const known = await whileConnected(() => Player.getPlayerState());
      if (known) return toState(known.result);
      await connectQuietly();
      return toState(await Player.getPlayerState());
    }),

  currentUri: () =>
    safely(async () => {
      if (!AppRemote.isConnected()) return null;
      return (await Player.getPlayerState()).track.uri;
    }),

  disconnect: () =>
    safely(async () => {
      await Auth.cancelPending();
      await AppRemote.disconnect();
    }),

  subscribe(listener) {
    const subscriptions = [
      AppRemote.addListener('connectionStateChange', ({ state }) => {
        // The player reports by itself right after connecting.
        listener({ ...disconnected, connected: state === 'connected' });
      }),
      Player.addListener('playerStateChange', (player) => listener(toState(player))),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  },
};
