import { StatusBar } from 'expo-status-bar';

import { PlaybackTestScreen } from './src/playback/PlaybackTestScreen';
import { spotifyPlayback } from './src/playback/spotify';

export default function App() {
  return (
    <>
      <PlaybackTestScreen playback={spotifyPlayback} />
      <StatusBar style="auto" />
    </>
  );
}
