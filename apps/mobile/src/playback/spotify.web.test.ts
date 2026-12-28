import { spotifyPlayback } from './spotify.web';

jest.mock('@wwdrew/expo-spotify-sdk', () => {
  throw new Error('The web build must not load the Spotify package');
});

test('says that music only works in the phone app', async () => {
  expect(spotifyPlayback.available).toBe(false);
  await expect(spotifyPlayback.play('spotify:track:1')).rejects.toMatchObject({
    code: 'UNSUPPORTED',
    message: 'Music can only be played from the phone app.',
  });
  await expect(spotifyPlayback.currentUri()).resolves.toBeNull();
  spotifyPlayback.subscribe(() => {})();
});
