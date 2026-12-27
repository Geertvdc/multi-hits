import type * as SpotifySdk from '@wwdrew/expo-spotify-sdk';

import type { Playback } from './playback';

jest.mock('@wwdrew/expo-spotify-sdk', () => {
  class AppRemoteError extends Error {
    constructor(code: string, message: string) {
      super(message);
      Object.assign(this, { code });
    }
  }
  return {
    AppRemoteError,
    AppRemote: {
      isConnected: jest.fn(() => false),
      connect: jest.fn(async () => {}),
      authorizeAndPlay: jest.fn(async () => {}),
      disconnect: jest.fn(async () => {}),
    },
    Auth: {
      isAvailable: jest.fn(() => true),
      cancelPending: jest.fn(async () => {}),
      authenticate: jest.fn(async () => ({
        accessToken: 'token',
        expirationDate: Date.now() + 3_600_000,
      })),
    },
    Player: { play: jest.fn(async () => {}), resume: jest.fn(async () => {}) },
    SpotifyURI: { from: (uri: string) => uri },
  };
});

const uri = 'spotify:track:4uLU6hMCjMI75M1A2tKUQC';
let sdk: jest.MockedObjectDeep<typeof SpotifySdk>;
let playback: Playback;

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
  sdk.AppRemote.connect.mockRejectedValue(new sdk.AppRemoteError('CONNECTION_FAILED', 'asleep'));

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

  await expect(playback.play(uri)).rejects.toThrow('Install the Spotify app');
});
