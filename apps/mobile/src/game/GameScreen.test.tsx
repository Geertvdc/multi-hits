import type { Song } from '@multi-hits/catalog';
import {
  type Action,
  applyAction,
  createSession,
  DEFAULT_SETTINGS,
  GameError,
  removePlayer,
  type PlayerSeat,
  type Session,
  type Settings,
  viewFor,
} from '@multi-hits/game';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { useEffect, useState } from 'react';
import * as Reanimated from 'react-native-reanimated';

import { awardTexts } from './Awards';
import { GameScreen } from './GameScreen';
import { Phone, skipReveal } from './testing';

const song = (year: number): Song => ({
  id: `id-${year}`,
  uri: `spotify:track:${year}`,
  title: `Title ${year}`,
  artist: `Artist ${year}`,
  year,
  genres: ['pop'],
});
const seat = (name: string, favourites?: string[]): PlayerSeat => ({
  id: name.toLowerCase(),
  name,
  favourites,
});
const COLOURS = { anna: 'coral', bram: 'sky', kim: 'lime' } as const;

function begin(settings: Partial<Settings>, years: number[], seats: PlayerSeat[]): Session {
  return createSession({
    settings: { ...DEFAULT_SETTINGS, ...settings },
    seats,
    songs: years.map(song),
    now: Date.now(),
  });
}

let latest: Session;

/** Plays a real session. `viewer` is a player, or 'shared' for a phone that goes round. */
function Table({
  start,
  viewer,
  isHost = false,
  paused,
  onPlayAgain,
  freshAnswer,
  wins,
}: {
  start: Session;
  viewer: string;
  isHost?: boolean;
  paused?: boolean;
  onPlayAgain?: () => void;
  freshAnswer?: boolean;
  wins?: Record<string, number>;
}) {
  const [session, setSession] = useState(start);
  useEffect(() => {
    latest = session;
  });
  const [now] = useState(() => Date.now());
  const sharedDevice = viewer === 'shared';
  const you = sharedDevice
    ? (session.activePlayerId ??
      viewFor(session, null, { now, isHost: true, sharedDevice }).players.find(
        ({ answered }) => !answered,
      )?.id ??
      null)
    : viewer;
  const context = { now, isHost, sharedDevice };
  const perform = (id: string | null, action: Action) => {
    try {
      setSession(applyAction(session, id, action, context));
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
    }
  };
  return (
    <Phone>
      <GameScreen
        view={viewFor(session, you, context)}
        colours={COLOURS}
        sharedDevice={sharedDevice}
        send={(action) => perform(you, action)}
        sendAs={sharedDevice ? perform : undefined}
        paused={paused}
        freshAnswer={freshAnswer}
        wins={wins}
        playing
        onLeave={onLeave}
        onPlayAgain={onPlayAgain}
      />
    </Phone>
  );
}
const onLeave = jest.fn();
const context = { now: 0, isHost: false, sharedDevice: false };

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));
const choose = (name: string | RegExp) => fireEvent.press(screen.getByRole('radio', { name }));
/** The crate is drawn once its width is known. */
const unpack = (label: string) =>
  fireEvent(screen.getByLabelText(label), 'layout', {
    nativeEvent: { layout: { width: 358, height: 300, x: 0, y: 0 } },
  });

/** The poster next to the record also waits for its width. */
const hangPoster = () =>
  fireEvent(screen.getByTestId('record-stage'), 'layout', {
    nativeEvent: { layout: { width: 358, height: 210, x: 0, y: 0 } },
  });

beforeEach(() => onLeave.mockClear());

describe('timeline on one phone', () => {
  // Anna starts with 1980, Bram with 1990, Kim with 2000. Then 1985, 1995 …
  const table = () =>
    begin(
      { songsToWin: 3 },
      [1980, 1990, 2000, 1985, 1995, 2005, 1970, 1987, 1999],
      [seat('Anna'), seat('Bram'), seat('Kim')],
    );

  test('the active player places a song, nobody disagrees, and it is theirs', async () => {
    await render(<Table start={table()} viewer="shared" />);
    await unpack('Anna’s records');
    expect(screen.getByRole('button', { name: 'Pick a gap' })).toBeDisabled();

    await choose('After 1980');
    await press('Place it here');
    await hangPoster();
    expect(screen.getByText('Anna says')).toBeOnTheScreen();
    expect(screen.getByText('After 1980')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/1985/)).toBeNull();

    await press('Reveal the answer');
    await skipReveal();
    expect(screen.getByText('Spot on!')).toBeOnTheScreen();
    expect(screen.getByText('Anna wins the record.')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('1985, Title 1985, Artist 1985')[0]).toBeOnTheScreen();

    await press('Anna named it: +1 token');
    expect(screen.getByText('Anna earned a token for the artist and title')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Anna named it: +1 token' })).toBeNull();
    expect(latest.players[0]!.tokens).toBe(3);

    await press('Next song');
    expect(screen.getByLabelText('Bram’s records')).toBeOnTheScreen();
  });

  test('someone calls out, bets on another gap and takes the record', async () => {
    await render(<Table start={table()} viewer="shared" />);
    await unpack('Anna’s records');
    await choose('Before 1980');
    await press('Place it here');

    expect(screen.queryByRole('radio', { name: 'After 1980' })).toBeNull();
    await choose('Kim');
    expect(screen.getByText(/costs 1 of your 2 tokens/)).toBeOnTheScreen();
    expect(screen.queryByRole('radio', { name: /Before 1980/ })).toBeNull();
    await choose('After 1980');
    await press('Bet 1 token');

    // No gap is left, so the answer comes by itself.
    await skipReveal();
    expect(screen.getByLabelText('Kim steals it!')).toBeOnTheScreen();
    expect(screen.getByText('From Anna, for 1 token.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kim bet on after 1980. Wins the record.')).toBeOnTheScreen();
    expect(latest.players[2]!.tokens).toBe(1);
  });

  test('a wrong place says where the song belongs', async () => {
    await render(<Table start={table()} viewer="shared" />);
    await unpack('Anna’s records');
    await choose('Before 1980');
    await press('Place it here');
    await press('Reveal the answer');
    await skipReveal();
    expect(screen.getByText('Not there')).toBeOnTheScreen();
    expect(screen.getByText('It belongs after 1980. Nobody gets the record.')).toBeOnTheScreen();
  });

  test('the menu shows scores and records, replaces a song and asks before leaving', async () => {
    await render(<Table start={table()} viewer="shared" />);
    await press('Scores and more');
    await press(/^Bram, 1 records, 2 tokens/);
    expect(screen.getByLabelText('Bram’s records')).toBeOnTheScreen();
    await press('Replace this song');
    expect(latest.round).toBe(2);

    await press('Scores and more');
    await press('Leave the game');
    expect(onLeave).not.toHaveBeenCalled();
    await press('Leave');
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  test('the last song is revealed before the winner is', async () => {
    const onPlayAgain = jest.fn();
    let session = table();
    // Anna already has a second record; one more wins.
    session = {
      ...session,
      players: session.players.map((player) =>
        player.id === 'anna' ? { ...player, timeline: [...player.timeline, song(1983)] } : player,
      ),
    };
    await render(<Table start={session} viewer="shared" onPlayAgain={onPlayAgain} />);
    await unpack('Anna’s records');
    await choose('After 1983');
    await press('Place it here');
    await press('Reveal the answer');
    await skipReveal();
    expect(screen.getByText('Spot on!')).toBeOnTheScreen();
    expect(screen.queryByText('Anna wins!')).toBeNull();

    await press('See who won');
    expect(screen.getByText('Anna wins!')).toBeOnTheScreen();
    expect(screen.getByText('First to 3 records.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Anna’s winning records')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Play again' })).toBeDisabled();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Play again' })).toBeEnabled());
    await press('Play again');
    expect(onPlayAgain).toHaveBeenCalled();
  });
});

describe('timeline on everyone’s own phone', () => {
  const table = () =>
    begin({}, [1980, 1990, 2000, 1985, 1995], [seat('Anna'), seat('Bram'), seat('Kim')]);

  test('a watcher sees whose turn it is and can look at both crates', async () => {
    await render(<Table start={table()} viewer="bram" />);
    expect(screen.getByText('Anna is looking for the right gap')).toBeOnTheScreen();
    expect(screen.getByLabelText('Anna’s records')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Place it here' })).toBeNull();
    await choose('Yours');
    expect(screen.getByLabelText('Your records')).toBeOnTheScreen();
  });

  test('a watcher bets or passes, and then waits', async () => {
    const placed = applyAction(table(), 'anna', { type: 'place', slot: 0 }, context);
    await render(<Table start={placed} viewer="bram" />);
    await unpack('Anna’s records');
    expect(screen.getByRole('button', { name: 'Bet 1 token' })).toBeDisabled();
    expect(screen.getByLabelText('Before 1980, placed by Anna')).toBeOnTheScreen();
    await press('Pass');
    expect(screen.getByText('Waiting for Kim')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Reveal now' })).toBeNull();
  });

  test('the player who stole the record is told so', async () => {
    const placed = applyAction(table(), 'anna', { type: 'place', slot: 0 }, context);
    await render(<Table start={placed} viewer="bram" />);
    await unpack('Anna’s records');
    await choose('After 1980');
    await hangPoster();
    expect(screen.getByText('You say')).toBeOnTheScreen();
    expect(screen.getByText('Anna says before 1980.')).toBeOnTheScreen();
    await press('Bet 1 token');
    await skipReveal();
    expect(screen.getByLabelText('You steal it!')).toBeOnTheScreen();
    expect(screen.getByText('Waiting for Anna to go on')).toBeOnTheScreen();
  });

  test('nothing works while disconnected', async () => {
    await render(<Table start={table()} viewer="anna" paused />);
    await unpack('Your records');
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Pick a gap' })).toBeDisabled();
  });
});

test('closest year: guess, wait, and see everyone by distance', async () => {
  const start = begin(
    { mode: 'year', rounds: 5 },
    [1984, 1999],
    [seat('Anna'), seat('Bram'), seat('Kim')],
  );
  const others = applyAction(start, 'kim', { type: 'guessYear', year: 1970 }, context);
  await render(<Table start={others} viewer="anna" isHost />);
  expect(screen.getByText('Round 1 of 5')).toBeOnTheScreen();
  await fireEvent.changeText(screen.getByLabelText(/type a year/), '1985');
  await press('Lock in 1985');
  expect(screen.getByText('Waiting for Bram')).toBeOnTheScreen();
  expect(screen.queryByText(/1984/)).toBeNull();

  await press('Reveal now');
  await skipReveal();
  expect(screen.getByText('So close!')).toBeOnTheScreen();
  // The year is only on the sleeve.
  expect(screen.getAllByText('1984')).toHaveLength(1);
  expect(screen.getByText('You were closest, 1 year off.')).toBeOnTheScreen();
  const rows = screen.getAllByLabelText(/in total$/);
  expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
    'You: 1985, 1 year too late, 3 points, 3 in total',
    'Kim: 1970, 14 years too early, 0 points, 0 in total',
    'Bram: No guess, 0 points, 0 in total',
  ]);
  await press('Next song');
  expect(screen.getByRole('button', { name: 'Turn the dial' })).toBeDisabled();
});

test('closest year: the year on the dial counts when the time is up', async () => {
  jest.useFakeTimers();
  try {
    const start = begin(
      { mode: 'year', answerSeconds: 30 },
      [1984, 1999],
      [seat('Anna'), seat('Bram')],
    );
    await render(<Table start={{ ...start, deadlineAt: Date.now() + 30_000 }} viewer="anna" />);
    await press('10 years earlier');
    await act(() => jest.advanceTimersByTimeAsync(29_000));
    expect(latest.answers).toEqual([]);
    await act(() => jest.advanceTimersByTimeAsync(500));
    expect(latest.answers).toEqual([{ playerId: 'anna', answer: 1978 }]);
  } finally {
    jest.useRealTimers();
  }
});

test('whose song: pick a player, then see who owned it', async () => {
  const start = begin(
    { mode: 'whose', rounds: 5 },
    [1984, 1999],
    [seat('Anna', ['id-1999']), seat('Bram', ['id-1984']), seat('Kim', ['id-1984'])],
  );
  const others = applyAction(
    applyAction(start, 'kim', { type: 'guessOwner', playerId: 'kim' }, context),
    'bram',
    { type: 'guessOwner', playerId: 'anna' },
    context,
  );
  await render(<Table start={others} viewer="anna" />);
  expect(screen.getAllByRole('radio')).toHaveLength(3);
  expect(screen.getByRole('button', { name: 'Pick a player' })).toBeDisabled();
  await choose('Bram');
  await press('Lock in Bram');
  await skipReveal();

  expect(screen.getByText('It was Bram and Kim!')).toBeOnTheScreen();
  expect(screen.getByText('Everyone knew!')).toBeOnTheScreen();
  expect(screen.getByLabelText('You: Said Bram, right!, 2 points, 2 in total')).toBeOnTheScreen();
  expect(screen.getByLabelText('Kim: Picked this song, 0 points, 0 in total')).toBeOnTheScreen();
});

describe('the end', () => {
  test('a draw after the last round', async () => {
    const seats = [seat('Anna'), seat('Bram')];
    // Without another song there is no encore.
    const start = { ...begin({ mode: 'year', rounds: 5 }, [1984], seats), turn: 5 };
    const almost = applyAction(start, 'anna', { type: 'guessYear', year: 1984 }, context);
    await render(<Table start={almost} viewer="bram" />);
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1984');
    await press('Lock in 1984');
    await skipReveal();
    expect(screen.getByText('Bullseye!')).toBeOnTheScreen();
    expect(screen.getByText('Anna and you got it exactly right!')).toBeOnTheScreen();
    await press('See who won');
    expect(screen.getByText('It’s a draw!')).toBeOnTheScreen();
    expect(screen.getByText('Anna and you')).toBeOnTheScreen();
    expect(screen.getByText('Equal after 5 rounds.')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Play again' })).toBeNull();
  });

  test('songs that run out without an answer go straight to the result', async () => {
    const start = begin({ mode: 'year' }, [1984], [seat('Anna'), seat('Bram')]);
    const over = applyAction(start, null, { type: 'skipSong' }, { ...context, isHost: true });
    await render(<Table start={over} viewer="anna" />);
    expect(screen.getByText('It’s a draw!')).toBeOnTheScreen();
    expect(screen.getByText('The songs ran out, so the leaders share the win.')).toBeOnTheScreen();
  });

  test('too few players', async () => {
    const start = begin({}, [1980, 1990, 1985, 1995], [seat('Anna'), seat('Bram')]);
    await render(<Table start={removePlayer(start, 'bram', Date.now())} viewer="anna" />);
    expect(screen.getByText('You win!')).toBeOnTheScreen();
    expect(screen.getByText('Too few players are left, so the leader wins.')).toBeOnTheScreen();
    expect(
      within(screen.getByLabelText('Anna, you, 1 records')).getByText('Anna'),
    ).toBeOnTheScreen();
  });
});

describe('the suspense', () => {
  const hidden = { includeHiddenElements: true };
  const table = () =>
    begin({ songsToWin: 5 }, [1980, 1990, 1985, 1995], [seat('Anna'), seat('Bram')]);
  const placed = () => applyAction(table(), 'anna', { type: 'place', slot: 1 }, context);
  const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('sleeve, song, year, verdict and then the buttons', async () => {
    await render(<Table start={placed()} viewer="anna" isHost />);
    await press('Reveal now');
    expect(screen.queryByText('Title 1985', hidden)).toBeNull();
    expect(screen.queryByLabelText('Spot on!')).toBeNull();
    await wait(510);
    expect(screen.getByText('Title 1985', hidden)).toBeOnTheScreen();
    expect(screen.queryByText('Spot on!')).toBeNull();
    await wait(500);
    expect(screen.getByText('Spot on!')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Next song' })).toBeNull();
    await wait(110);
    // There, but a tap that was still on its way does nothing yet.
    await press('Next song');
    expect(latest.round).toBe(1);
    await wait(310);
    await press('Next song');
    expect(latest.round).toBe(2);
  });

  test('a reloaded answer is there at once, a handed over one is not', async () => {
    const revealed = applyAction(placed(), null, { type: 'reveal' }, { ...context, isHost: true });
    await render(<Table start={revealed} viewer="anna" />);
    expect(screen.getByText('Spot on!')).toBeOnTheScreen();
    expect(screen.queryByTestId('skip-reveal', hidden)).toBeNull();
    await screen.unmount();
    await render(<Table start={revealed} viewer="anna" freshAnswer />);
    expect(screen.queryByText('Spot on!')).toBeNull();
  });

  test('reduced motion shows everything at once', async () => {
    const reduced = jest.spyOn(Reanimated, 'useReducedMotion').mockReturnValue(true);
    try {
      await render(<Table start={placed()} viewer="anna" isHost />);
      await press('Reveal now');
      expect(screen.getByText('Spot on!')).toBeOnTheScreen();
      expect(screen.getByText('Title 1985', hidden)).toBeOnTheScreen();
    } finally {
      reduced.mockRestore();
    }
  });

  test('the score in the header does not give the answer away', async () => {
    const seats = [seat('Anna'), seat('Bram')];
    const start = begin({ mode: 'year', rounds: 5 }, [1984, 1999], seats);
    const almost = applyAction(start, 'anna', { type: 'guessYear', year: 1970 }, context);
    await render(<Table start={almost} viewer="bram" />);
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1984');
    await press('Lock in 1984');
    expect(screen.getByLabelText('0 points')).toBeOnTheScreen();
    await wait(1500);
    expect(screen.getByLabelText('5 points')).toBeOnTheScreen();
  });
});

describe('when the time is up', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test('a chosen gap is placed, although nobody confirmed it', async () => {
    const start = begin({ answerSeconds: 30 }, [1980, 1990, 1985], [seat('Anna'), seat('Bram')]);
    await render(<Table start={{ ...start, deadlineAt: Date.now() + 30_000 }} viewer="anna" />);
    await unpack('Your records');
    await choose('After 1980');
    await act(() => jest.advanceTimersByTimeAsync(29_000));
    expect(latest.placement).toBeNull();
    await act(() => jest.advanceTimersByTimeAsync(500));
    expect(latest.placement).toBe(1);
  });

  test('a dial that nobody touched is not a guess', async () => {
    const start = begin(
      { mode: 'year', answerSeconds: 30 },
      [1984, 1999],
      [seat('Anna'), seat('Bram')],
    );
    await render(<Table start={{ ...start, deadlineAt: Date.now() + 30_000 }} viewer="anna" />);
    expect(screen.getByRole('button', { name: 'Turn the dial' })).toBeDisabled();
    await act(() => jest.advanceTimersByTimeAsync(31_000));
    expect(latest.answers).toEqual([]);
    // Typing the year it starts on does count.
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1988');
    expect(screen.getByRole('button', { name: 'Lock in 1988' })).toBeEnabled();
  });
});

test('a song from the same year as a record belongs on either side of it', async () => {
  const start = begin({}, [1984, 1970, 1984, 1995], [seat('Anna'), seat('Bram')]);
  const anna = { ...start.players[0]!, timeline: [{ ...song(1984), id: 'mine' }, song(1990)] };
  const session = { ...start, players: [anna, start.players[1]!] };
  const wrong = applyAction(session, 'anna', { type: 'place', slot: 2 }, context);
  const over = applyAction(wrong, null, { type: 'reveal' }, { ...context, isHost: true });
  await render(<Table start={over} viewer="anna" />);
  expect(
    screen.getByText(
      'It belongs right before or after the record from 1984. Nobody gets the record.',
    ),
  ).toBeOnTheScreen();
});

test('one owner is named once, with how many knew', async () => {
  const start = begin(
    { mode: 'whose', rounds: 5 },
    [1984],
    [seat('Anna'), seat('Bram', ['id-1984']), seat('Kim'), seat('Zoe')],
  );
  const guess = (session: Session, id: string, playerId: string) =>
    applyAction(session, id, { type: 'guessOwner', playerId }, context);
  const over = guess(
    guess(guess(guess(start, 'anna', 'bram'), 'bram', 'bram'), 'kim', 'anna'),
    'zoe',
    'kim',
  );
  await render(<Table start={over} viewer="kim" />);
  expect(screen.getByText('It was Bram!')).toBeOnTheScreen();
  expect(screen.getByText('1 of 3 guessed right.')).toBeOnTheScreen();
  expect(screen.getAllByRole('image', { name: 'Bram' })).toHaveLength(1);
});

describe('the encore', () => {
  /** Anna and Bram are level after the last normal round. */
  const level = (turn: number, years = [1984, 1999]) => {
    const seats = [seat('Anna'), seat('Bram')];
    const start = { ...begin({ mode: 'year', rounds: 5 }, years, seats), turn };
    const almost = applyAction(start, 'anna', { type: 'guessYear', year: 1984 }, context);
    return applyAction(almost, 'bram', { type: 'guessYear', year: 1984 }, context);
  };

  test('is announced on the answer that leads to it, and has its own number', async () => {
    await render(<Table start={level(5)} viewer="anna" isHost />);
    expect(screen.getByText('You and Bram are level. One more song!')).toBeOnTheScreen();
    await press('Play the encore');
    expect(screen.getByText('Encore 1')).toBeOnTheScreen();
  });

  test.each([
    [8, 'Still level after 3 encores.'],
    [6, 'Still level after 1 encore.'],
  ])('a draw in round %i', async (turn, text) => {
    await render(<Table start={level(turn, [1984])} viewer="anna" />);
    await press('See who won');
    expect(screen.getByText(text)).toBeOnTheScreen();
  });

  test('can be won', async () => {
    const seats = [seat('Anna'), seat('Bram')];
    const start = { ...begin({ mode: 'year', rounds: 5 }, [1984, 1999], seats), turn: 6 };
    const almost = applyAction(start, 'anna', { type: 'guessYear', year: 1984 }, context);
    const over = applyAction(almost, 'bram', { type: 'guessYear', year: 1950 }, context);
    await render(<Table start={over} viewer="anna" />);
    await press('See who won');
    expect(screen.getByText('Won in the encore.')).toBeOnTheScreen();
  });
});

describe('tonight', () => {
  const over = () => {
    const seats = [seat('Anna'), seat('Bram')];
    const start = { ...begin({ mode: 'year', rounds: 5 }, [1984], seats), turn: 5 };
    const almost = applyAction(start, 'anna', { type: 'guessYear', year: 1984 }, context);
    return applyAction(almost, 'bram', { type: 'guessYear', year: 1950 }, context);
  };

  test('shows the wins from the second game on', async () => {
    await render(<Table start={over()} viewer="bram" wins={{ anna: 1, bram: 2 }} />);
    await press('See who won');
    expect(screen.getByText('Tonight: Bram 2, Anna 1')).toBeOnTheScreen();
  });

  test('says nothing after the first game', async () => {
    await render(<Table start={over()} viewer="bram" wins={{ anna: 1, bram: 0 }} />);
    await press('See who won');
    expect(screen.queryByText(/Tonight/)).toBeNull();
  });
});

test('awards say who won them and why, with the right number of everything', async () => {
  const start = begin({ mode: 'year', rounds: 5 }, [1984], [seat('Anna'), seat('Bram')]);
  const over = applyAction(start, null, { type: 'skipSong' }, { ...context, isHost: true });
  const view = viewFor(over, 'anna', context);
  await render(
    <Phone>
      <GameScreen
        view={{
          ...view,
          awards: [
            { id: 'bullseye', playerId: 'bram', value: 3 },
            { id: 'timeTraveller', playerId: 'anna', value: 34 },
          ],
        }}
        colours={COLOURS}
        sharedDevice={false}
        send={jest.fn()}
        playing
        onLeave={onLeave}
      />
    </Phone>,
  );
  expect(screen.getByLabelText('Bullseye: Bram. Exactly right 3 times.')).toBeOnTheScreen();
  expect(screen.getByLabelText('Time traveller: You. Once off by 34 years.')).toBeOnTheScreen();

  expect(awardTexts.pickpocket.line(1)).toBe('Stole 1 record. Check your pockets.');
  expect(awardTexts.pickpocket.line(2)).toBe('Stole 2 records. Check your pockets.');
  expect(awardTexts.highRoller.line(1)).toBe('Lost 1 token. Regrets nothing.');
  expect(awardTexts.pokerFace.line(1)).toBe('Fooled the room once.');
});

describe('team timeline on your own phone', () => {
  const inTeams: PlayerSeat[] = [
    { ...seat('Anna'), team: 'A' },
    { ...seat('Bram'), team: 'B' },
    { ...seat('Kim'), team: 'A' },
    { ...seat('Dee'), team: 'B' },
  ];
  // A-side starts with 1980 and B-side with 1990. The first song is from 1985.
  const table = () =>
    begin({ mode: 'teamTimeline', songsToWin: 3 }, [1980, 1990, 1985, 1995, 2005], inTeams);

  test('a teammate advises, and only the captain places', async () => {
    await render(<Table start={table()} viewer="kim" />);
    await unpack('Your records');
    expect(screen.getByText('Anna decides')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Place it here' })).toBeNull();
    await choose('After 1980');
    expect(latest.suggestions).toEqual([{ playerId: 'kim', answer: 1 }]);
    expect(latest.placement).toBeNull();

    const advised = latest;
    await screen.unmount();
    await render(<Table start={advised} viewer="anna" />);
    await unpack('Your records');
    expect(screen.getByText('Your turn')).toBeOnTheScreen();
    await choose('After 1980, Kim would say this');
    await press('Place it here');
    expect(latest.placement).toBe(1);
  });

  test('the other team never sees the advice', async () => {
    const advised = applyAction(table(), 'kim', { type: 'suggest', answer: 1 }, context);
    await render(<Table start={advised} viewer="bram" />);
    await unpack('A-side’s records');
    expect(screen.getByText('Anna is looking for the right gap')).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/Kim/);
  });

  test('a team hears that a teammate would not bet, and steals anyway', async () => {
    const placed = applyAction(table(), 'anna', { type: 'place', slot: 0 }, context);
    await render(<Table start={placed} viewer="dee" />);
    await press('I wouldn’t bet');
    const advised = latest;
    await screen.unmount();

    await render(<Table start={advised} viewer="bram" />);
    expect(screen.getByText('No bet, if it’s up to Dee.')).toBeOnTheScreen();
    await unpack('A-side’s records');
    await choose('After 1980');
    await press('Bet 1 token');
    await skipReveal();
    expect(screen.getByText('You steal it!')).toBeOnTheScreen();
    expect(screen.getByText('From A-side, for 1 token.')).toBeOnTheScreen();
  });

  test('the result names everyone in the winning team', async () => {
    let session = applyAction(table(), 'anna', { type: 'place', slot: 1 }, context);
    session = applyAction(session, 'bram', { type: 'pass' }, context);
    session = removePlayer(removePlayer(session, 'bram', 0), 'dee', 0);
    await render(<Table start={session} viewer="kim" />);
    expect(screen.getByText('You win!')).toBeOnTheScreen();
    expect(screen.getByText('Anna and Kim')).toBeOnTheScreen();
    expect(screen.getByText('Nobody is left in the other team.')).toBeOnTheScreen();
  });
});

describe('tug of war', () => {
  const table = () =>
    begin(
      { mode: 'tugOfWar', rounds: 5 },
      [1985, 1995, 2005, 2010],
      [
        { ...seat('Anna'), team: 'A' },
        { ...seat('Bram'), team: 'B' },
        { ...seat('Kim'), team: 'A' },
      ],
    );
  const guess = (session: Session, id: string, year: number) =>
    applyAction(session, id, { type: 'guessYear', year }, context);

  test('shows who is ready, but no guesses, and then how the average came about', async () => {
    await render(<Table start={guess(table(), 'anna', 1981)} viewer="kim" />);
    expect(screen.getByLabelText(/^The rope is in the middle/)).toBeOnTheScreen();
    expect(JSON.stringify(screen.toJSON())).not.toMatch(/1981/);
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1987');
    await press('Lock in 1987');
    expect(screen.getByLabelText(/^Guesses. Anna is ready, Kim is ready, Bram/)).toBeOnTheScreen();
    expect(screen.getByText('Waiting for Bram')).toBeOnTheScreen();

    const waiting = latest;
    await screen.unmount();
    await render(<Table start={guess(waiting, 'bram', 1980)} viewer="kim" freshAnswer />);
    await skipReveal();
    expect(screen.getByText('You pull!')).toBeOnTheScreen();
    expect(screen.getByText('You were 1 year off, against 5 years.')).toBeOnTheScreen();
    expect(screen.getByText('Anna 1981, You 1987')).toBeOnTheScreen();
    expect(screen.getByLabelText('The rope is 1 of 4 steps towards A-side.')).toBeOnTheScreen();
  });

  test('on one phone each team enters one year', async () => {
    await render(<Table start={table()} viewer="shared" />);
    for (const year of ['1985', '1985']) {
      await fireEvent.changeText(screen.getByLabelText(/type a year/), year);
      await press(`Lock in ${year}`);
    }
    await skipReveal();
    expect(screen.getByText('Stuck!')).toBeOnTheScreen();
    expect(
      screen.getByText('Both teams were exactly right, so the rope stays where it is.'),
    ).toBeOnTheScreen();
  });
});

describe('prove it', () => {
  // The first song is from 1985.
  const table = () =>
    begin(
      { mode: 'proveIt', rounds: 5 },
      [1985, 1995, 2005, 2010],
      [
        { ...seat('Anna'), team: 'A' },
        { ...seat('Bram'), team: 'B' },
        { ...seat('Kim'), team: 'A' },
      ],
    );

  test('on one phone both teams bid on their own half, until one has to prove it', async () => {
    await render(<Table start={table()} viewer="shared" />);
    await hangPoster();
    expect(screen.queryByRole('button', { name: 'Prove it!' })).toBeNull();
    await press('Bolder: one year less');
    await press('Open the bidding');
    expect(screen.getByText('A-side says')).toBeOnTheScreen();
    // B-side starts just below it, and cannot go up.
    expect(screen.getByRole('button', { name: 'Safer: one year more' })).toBeDisabled();
    await press('Outbid');
    expect(latest.bid).toEqual({ playerId: 'B', years: 3 });
    await press('Prove it!');
    expect(screen.getByText('B-side said: within 3 years')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1981');
    await press('Lock in 1981');
    await skipReveal();
    expect(screen.getByText('Busted!')).toBeOnTheScreen();
    expect(
      screen.getByText('4 years off, but B-side said within 3 years. The point goes to A-side.'),
    ).toBeOnTheScreen();
  });

  test('teammates send suggestions, and the captain decides', async () => {
    await render(<Table start={table()} viewer="kim" />);
    await press('Suggest it');
    expect(latest.bid).toBeNull();
    expect(screen.getByText('You: Within 5 years')).toBeOnTheScreen();
    const advised = latest;
    await screen.unmount();

    await render(<Table start={advised} viewer="anna" />);
    expect(screen.getByText('Kim: Within 5 years')).toBeOnTheScreen();
    await press('Open the bidding');
    expect(screen.queryByRole('button', { name: 'Outbid' })).toBeNull();
    const opened = latest;
    await screen.unmount();

    await render(<Table start={opened} viewer="bram" />);
    await press('Prove it!');
    expect(screen.getByText('Anna has to name the year')).toBeOnTheScreen();
    const doubted = latest;
    await screen.unmount();

    await render(<Table start={doubted} viewer="anna" />);
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1988');
    await press('Lock in 1988');
    await skipReveal();
    expect(screen.getByText('Proven!')).toBeOnTheScreen();
    expect(
      screen.getByText('3 years off, and 5 was enough. The point goes to you.'),
    ).toBeOnTheScreen();
  });
});
