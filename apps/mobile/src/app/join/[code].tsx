import { router, useLocalSearchParams } from 'expo-router';

import { goBack, JoinScreen, partyClient } from '../../party';
import { spotifyPlayback } from '../../playback/spotify';

/** Opened by the link or QR code from the lobby. */
export default function JoinByLink() {
  const { code } = useLocalSearchParams<{ code: string }>();
  return (
    <JoinScreen
      key={code}
      invitedTo={code}
      client={partyClient()}
      canPlayMusic={spotifyPlayback.available}
      onEntered={() => router.replace('/party')}
      onBack={goBack}
    />
  );
}
