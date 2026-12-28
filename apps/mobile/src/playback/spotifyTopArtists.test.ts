import { Auth } from '@wwdrew/expo-spotify-sdk';

import { topArtistsAccess } from './spotifyTopArtists';

jest.mock('@wwdrew/expo-spotify-sdk', () => {
  class SpotifyError extends Error {
    constructor(code: string, message: string) {
      super(message);
      Object.assign(this, { code });
    }
  }
  return {
    SpotifyError,
    Auth: { isAvailable: jest.fn(() => true), cancelPending: jest.fn(), authenticate: jest.fn() },
  };
});

const auth = jest.mocked(Auth);
const { SpotifyError } = jest.requireMock('@wwdrew/expo-spotify-sdk');

beforeEach(() => {
  jest.clearAllMocks();
  topArtistsAccess.forget();
});

test('asks only for the top artists, and once while the permission lasts', async () => {
  auth.authenticate.mockResolvedValue({
    accessToken: 'token',
    refreshToken: null,
    expirationDate: Date.now() + 3_600_000,
    scopes: [],
  });
  expect(await topArtistsAccess.signIn()).toEqual({ ok: true, token: 'token' });
  await topArtistsAccess.signIn();
  expect(auth.authenticate).toHaveBeenCalledTimes(1);
  expect(auth.authenticate).toHaveBeenCalledWith({ scopes: ['user-top-read'] });

  topArtistsAccess.forget();
  await topArtistsAccess.signIn();
  expect(auth.authenticate).toHaveBeenCalledTimes(2);
});

test('says that Spotify is missing without trying to sign in', async () => {
  auth.isAvailable.mockReturnValueOnce(false);
  expect(await topArtistsAccess.signIn()).toEqual({ ok: false, problem: 'notInstalled' });
  expect(auth.authenticate).not.toHaveBeenCalled();
});

test.each([
  [new SpotifyError('USER_CANCELLED', ''), 'cancelled'],
  [new SpotifyError('AUTH_ERROR', 'access_denied'), 'cancelled'],
  [new SpotifyError('NETWORK_ERROR', ''), 'offline'],
  [new SpotifyError('AUTH_ERROR', 'other'), 'unknown'],
  [new Error('no code'), 'unknown'],
])('explains a failed sign-in (%s)', async (error, problem) => {
  auth.authenticate.mockRejectedValueOnce(error);
  expect(await topArtistsAccess.signIn()).toEqual({ ok: false, problem });
});
