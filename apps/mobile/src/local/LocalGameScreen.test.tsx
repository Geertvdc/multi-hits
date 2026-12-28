import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { Phone, skipReveal } from '../game/testing';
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

  // The field stays above the players, or it would slide behind the keyboard.
  const drawn = JSON.stringify(screen.toJSON());
  expect(drawn.indexOf('Add a player')).toBeLessThan(drawn.indexOf('Remove Anna'));

  await screen.unmount();
  await open();
  expect(await screen.findByRole('button', { name: 'Remove Kim' })).toBeOnTheScreen();
});

test('too few matching songs stop the game, with a reason', async () => {
  await remember({ mode: 'timeline', songsToWin: 7 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Change songs and time: All decades, every genre, no limit');
  await fireEvent.press(screen.getByRole('checkbox', { name: '1980s' }));
  expect(screen.getByText('10 songs match')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Start the game' })).toBeDisabled();
  expect(
    screen.getAllByText(
      'This game needs 21 songs and 10 match. Add another decade or lower the records to win.',
    )[0],
  ).toBeOnTheScreen();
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
  await skipReveal();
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
  expect(screen.getByText('1 of 2 have had their turn. No peeking!')).toBeOnTheScreen();
  await press('I’m Bram');
  // Bram starts from the middle again and does not see what Anna did.
  expect(screen.queryByText(/1998/)).toBeNull();
  await press('1 year later');
  await press('Lock in 1989');
  expectNoSecrets();
  await press('Show the answer');
  // Nobody has seen it yet, although the screen opens on it.
  expect(screen.queryByLabelText(/in total$/)).toBeNull();
  await skipReveal();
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

test('two teams pass the phone to each other, each time to another captain', async () => {
  await remember({ mode: 'teamTimeline', songsToWin: 3 }, ['Anna', 'Bram', 'Kim']);
  await open();
  expect(await screen.findByRole('button', { name: 'Move Kim to B-side' })).toBeOnTheScreen();
  await press('Move Bram to A-side');
  expect(screen.getByText('Both teams need someone.')).toBeOnTheScreen();
  expect(screen.getByRole('button', { name: 'Start the game' })).toBeDisabled();
  await press('Move Bram to B-side');
  await press('Start the game');

  expect(screen.getByText('A-side')).toBeOnTheScreen();
  expect(screen.getByText('Talk it over together. Anna decides this time.')).toBeOnTheScreen();
  await press('We’re ready');
  await unpack('A-side’s records');
  await fireEvent.press(screen.getAllByRole('radio', { name: /^(Before|After)/ })[0]!);
  await press('Place it here');
  expect(screen.getByRole('radio', { name: 'B-side' })).toBeOnTheScreen();
  await press('Reveal the answer');
  await skipReveal();
  await press('Next song');
  expect(screen.getByText('Talk it over together. Bram decides this time.')).toBeOnTheScreen();

  const saved = await loadGame();
  expect(saved?.session.teams.map(({ members }) => members.map(({ name }) => name))).toEqual([
    ['Anna', 'Kim'],
    ['Bram'],
  ]);
});

test('after a game for teams everyone in the winning team has a win, and the others start', async () => {
  await remember({ mode: 'teamTimeline', songsToWin: 3 }, ['Anna', 'Bram', 'Kim']);
  await open();
  await screen.findByRole('button', { name: 'Start the game' });
  await press('Start the game');
  jest.useFakeTimers();
  try {
    const settle = () => act(() => jest.advanceTimersByTimeAsync(4_000));
    /** A-side is always right and B-side always wrong. */
    for (let turn = 1; turn <= 3; turn += 1) {
      const isA = turn % 2 === 1;
      const { session } = (await loadGame())!;
      const years = session.players.find(({ id }) => id === (isA ? 'A' : 'B'))!.timeline;
      const right = years.filter(({ year }) => year < session.song.year).length;
      await press('We’re ready');
      await unpack(`${isA ? 'A' : 'B'}-side’s records`);
      const gaps = screen.getAllByRole('radio', { name: /^(Before|After|Between)/ });
      await fireEvent.press(gaps[isA ? right : right === 0 ? 1 : 0]!);
      await press('Place it here');
      await press('Reveal the answer');
      await settle();
      await settle();
      await press(turn < 3 ? 'Next song' : 'See who won');
    }
    await settle();
    expect(screen.getByText('A-side wins!')).toBeOnTheScreen();
    expect(screen.getByText('Anna and Kim')).toBeOnTheScreen();
    await press('Play again');
    expect(screen.getByText('Talk it over together. Bram decides this time.')).toBeOnTheScreen();
    expect((await loadGame())!.wins).toEqual({ Anna: 1, Kim: 1 });
  } finally {
    jest.useRealTimers();
  }
});

test('in tug of war the teams guess one after the other, and see the answer together', async () => {
  await remember({ mode: 'tugOfWar', rounds: 5 });
  await open();
  await screen.findByRole('button', { name: 'Start the game' });
  await press('Start the game');
  for (const [line, year] of [
    ['You guess first. Whisper, or the others will hear the year!', '1980'],
    ['The other team has guessed. No peeking!', '1990'],
  ] as const) {
    expect(screen.getByText(line)).toBeOnTheScreen();
    await press('We’re ready');
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/You said/);
    await fireEvent.changeText(screen.getByLabelText(/type a year/), year);
    await press(`Lock in ${year}`);
  }
  expect(screen.getByText('Put the phone where everyone can see it.')).toBeOnTheScreen();
  expectNoSecrets();
});

test('in prove it the phone stays in the middle, and every bid has its own time', async () => {
  await remember({ mode: 'proveIt', rounds: 5, answerSeconds: 30 });
  await open();
  await screen.findByRole('button', { name: 'Start the game' });
  await press('Start the game');
  expect(screen.getByLabelText('Phone in the middle')).toBeOnTheScreen();
  await press('We’re ready');
  expect(await screen.findByRole('button', { name: 'Pause the music' })).toBeOnTheScreen();
  expectNoSecrets();
  await press('Open the bidding');
  await press('Outbid');
  await press('Prove it!');
  expect(screen.getByText('B-side said: within 4 years')).toBeOnTheScreen();
  const { session } = (await loadGame())!;
  expect(session.deadlineAt).not.toBeNull();
  expect(session.activePlayerId).toBe('B');
  await fireEvent.changeText(screen.getByLabelText(/type a year/), String(session.song.year));
  await press(/^Lock in/);
  await skipReveal();
  expect(screen.getByText('Proven!')).toBeOnTheScreen();
  await press('Next song');
  // No passing round: the next team opens at once.
  expect(screen.getByRole('button', { name: 'Open the bidding' })).toBeEnabled();
});

test('damaged setup data never blocks the game', () => {
  expect(parseSetup('[').players).toEqual([]);
  expect(parseSetup('{"players":[null,{"name":"Bo"},{"name":"bo"},{"name":7}]}').players).toEqual([
    { name: 'Bo', colour: 'coral', team: 'A' },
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

test('closest year: whoever never turns the dial has no guess, and the answer still comes', async () => {
  await remember({ mode: 'year', rounds: 5, answerSeconds: 30 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  jest.useFakeTimers();
  try {
    for (const name of ['Anna', 'Bram']) {
      await press(`I’m ${name}`);
      await act(() => jest.advanceTimersByTimeAsync(100));
      await act(() => jest.advanceTimersByTimeAsync(31_000));
    }
    await press('Show the answer');
    await act(() => jest.advanceTimersByTimeAsync(2_000));
    expect(screen.getByText('Nobody guessed.')).toBeOnTheScreen();
    expect(screen.getAllByLabelText(/No guess, 0 points/)).toHaveLength(2);
  } finally {
    jest.useRealTimers();
  }
});

test('wins are kept by name when the seats rotate', async () => {
  await remember({ mode: 'year', rounds: 5 });
  await open();
  await screen.findByRole('button', { name: 'Remove Anna' });
  await press('Start the game');
  jest.useFakeTimers();
  try {
    const settle = (ms = 2_000) => act(() => jest.advanceTimersByTimeAsync(ms));
    /** Bram never guesses close, so Anna wins every time. */
    const playGame = async () => {
      for (let round = 1; round <= 5; round += 1) {
        for (let turn = 0; turn < 2; turn += 1) {
          const isAnna = screen.queryByRole('button', { name: 'I’m Anna' }) !== null;
          await press(isAnna ? 'I’m Anna' : 'I’m Bram');
          const { year } = (await loadGame())!.session.song;
          await fireEvent.changeText(
            screen.getByLabelText(/type a year/),
            String(isAnna ? year : year > 1980 ? 1950 : 2020),
          );
          await press(/^Lock in/);
        }
        await press('Show the answer');
        await settle();
        await settle();
        await press(round < 5 ? 'Next song' : 'See who won');
      }
      await settle();
    };
    await playGame();
    expect(screen.getByText('Anna wins!')).toBeOnTheScreen();
    expect(screen.queryByText(/^Tonight/)).toBeNull();
    await press('Play again');
    expect(screen.getByRole('button', { name: 'I’m Bram' })).toBeOnTheScreen();
    await playGame();
    expect(screen.getByText('Tonight: Anna 2')).toBeOnTheScreen();
  } finally {
    jest.useRealTimers();
  }
});

test('games saved by an older version are thrown away', async () => {
  await AsyncStorage.setItem('multi-hits/local-game/v1', '{"id":1}');
  expect(await loadGame()).toBeNull();
  expect(await AsyncStorage.getItem('multi-hits/local-game/v1')).toBeNull();
});
