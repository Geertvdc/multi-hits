import { isTimelineMode } from '@multi-hits/game';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useState } from 'react';
import { BackHandler, Platform, StyleSheet, View } from 'react-native';

import { GameScreen, JukeboxBar } from '../game';
import type { Playback } from '../playback/playback';
import { useJukebox } from '../playback/useJukebox';
import { useAppSettings } from '../settings';
import { space } from '../theme';
import { AppText, Banner, Button, Sheet, useToast } from '../ui';
import { LobbyScreen } from './LobbyScreen';
import { MusicSheet } from './MusicSheet';
import type { PartyClient, PartySnapshot } from './PartyClient';
import { ProblemScreen } from './ProblemScreen';
import { musicTrouble, problemCopy } from './text';
import { useParty } from './useParty';
import { WaitingScreen } from './WaitingScreen';

type Props = {
  client: PartyClient;
  playback: Playback;
  /** Not in a room any more. */
  onExit: () => void;
  onJoin: (code: string | null) => void;
};

/** Everything that happens in a room, from the lobby to the last song. */
export function PartyScreen({ client, playback, onExit, onJoin }: Props) {
  const party = useParty(client);
  const { status, code, server, room, problem } = party;
  const inApp = Platform.OS !== 'web';

  // After a restart or reload: straight back to the seat we had.
  const mustReturn = status === 'idle' && code !== null && problem === null;
  const nothingHere = status === 'idle' && code === null && problem === null;
  const exit = useEffectEvent(onExit);
  useEffect(() => {
    if (mustReturn) client.resume();
    if (nothingHere) exit();
  }, [client, mustReturn, nothingHere]);

  /** The code of a room that is gone from the snapshot, for the message about it. */
  const [lastCode, setLastCode] = useState(code);
  if (code !== null && code !== lastCode) setLastCode(code);

  const quit = () => {
    client.leave();
    onExit();
  };

  if (problem !== null) {
    const canReturn = problem === 'replaced' || problem === 'tooManyRequests';
    return (
      <ProblemScreen {...problemCopy(problem, { code: lastCode, server, inApp })}>
        {canReturn ? (
          <Button
            size="large"
            label={problem === 'replaced' ? 'Play here instead' : 'Try again'}
            onPress={() => client.resume()}
          />
        ) : (
          <Button
            size="large"
            label={problem === 'removed' ? 'Join again' : 'Join another room'}
            onPress={() => {
              client.clearProblem();
              onJoin(problem === 'removed' ? lastCode : null);
            }}
          />
        )}
        <Button variant="quiet" label="Back to the start" onPress={quit} />
      </ProblemScreen>
    );
  }
  if (room !== null && server !== null) {
    return <Room client={client} playback={playback} party={{ ...party, room, server }} />;
  }
  if (party.struggling) {
    return (
      <ProblemScreen
        {...problemCopy('unreachable', { code: lastCode, server, inApp })}
        headline={'Still\ntrying'}
        busy
      >
        <Button variant="quiet" label="Give up my place" onPress={quit} />
      </ProblemScreen>
    );
  }
  return (
    <ProblemScreen
      headline={'Back\nin a\nbeat'}
      message={lastCode ? `Finding your place in room ${lastCode}…` : 'One moment…'}
      busy
    />
  );
}

type RoomProps = {
  client: PartyClient;
  playback: Playback;
  party: PartySnapshot & {
    readonly room: NonNullable<PartySnapshot['room']>;
    readonly server: string;
  };
};

function Room({ client, playback, party }: RoomProps) {
  const { room, server, status, colours, struggling, visit } = party;
  const { session } = room;
  const online = status === 'online';
  const isHost = room.you === room.hostId;
  const isJukebox = room.you === room.jukeboxId;
  const [sheet, setSheet] = useState<'leave' | 'hostLeaves' | 'music' | null>(null);

  const jukebox = useJukebox(playback, ({ round, status: music, problem }) =>
    client.reportMusic(round, music, problem),
  );
  const { run } = jukebox;
  // After useJukebox, which has to be there before the first command.
  useEffect(() => client.onPlayback(run), [client, run]);

  useSharedFavourites(client, online ? visit : null);
  useRefusals(client, session === null);
  useScreenOn(session !== null);

  const askToLeave = () => setSheet('leave');
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setSheet('leave');
      return true;
    });
    return () => subscription.remove();
  }, []);

  const showOffline = useDelayed(!online, 800);
  const trouble =
    session !== null && !isJukebox && room.jukebox.status === 'failed'
      ? musicTrouble(
          room.jukebox.problem ?? 'unknown',
          room.players.find(({ id }) => id === room.jukeboxId),
        )
      : null;
  const banner =
    showOffline || trouble !== null ? (
      <View style={styles.banners}>
        {showOffline && (
          <Banner
            tone="warning"
            title="Connection lost"
            message={
              struggling
                ? 'Still trying. Check your Wi-Fi, and that the computer with the party is awake.'
                : 'Getting you back in. Your place is safe.'
            }
          />
        )}
        {trouble !== null && (
          <Banner
            tone="warning"
            title="No music right now"
            message={trouble}
            action={
              isHost && online
                ? { label: 'Choose another phone', onPress: () => setSheet('music') }
                : undefined
            }
          />
        )}
      </View>
    ) : undefined;
  const bar =
    isJukebox && jukebox.status !== 'idle' ? (
      <JukeboxBar
        jukebox={jukebox}
        onSkip={
          online && session?.can.includes('skipSong')
            ? () => client.act(session.round, { type: 'skipSong' })
            : undefined
        }
      />
    ) : undefined;
  // Without a jukebox the record turns anyway, for as long as there is something to guess.
  const playing =
    room.jukeboxId === null
      ? session !== null && session.phase !== 'revealed'
      : room.jukebox.status === 'playing';
  const over = session !== null && session.endReason !== null;

  const othersPlayOn = isHost && session !== null && !over && room.players.length > 1;
  // iOS cannot open a sheet while the game's own menu is still closing.
  const leaveGame = () => {
    if (!othersPlayOn) client.leave();
    else if (Platform.OS === 'ios') setTimeout(() => setSheet('hostLeaves'), 500);
    else setSheet('hostLeaves');
  };
  const stopForEveryone = (
    <Button
      variant="secondary"
      label="Stop the game for everyone"
      disabled={!online}
      onPress={() => {
        setSheet(null);
        client.playAgain();
      }}
    />
  );

  return (
    <View style={styles.fill}>
      {session === null ? (
        <LobbyScreen
          client={client}
          room={room}
          server={server}
          online={online}
          banner={banner}
          jukebox={bar}
          onChooseMusic={() => setSheet('music')}
          onLeave={askToLeave}
        />
      ) : session.you === null ? (
        <WaitingScreen
          room={room}
          session={session}
          colours={colours}
          playing={playing}
          banner={banner}
          jukebox={bar}
          onLeave={askToLeave}
          onBackToLobby={isHost && online ? () => client.playAgain() : undefined}
        />
      ) : (
        <GameScreen
          view={session}
          colours={colours}
          sharedDevice={false}
          send={(action) => client.act(session.round, action)}
          paused={!online}
          playing={playing}
          wins={Object.fromEntries(room.players.map(({ id, wins }) => [id, wins]))}
          jukebox={bar}
          banner={banner}
          // The game asked whether they are sure.
          onLeave={leaveGame}
          onPlayAgain={isHost && online ? () => client.playAgain() : undefined}
        />
      )}

      <MusicSheet
        room={room}
        visible={sheet === 'music'}
        onClose={() => setSheet(null)}
        onChoose={(id) => client.setJukebox(id)}
      />
      <Sheet
        visible={sheet === 'leave'}
        title={session && !over ? 'Leave the game?' : 'Leave the room?'}
        onClose={() => setSheet(null)}
      >
        <AppText>
          {session && !over && session.you !== null
            ? session.teams.length > 0
              ? 'Your team plays on without you. '
              : `You lose your ${isTimelineMode(session.settings.mode) ? 'records' : 'points'}. `
            : ''}
          With code {room.code} you can always come back
          {session && !over ? ' and play from the next game' : ''}.
          {isHost && room.players.length > 1 ? ' Someone else becomes the host.' : ''}
        </AppText>
        <Button variant="danger" icon="leave" label="Leave" onPress={() => client.leave()} />
        {othersPlayOn && stopForEveryone}
        <Button variant="quiet" label="Stay" onPress={() => setSheet(null)} />
      </Sheet>
      <Sheet
        visible={sheet === 'hostLeaves'}
        title="And the others?"
        onClose={() => setSheet(null)}
      >
        <AppText>They can play on with a new host, or you all go back to the lobby.</AppText>
        <Button
          variant="danger"
          icon="leave"
          label="Let them play on"
          onPress={() => client.leave()}
        />
        {stopForEveryone}
      </Sheet>
    </View>
  );
}

/** Tells the room how many songs we picked, and which to the server only. */
function useSharedFavourites(client: PartyClient, visit: number | null): void {
  const { settings, ready } = useAppSettings();
  const { favourites } = settings;
  useEffect(() => {
    if (visit !== null && ready) client.setFavourites(favourites);
  }, [client, visit, ready, favourites]);
}

/** In a game, an action that comes too late is nothing special: the next view tells what happened. */
function useRefusals(client: PartyClient, inLobby: boolean): void {
  const toast = useToast();
  const show = useEffectEvent((code: string) => {
    if (code === 'tooManyRequests') toast({ message: 'Easy, one tap at a time', tone: 'bad' });
    else if (inLobby) toast({ message: 'That isn’t possible any more', tone: 'bad' });
  });
  useEffect(() => client.onRefusal((code) => show(code)), [client]);
}

const KEEP_AWAKE_TAG = 'party';

/** A phone that falls asleep between turns loses its connection. */
function useScreenOn(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    // Browsers refuse this on pages without HTTPS. The game works without it.
    const activated = activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(
      () => true,
      () => false,
    );
    return () => {
      void activated
        .then((on) => (on ? deactivateKeepAwake(KEEP_AWAKE_TAG) : undefined))
        .catch(() => undefined);
    };
  }, [active]);
}

/** Turns true only after a while, so a short hiccup does not flash a message. */
function useDelayed(value: boolean, ms: number): boolean {
  const [late, setLate] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setLate(value), value ? ms : 0);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return value && late;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  banners: { gap: space.xs },
});
