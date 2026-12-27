import { PlaybackTestScreen } from '../playback/PlaybackTestScreen';
import { spotifyPlayback } from '../playback/spotify';

export default function PlaybackTest() {
  return <PlaybackTestScreen playback={spotifyPlayback} />;
}
