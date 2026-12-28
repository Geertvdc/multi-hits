import type { TopArtistsAccess } from './topArtistsAccess';

const EXPIRY_MARGIN_MS = 60_000;

/**
 * Apart from the session that plays the music, and never stored. Playback asks for its own scope,
 * so signing in here does not replace anything it relies on.
 */
let access: { token: string; expiresAt: number } | null = null;

const problems: Record<string, 'notInstalled' | 'cancelled' | 'offline'> = {
  SPOTIFY_NOT_INSTALLED: 'notInstalled',
  USER_CANCELLED: 'cancelled',
  NETWORK_ERROR: 'offline',
};

/**
 * Loaded on first use, so choosing favourites also works where the native part is missing, such as
 * in Expo Go.
 */
function loadSdk(): typeof import('@wwdrew/expo-spotify-sdk') | null {
  try {
    // An import at the top would fail right away, and `import()` does not work in our tests.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('@wwdrew/expo-spotify-sdk');
  } catch {
    return null;
  }
}

export const topArtistsAccess: TopArtistsAccess = {
  available: true,

  async signIn() {
    if (access && access.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return { ok: true, token: access.token };
    }
    const sdk = loadSdk();
    if (!sdk) return { ok: false, problem: 'unknown' };
    const { Auth, SpotifyError } = sdk;
    try {
      if (!Auth.isAvailable()) return { ok: false, problem: 'notInstalled' };
      // Clears a sign-in that never returned, which would otherwise block this one.
      await Auth.cancelPending();
      const session = await Auth.authenticate({ scopes: ['user-top-read'] });
      access = { token: session.accessToken, expiresAt: session.expirationDate };
      return { ok: true, token: session.accessToken };
    } catch (error) {
      if (!(error instanceof SpotifyError)) return { ok: false, problem: 'unknown' };
      // Refusing on Spotify's own page is only described in words.
      const refused = error.code === 'AUTH_ERROR' && /access_denied/i.test(error.message);
      return { ok: false, problem: refused ? 'cancelled' : (problems[error.code] ?? 'unknown') };
    }
  },

  forget() {
    access = null;
  },
};
