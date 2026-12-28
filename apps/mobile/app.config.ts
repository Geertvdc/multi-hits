import type { ConfigContext, ExpoConfig } from 'expo/config';

// Extends app.json with the Spotify client ID from .env.local, which the iOS and Android projects
// need at build time. The redirect address must match the Spotify dashboard exactly:
// multihits://spotify-callback
export default ({ config }: ConfigContext): ExpoConfig => {
  const clientID = process.env.EXPO_PUBLIC_SPOTIFY_CLIENT_ID;
  const base = config as ExpoConfig;

  // Checks and CI run without a client ID; only a phone build needs it.
  if (!clientID) return base;

  return {
    ...base,
    plugins: [
      ...(base.plugins ?? []),
      ['@wwdrew/expo-spotify-sdk', { clientID, scheme: 'multihits', host: 'spotify-callback' }],
    ],
  };
};
