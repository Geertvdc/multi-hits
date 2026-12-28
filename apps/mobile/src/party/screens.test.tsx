import AsyncStorage from '@react-native-async-storage/async-storage';
import { LIMITS } from '@multi-hits/game';
import type { RoomView } from '@multi-hits/protocol';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { createFakePlayback } from '../playback/fake-playback';
import { AppSettingsProvider } from '../settings';
import { ToastProvider } from '../ui';
import { createFakeParty, lobby, player, session } from './fakes';
import { HostScreen } from './HostScreen';
import { JoinScreen } from './JoinScreen';
import { PartyScreen } from './PartyScreen';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(async () => {}),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

beforeEach(() => AsyncStorage.clear());

const SERVER = 'http://192.168.1.20:8787';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const show = (element: ReactElement) =>
  render(
    <GestureHandlerRootView>
      <SafeAreaProvider initialMetrics={metrics}>
        <AppSettingsProvider>
          <ToastProvider>{element}</ToastProvider>
        </AppSettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>,
  );

async function showParty(room: RoomView) {
  const party = createFakeParty({ server: SERVER, code: 'ABCD', secret: 'secret' });
  const playback = createFakePlayback();
  const onExit = jest.fn();
  await show(
    <PartyScreen client={party.client} playback={playback} onExit={onExit} onJoin={jest.fn()} />,
  );
  await act(async () => party.socket().welcome(room));
  return { ...party, playback, onExit };
}

test('joining by link needs only a name, and offers another one when it is taken', async () => {
  const { client, socket } = createFakeParty();
  const onEntered = jest.fn();
  await show(
    <JoinScreen
      client={client}
      canPlayMusic
      invitedTo="abcd"
      onEntered={onEntered}
      onBack={jest.fn()}
    />,
  );
  expect(screen.getByLabelText('Room code: A, B, C, D')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
  expect(screen.getByText('What should we call you?')).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText(/^Your name/), 'Anna');
  await fireEvent.changeText(screen.getByLabelText(/^Server address/), '192.168.1.20');
  await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
  await act(async () => {
    socket().open();
    socket().receive({ type: 'error', code: 'nameTaken' });
  });
  expect(socket().url).toBe('ws://192.168.1.20:8787/ws');
  await fireEvent.press(screen.getByRole('button', { name: 'Use “Anna 2”' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
  await act(async () => socket().welcome(lobby()));
  expect(socket().sent[0]).toEqual({
    type: 'join',
    code: 'ABCD',
    name: 'Anna 2',
    canPlayMusic: true,
  });
  expect(onEntered).toHaveBeenCalledTimes(1);
});

test('explains an unknown room and lets people type the code again', async () => {
  const { client, socket } = createFakeParty();
  await show(
    <JoinScreen client={client} canPlayMusic={false} onEntered={jest.fn()} onBack={jest.fn()} />,
  );
  await fireEvent.changeText(
    screen.getByLabelText(/^Room code/),
    'http://192.168.1.20:8787/join/wxyz',
  );
  await fireEvent.changeText(screen.getByLabelText(/^Your name/), 'Anna');
  await fireEvent.press(screen.getByRole('button', { name: 'Join' }));
  await act(async () => {
    socket().open();
    socket().receive({ type: 'error', code: 'roomNotFound' });
  });
  expect(screen.getByText(/room WXYZ isn’t here/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Type the code again' }));
  expect(screen.getByLabelText(/^Room code/)).toBeOnTheScreen();
});

test('the host hears what to check when the server does not answer', async () => {
  const { client, socket } = createFakeParty();
  await show(<HostScreen client={client} canPlayMusic onEntered={jest.fn()} onBack={jest.fn()} />);
  await fireEvent.changeText(screen.getByLabelText(/^Your name/), 'Anna');
  await fireEvent.press(screen.getByRole('button', { name: 'Open the room' }));
  expect(screen.getByText('We need to know where the party is')).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText(/^Server address/), '192.168.1.20');
  await fireEvent.press(screen.getByRole('button', { name: 'Open the room' }));
  await act(async () => socket().drop());
  expect(screen.getByText(/at 192.168.1.20:8787 doesn’t answer/)).toBeOnTheScreen();
  expect(screen.getByText(/same Wi-Fi/)).toBeOnTheScreen();
});

test('the host sees why the game cannot start, and can remove someone', async () => {
  const { socket } = await showParty(lobby({ startBlockedBy: 'needMorePlayers' }));
  expect(screen.getByRole('button', { name: 'Start the game' })).toBeDisabled();
  await act(async () =>
    socket().receive({
      type: 'room',
      room: lobby({
        settings: { ...lobby().settings, mode: 'whose' },
        startBlockedBy: 'needFavourites',
        players: [
          player('a', 'Anna'),
          player('b', 'Bram', { favouriteCount: LIMITS.favourites.min }),
          player('c', 'Kim'),
        ],
      }),
    }),
  );
  expect(screen.getByText('Waiting for favourites from you and Kim.')).toBeOnTheScreen();
  expect(screen.getByText('Kim is in!')).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Kim, 0 picks' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Remove Kim' }));
  expect(socket().sent.at(-1)).toEqual({ type: 'kick', playerId: 'c' });
});

test('guests cannot change anything, but can read what is coming', async () => {
  await showParty(lobby({ you: 'b' }));
  expect(screen.queryByRole('button', { name: 'Start the game' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Change the game' })).toBeNull();
  expect(screen.getByText('Everyone’s ready. Anna can start the game.')).toBeOnTheScreen();
  expect(screen.getByText('First to 7 records. No time limit.')).toBeOnTheScreen();
});

test('the phone with the music passes on commands and reports back', async () => {
  const room = lobby({ jukeboxId: 'a', session: session() });
  const { socket, playback } = await showParty(room);
  await act(async () =>
    socket().receive({ type: 'playback', round: 1, command: 'play', uri: 'spotify:track:x' }),
  );
  expect(playback.play).toHaveBeenCalledWith('spotify:track:x', expect.anything());
  expect(socket().sent.at(-1)).toEqual({ type: 'jukeboxStatus', round: 1, status: 'playing' });
  expect(screen.getByRole('button', { name: 'Pause the music' })).toBeOnTheScreen();
});

test('everybody hears why there is no music', async () => {
  await showParty(
    lobby({
      jukeboxId: 'b',
      jukebox: { status: 'failed', problem: 'notPremium' },
      session: session(),
    }),
  );
  expect(screen.getByText(/The Spotify account on Bram’s phone/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Choose another phone' }));
  expect(screen.getByRole('radio', { name: 'Play without music from the app' })).toBeOnTheScreen();
});

test('someone who comes in late watches the scores', async () => {
  await showParty(lobby({ you: 'c', session: session({ you: null, can: [] }) }));
  expect(screen.getByText('Scores')).toBeOnTheScreen();
  expect(screen.getByLabelText(/Anna, host, 3 points/)).toBeOnTheScreen();
  expect(screen.getByText(/You play from the next one/)).toBeOnTheScreen();
});

test('asks before leaving the room', async () => {
  const { socket, onExit } = await showParty(lobby());
  await fireEvent.press(screen.getByRole('button', { name: 'Leave the room' }));
  expect(onExit).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Leave' }));
  expect(socket().sent.at(-1)).toEqual({ type: 'leave' });
  expect(onExit).toHaveBeenCalledTimes(1);
});

test('offers to play here again after another tab took over', async () => {
  const { socket, sockets } = await showParty(lobby());
  await act(async () => socket().drop(4000));
  await fireEvent.press(screen.getByRole('button', { name: 'Play here instead' }));
  expect(sockets).toHaveLength(2);
});

test('the lobby shows who won before tonight, and says so', async () => {
  await showParty(
    lobby({
      players: [player('a', 'Anna', { wins: 0 }), player('b', 'Bram', { colour: 'sky', wins: 2 })],
    }),
  );
  expect(screen.getByRole('button', { name: 'Bram, won 2 games' })).toBeOnTheScreen();
  expect(screen.queryByLabelText(/Anna.*won/)).toBeNull();
});

test('too few songs come with a way out', async () => {
  await showParty(
    lobby({
      settings: { ...lobby().settings, songsToWin: 10, decades: [1950] },
      matchingSongs: 19,
      startBlockedBy: 'notEnoughSongs',
    }),
  );
  expect(
    screen.getByText(
      'This game needs 30 songs and 19 match. Add another decade or lower the records to win.',
    ),
  ).toBeOnTheScreen();
});

test('the host moves anyone between teams and shuffles, a guest only moves themselves', async () => {
  const room = lobby({
    settings: { ...lobby().settings, mode: 'teamTimeline' },
    players: [player('a', 'Anna'), player('b', 'Bram', { team: 'B' })],
    startBlockedBy: 'needMorePlayers',
  });
  const { socket } = await showParty(room);
  await fireEvent.press(screen.getByRole('button', { name: 'Move Bram to A-side' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Shuffle the teams' }));
  expect(socket().sent).toContainEqual({ type: 'setTeam', playerId: 'b', team: 'A' });
  expect(socket().sent).toContainEqual({ type: 'shuffleTeams' });

  await act(async () => socket().receive({ type: 'room', room: { ...room, hostId: 'b' } }));
  expect(screen.getByRole('button', { name: 'Move Anna to B-side' })).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: 'Move Bram to A-side' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Shuffle the teams' })).toBeNull();
});
