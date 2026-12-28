import type * as SpotifySdk from '@wwdrew/expo-spotify-sdk';

import type { Playback } from './playback';

type Listener = (event: unknown) => void;
const mockListeners = new Map<string, Listener>();

jest.mock('@wwdrew/expo-spotify-sdk', () => {
  class SpotifyError extends Error {
    constructor(code: string, message: string) {
      super(message);
      Object.assign(this, { code });
    }
  }
  const addListener = jest.fn((event: string, listener: Listener) => {
    mockListeners.set(event, listener);
    return { remove: () => mockListeners.delete(event) };
  });
  return {
    SpotifyError,
    AppRemote: {
      isConnected: jest.fn(() => false),
      connect: jest.fn(async () => {}),
      authorizeAndPlay: jest.fn(async () => {}),
      disconnect: jest.fn(async () => {}),
      addListener,
    },
    Auth: {
      isAvailable: jest.fn(() => true),
      cancelPending: jest.fn(async () => {}),
      authenticate: jest.fn(async () => ({
        accessToken: 'token',
        expirationDate: Date.now() + 3_600_000,
      })),
    },
    Player: {
      play: jest.fn(async () => {}),
      pause: jest.fn(async () => {}),
      resume: jest.fn(async () => {}),
      setRepeatMode: jest.fn(async () => {}),
      getPlayerState: jest.fn(),
      addListener,
    },
    SpotifyURI: {
      from: (uri: string) => uri,
      isValid: (uri: string) => /^spotify:track:\w+$/.test(uri),
    },
  };
});

const uri = 'spotify:track:4uLU6hMCjMI75M1A2tKUQC';
let sdk: jest.MockedObjectDeep<typeof SpotifySdk>;
let playback: Playback;

function sdkError(code: string, message = `failed for ${uri}`): Error {
  // The real class is abstract; the mock above is not.
  const MockError = sdk.SpotifyError as unknown as new (code: string, message: string) => Error;
  return new MockError(code, message);
}

const playerState = {
  isPaused: false,
  playbackPosition: 1200,
  track: { uri, name: 'secret' },
} as SpotifySdk.PlayerState;

beforeEach(() => {
  // A fresh module each time, because the session is kept in memory.
  jest.resetModules();
  sdk = jest.requireMock('@wwdrew/expo-spotify-sdk');
  playback = jest.requireActual<typeof import('./spotify')>('./spotify').spotifyPlayback;
});

test('signs in once and plays through the connection', async () => {
  await playback.play(uri);
  await playback.play(uri);

  expect(sdk.Auth.authenticate).toHaveBeenCalledTimes(1);
  expect(sdk.Player.play).toHaveBeenCalledTimes(2);
  expect(sdk.AppRemote.authorizeAndPlay).not.toHaveBeenCalled();
});

test('wakes Spotify when it is asleep, without playing the song twice', async () => {
  sdk.AppRemote.connect.mockRejectedValue(sdkError('CONNECTION_FAILED', 'asleep'));

  await playback.play(uri);

  expect(sdk.AppRemote.authorizeAndPlay).toHaveBeenCalledWith('token', uri);
  expect(sdk.Player.play).not.toHaveBeenCalled();
});

test('does not sign in again when already connected', async () => {
  sdk.AppRemote.isConnected.mockReturnValue(true);

  await playback.play(uri);

  expect(sdk.Auth.authenticate).not.toHaveBeenCalled();
  expect(sdk.Player.play).toHaveBeenCalledWith(uri);
});

test('reconnects to resume after the connection was lost', async () => {
  await playback.resume();

  expect(sdk.AppRemote.authorizeAndPlay).toHaveBeenCalledWith('token');
});

test('explains when Spotify is not installed', async () => {
  sdk.Auth.isAvailable.mockReturnValue(false);

  await expect(playback.play(uri)).rejects.toMatchObject({ problem: 'notInstalled' });
});

test.each([
  ['PREMIUM_REQUIRED', 'notPremium'],
  ['INVALID_URI', 'unplayable'],
  ['INVALID_PARAMETER', 'unplayable'],
  ['OPERATION_NOT_ALLOWED', 'unplayable'],
  ['UNKNOWN', 'unknown'],
])('turns the player error %s into %s without leaking the song', async (code, problem) => {
  sdk.Player.play.mockRejectedValue(sdkError(code));

  const error = await playback.play(uri).catch((reason: unknown) => reason);

  expect(error).toMatchObject({ name: 'PlaybackError', problem, code });
  expect((error as Error).message).not.toContain('spotify:');
});

test.each([
  ['USER_CANCELLED', 'cancelled'],
  ['NETWORK_ERROR', 'offline'],
  ['SPOTIFY_NOT_INSTALLED', 'notInstalled'],
  ['INVALID_CONFIG', 'unknown'],
  ['TOKEN_SWAP_FAILED', 'unknown'],
])('turns the sign-in error %s into %s', async (code, problem) => {
  sdk.Auth.authenticate.mockRejectedValue(sdkError(code));

  await expect(playback.play(uri)).rejects.toMatchObject({ problem });
});

test('recognises refused permission and a missing app from the description', async () => {
  sdk.Auth.authenticate.mockRejectedValueOnce(sdkError('AUTH_ERROR', 'failed: access_denied'));
  await expect(playback.play(uri)).rejects.toMatchObject({ problem: 'cancelled' });

  sdk.AppRemote.connect.mockRejectedValue(sdkError('CONNECTION_FAILED'));
  sdk.AppRemote.authorizeAndPlay.mockRejectedValue(
    sdkError('CONNECTION_FAILED', 'could not open the Spotify app (is it installed?)'),
  );
  await expect(playback.play(uri)).rejects.toMatchObject({ problem: 'notInstalled' });
});

test('signs in again after waking Spotify failed', async () => {
  sdk.AppRemote.connect.mockRejectedValue(sdkError('CONNECTION_FAILED'));
  sdk.AppRemote.authorizeAndPlay.mockRejectedValue(sdkError('CONNECTION_FAILED'));

  await expect(playback.play(uri)).rejects.toMatchObject({ problem: 'connectionLost' });
  await expect(playback.play(uri)).rejects.toMatchObject({ problem: 'connectionLost' });

  expect(sdk.Auth.authenticate).toHaveBeenCalledTimes(2);
});

test('refuses a bad address without repeating it', async () => {
  await expect(playback.play('secret title')).rejects.toMatchObject({
    problem: 'unplayable',
    message: expect.not.stringContaining('secret'),
  });
  expect(sdk.Auth.authenticate).not.toHaveBeenCalled();
});

test('does not start a song that is no longer wanted after signing in', async () => {
  const signal = { aborted: false };
  sdk.Auth.authenticate.mockImplementation(async () => {
    signal.aborted = true;
    return { accessToken: 'token', expirationDate: 0, refreshToken: null, scopes: [] };
  });

  await expect(playback.play(uri, signal)).rejects.toMatchObject({ code: 'ABORTED' });

  expect(sdk.AppRemote.connect).not.toHaveBeenCalled();
  expect(sdk.Player.play).not.toHaveBeenCalled();
});

test('repeats the song, and still plays where repeating is refused', async () => {
  sdk.Player.setRepeatMode.mockRejectedValue(sdkError('OPERATION_NOT_ALLOWED'));

  await playback.play(uri);

  expect(sdk.Player.setRepeatMode).toHaveBeenCalledWith(1);
});

test('connects again when the connection turns out to be dead', async () => {
  sdk.AppRemote.isConnected.mockReturnValue(true);
  sdk.Player.play.mockRejectedValueOnce(sdkError('NOT_CONNECTED'));

  await playback.play(uri);

  expect(sdk.AppRemote.disconnect).toHaveBeenCalled();
  expect(sdk.AppRemote.connect).toHaveBeenCalledWith('token');
  expect(sdk.Player.play).toHaveBeenCalledTimes(2);
});

test('resumes with the given song after the connection was lost', async () => {
  await playback.resume(uri);

  expect(sdk.Player.play).toHaveBeenCalledWith(uri);
  expect(sdk.Player.resume).not.toHaveBeenCalled();
});

test('refreshes and pauses without signing in or opening Spotify', async () => {
  await expect(playback.refresh()).rejects.toMatchObject({ problem: 'connectionLost' });
  await expect(playback.pause()).rejects.toMatchObject({ problem: 'connectionLost' });
  expect(sdk.Auth.authenticate).not.toHaveBeenCalled();

  await playback.play(uri);
  sdk.Player.getPlayerState.mockResolvedValue(playerState);
  await expect(playback.refresh()).resolves.toEqual({
    connected: true,
    paused: false,
    uri,
    positionMs: 1200,
  });
  await playback.pause();
  expect(sdk.Player.pause).toHaveBeenCalled();
  expect(sdk.AppRemote.authorizeAndPlay).not.toHaveBeenCalled();
});

test('reports connection and player changes until unsubscribed', () => {
  const listener = jest.fn();
  const unsubscribe = playback.subscribe(listener);

  mockListeners.get('playerStateChange')?.(playerState);
  expect(listener).toHaveBeenLastCalledWith({
    connected: true,
    paused: false,
    uri,
    positionMs: 1200,
  });

  mockListeners.get('connectionStateChange')?.({ state: 'disconnected' });
  expect(listener).toHaveBeenLastCalledWith({
    connected: false,
    paused: null,
    uri: null,
    positionMs: null,
  });

  unsubscribe();
  expect(mockListeners.size).toBe(0);
});
