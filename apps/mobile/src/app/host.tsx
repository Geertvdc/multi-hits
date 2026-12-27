import { router } from 'expo-router';

import { goBack, HostScreen, partyClient } from '../party';
import { spotifyPlayback } from '../playback/spotify';

export default function Host() {
  return (
    <HostScreen
      client={partyClient()}
      canPlayMusic={spotifyPlayback.available}
      onEntered={() => router.replace('/party')}
      onBack={goBack}
    />
  );
}
