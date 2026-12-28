import {
  AppRemote,
  AppRemoteError,
  Auth,
  Player,
  SpotifyURI,
  type SpotifySession,
} from '@wwdrew/expo-spotify-sdk';

import type { Playback } from './playback';

const EXPIRY_MARGIN_MS = 60_000;

let session: SpotifySession | null = null;

async function getAccessToken(): Promise<string> {
  if (session && session.expirationDate - EXPIRY_MARGIN_MS > Date.now()) {
    return session.accessToken;
  }
  if (!Auth.isAvailable()) {
    throw new Error('Install the Spotify app on this phone first.');
  }
  // Clears a sign-in that never returned, which would otherwise block every later attempt.
  await Auth.cancelPending();
  session = await Auth.authenticate({ scopes: ['app-remote-control'] });
  return session.accessToken;
}

export const spotifyPlayback: Playback = {
  async play(uri) {
    const spotifyUri = SpotifyURI.from(uri);

    if (!AppRemote.isConnected()) {
      const token = await getAccessToken();
      try {
        await AppRemote.connect(token);
      } catch (error) {
        if (!(error instanceof AppRemoteError) || error.code !== 'CONNECTION_FAILED') throw error;
        // Spotify is asleep. This opens it, starts the song and returns to our app.
        await AppRemote.authorizeAndPlay(token, spotifyUri);
        return;
      }
    }
    await Player.play(spotifyUri);
  },

  pause: () => Player.pause(),

  async resume() {
    if (AppRemote.isConnected()) {
      await Player.resume();
      return;
    }
    // Without a song, Spotify continues the last one.
    await AppRemote.authorizeAndPlay(await getAccessToken());
  },

  async currentUri() {
    if (!AppRemote.isConnected()) return null;
    return (await Player.getPlayerState()).track.uri;
  },

  disconnect: () => AppRemote.disconnect(),
};
