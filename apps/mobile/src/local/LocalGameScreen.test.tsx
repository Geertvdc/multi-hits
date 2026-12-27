import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Phone } from '../game/testing';
import { createFakePlayback, type FakePlayback } from '../playback/fake-playback';
import { spotifyPlayback as silentPlayback } from '../playback/spotify.web';
import { LocalGameScreen } from './LocalGameScreen';
import { GAME_KEY, loadGame } from './savedGame';
import { parseSetup, SETUP_KEY } from './setup';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** The list is still being filled, so tests bring their own songs. */
jest.mock('../../../../packages/catalog/src/songs.json', () =>
  Array.from({ length: 70 }, (_, index) => ({
    id: `secret-id-${index}`,
    uri: `spotify:track:secret-${index}`,
    title: `Secret title ${index}`,
    artist: `Secret artist ${index}`,
    year: 1955 + index,
    genres: index % 2 ? ['pop'] : ['rock'],
  })),
);

const onExit = jest.fn();
let playback: FakePlayback;

const open = (props: { continueSaved?: boolean } = {}) =>
  render(
    <Phone>
      <LocalGameScreen playback={playback} onExit={onExit} {...props} />
    </Phone>,
  );
const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const unpack = (label: string) =>
  fireEvent(screen.getByLabelText(label), 'layout', {
    nativeEvent: { layout: { width: 358, height: 300, x: 0, y: 0 } },
  });
const add = async (name: string) => {
  await fireEvent.changeText(screen.getByLabelText(/^Add a player/), name);
  await press('Add player');
};
const remember = (settings: object, names = ['Anna', 'Bram']) =>
  AsyncStorage.setItem(
    SETUP_KEY,
    JSON.stringify({ players: names.map((name) => ({ name })), settings, ownLength: true }),
  );
const expectNoSecrets = () => {
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/secret/i);
};

beforeEach(async () => {
  await loadGame();
  await AsyncStorage.clear();
  onExit.mockClear();
  playback = createFakePlayback();
});

test('names are added, checked and remembered', async () => {
  await open();
  const start = () => screen.getByRole('button', { name: 'Start the game' });
  expect(await screen.findByText('Timeline needs at least 2 players.')).toBeOnTheScreen();
  expect(start()).toBeDisabled();

  await add('Anna');
  await add('anna');
  expect(screen.getByText('There already is a player called anna')).toBeOnTheScreen();
  await add('Bram');
  expect(start()).toBeEnabled();
  // Two players get a longer game than three.
  expect(screen.getByLabelText('Records to win')).toHaveProp('aria-valuetext', '10 records');
  await add('Kim');
  expect(screen.getByLabelText('Records to win')).toHaveProp('aria-valuetext', '8 records');

  await screen.unmount();
  await open();
  expect(await screen.findByRole('button', { name: 'Remove Kim' })).toBeOnTheScreen();
});

test('too few matching songs stop the game, with a reason', async () => {
  await remember({ mode: 'timeline', songsToWin: 7 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await fireEvent.press(screen.getByRole('checkbox', { name: '1980s' }));
  expect(screen.getByText('10 songs match')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Start the game' })).toBeDisabled();
  expect(screen.getAllByText(/^This game needs 14\./)[0]).toBeOnTheScreen();
});

test('timeline: the phone goes round, hides everything, and each round has its own music', async () => {
  await remember({ mode: 'timeline', songsToWin: 5 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');

  expect(screen.getByLabelText('Pass the phone to')).toBeOnTheScreen();
  expectNoSecrets();
  expect(playback.play).not.toHaveBeenCalled();

  await press('I’m Anna');
  expect(playback.play).toHaveBeenCalledTimes(1);
  await unpack('Anna’s records');
  await fireEvent.press(screen.getByRole('radio', { name: /^Before/ }));
  await press('Place it here');
  await press('Reveal the answer');
  await press('Next song');

  expect(screen.getByRole('button', { name: 'I’m Bram' })).toBeOnTheScreen();
  expectNoSecrets();
  expect(playback.pause).toHaveBeenCalled();
  expect(playback.play).toHaveBeenCalledTimes(1);
  await press('I’m Bram');
  expect(playback.play).toHaveBeenCalledTimes(2);
  expect(playback.play.mock.calls[1]![0]).not.toBe(playback.play.mock.calls[0]![0]);
});

test('closest year: one after the other, then everyone looks at the answer', async () => {
  await remember({ mode: 'year', rounds: 5 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  await press('I’m Anna');
  await press('10 years later');
  await press('Lock in 1998');

  expect(screen.queryByText(/1998/)).toBeNull();
  expect(screen.getByText('1 of 2 have guessed. No peeking!')).toBeOnTheScreen();
  await press('I’m Bram');
  // Bram starts from the middle again and does not see what Anna did.
  expect(screen.queryByText(/1998/)).toBeNull();
  await press('Lock in 1988');
  expectNoSecrets();
  await press('Show the answer');
  expect(screen.getAllByLabelText(/in total$/)).toHaveLength(2);
  expect(playback.play).toHaveBeenCalledTimes(1);

  await press('Next song');
  // The other one starts.
  expect(screen.getByRole('button', { name: 'I’m Bram' })).toBeOnTheScreen();
});

test('closest year: everyone gets their own time, and running out does not cost the others theirs', async () => {
  await remember({ mode: 'year', rounds: 5, answerSeconds: 30 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  expect(screen.queryByRole('timer')).toBeNull();
  jest.useFakeTimers();
  try {
    await press('I’m Anna');
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByRole('timer')).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(31_000));
    expect(screen.getByRole('button', { name: 'I’m Bram' })).toBeOnTheScreen();
    await act(() => jest.advanceTimersByTimeAsync(60_000));
    await press('I’m Bram');
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(screen.getByLabelText('30 seconds left')).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});

test('after a restart the game goes on from the hand-over screen, with fresh time', async () => {
  await remember({ mode: 'timeline', songsToWin: 5, answerSeconds: 30 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  await press('I’m Anna');
  await unpack('Anna’s records');
  await fireEvent.press(screen.getByRole('radio', { name: /^Before/ }));
  await press('Place it here');
  await press('Reveal the answer');
  await screen.unmount();

  const saved = (await loadGame())!;
  expect(saved.session.phase).toBe('revealed');
  // The app was closed with a deadline that has long passed.
  await AsyncStorage.setItem(
    GAME_KEY,
    JSON.stringify({
      ...saved,
      session: { ...saved.session, phase: 'answering', placement: null, deadlineAt: 5 },
    }),
  );

  await open();
  expect(await screen.findByText('Timeline with Anna and Bram. Song 1.')).toBeOnTheScreen();
  expectNoSecrets();
  await press('Continue game');
  await screen.findByRole('button', { name: 'I’m Anna' });
  expectNoSecrets();
  await press('I’m Anna');
  expect(screen.getByRole('button', { name: 'Pick a gap' })).toBeOnTheScreen();
});

test('the home screen can go straight to the saved game', async () => {
  await remember({ mode: 'year' });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  await press('I’m Anna');
  await press('Scores and more');
  await press('Leave the game');
  await press('Leave');
  expect(onExit).toHaveBeenCalledTimes(1);
  await screen.unmount();

  await open({ continueSaved: true });
  expect(await screen.findByRole('button', { name: 'I’m Anna' })).toBeOnTheScreen();
});

test.each(['{"id":1}', 'nonsense', '{"id":1,"session":{"players":[]},"colours":{}}'])(
  'a saved game that cannot be read is thrown away: %s',
  async (json) => {
    await AsyncStorage.setItem(GAME_KEY, json);
    expect(await loadGame()).toBeNull();
    await loadGame();
    expect(await AsyncStorage.getItem(GAME_KEY)).toBeNull();
  },
);

test('damaged setup data never blocks the game', () => {
  expect(parseSetup('[').players).toEqual([]);
  expect(parseSetup('{"players":[null,{"name":"Bo"},{"name":"bo"},{"name":7}]}').players).toEqual([
    { name: 'Bo', colour: 'coral' },
  ]);
  expect(
    parseSetup('{"settings":{"mode":"whose","songsToWin":99,"genres":["x"]}}').settings,
  ).toEqual(expect.objectContaining({ mode: 'timeline', genres: [] }));
});

test('a song that will not play can be tried again or replaced', async () => {
  const { PlaybackError } = jest.requireActual('../playback/playback');
  playback.play.mockRejectedValueOnce(new PlaybackError('unplayable', 'X'));
  await remember({ mode: 'timeline', songsToWin: 5 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  await press('I’m Anna');
  expect(await screen.findByText('This song will not play')).toBeOnTheScreen();
  await press('Replace this song');
  expect(await screen.findByRole('button', { name: 'Pause the music' })).toBeOnTheScreen();
  expect(playback.play).toHaveBeenCalledTimes(2);
  // Same turn, so the phone stays where it is.
  expect(screen.getByRole('button', { name: 'Pick a gap' })).toBeOnTheScreen();
});

test('without music, the game says so and time still runs', async () => {
  await remember({ mode: 'timeline', songsToWin: 5, answerSeconds: 60 });
  await render(
    <Phone>
      <LocalGameScreen playback={silentPlayback} onExit={onExit} />
    </Phone>,
  );
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  await press('I’m Anna');
  expect(screen.getByText(/^Practice without sound/)).toBeOnTheScreen();
  expect(await screen.findByRole('timer')).toBeOnTheScreen();
});
