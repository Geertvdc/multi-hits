import type { TopArtistsAccess } from './topArtistsAccess';

// Browsers get this file, so the Spotify package stays out of the web build.
export const topArtistsAccess: TopArtistsAccess = {
  available: false,
  signIn: () => Promise.resolve({ ok: false, problem: 'unknown' }),
  forget: () => undefined,
};
