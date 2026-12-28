import { Redirect } from 'expo-router';
import { Platform } from 'react-native';

import { PlaybackTestScreen } from '../playback/PlaybackTestScreen';
import { spotifyPlayback } from '../playback/spotify';

export default function PlaybackTest() {
  // Spotify can only be controlled from the phone app.
  if (Platform.OS === 'web') return <Redirect href="/" />;
  return <PlaybackTestScreen playback={spotifyPlayback} />;
}
