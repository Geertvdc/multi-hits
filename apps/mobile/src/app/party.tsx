import { router, Stack } from 'expo-router';

import { PartyScreen, partyClient } from '../party';
import { spotifyPlayback } from '../playback/spotify';

export default function Party() {
  return (
    <>
      {/* Swiping back by accident would take you out of the game. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <PartyScreen
        client={partyClient()}
        playback={spotifyPlayback}
        onExit={() => router.replace('/')}
        onJoin={(code) => router.replace(code === null ? '/join' : `/join/${code}`)}
      />
    </>
  );
}
