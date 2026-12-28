import { type Playback, PlaybackError, type PlaybackState } from './playback';

// Browsers get this file instead of spotify.ts, so the Spotify package stays out of the web build.
const unavailable = () =>
  Promise.reject(
    new PlaybackError('unknown', 'UNSUPPORTED', 'Music can only be played from the phone app.'),
  );

const silent: PlaybackState = { connected: false, paused: null, uri: null, positionMs: null };

export const spotifyPlayback: Playback = {
  available: false,
  play: unavailable,
  pause: unavailable,
  resume: unavailable,
  refresh: () => Promise.resolve(silent),
  currentUri: () => Promise.resolve(null),
  disconnect: () => Promise.resolve(),
  subscribe: () => () => {},
};
