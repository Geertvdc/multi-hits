import { router } from 'expo-router';

import { goBack, JoinScreen, partyClient } from '../../party';
import { spotifyPlayback } from '../../playback/spotify';

export default function Join() {
  return (
    <JoinScreen
      client={partyClient()}
      canPlayMusic={spotifyPlayback.available}
      onEntered={() => router.replace('/party')}
      onBack={goBack}
    />
  );
}
