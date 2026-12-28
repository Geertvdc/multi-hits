import { useLocalSearchParams, useRouter } from 'expo-router';

import { LocalGameScreen } from '../local';
import { spotifyPlayback } from '../playback/spotify';

/** `/local?continue=1` goes straight to the saved game. */
export default function Local() {
  const router = useRouter();
  const { continue: continueSaved } = useLocalSearchParams<{ continue?: string }>();
  return (
    <LocalGameScreen
      playback={spotifyPlayback}
      continueSaved={continueSaved !== undefined}
      onExit={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
