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
import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { useEffect, useState } from 'react';

import { GameScreen } from './GameScreen';
import { Phone } from './testing';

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
}: {
  start: Session;
  viewer: string;
  isHost?: boolean;
  paused?: boolean;
  onPlayAgain?: () => void;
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
  const act = (id: string | null, action: Action) => {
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
        send={(action) => act(you, action)}
        sendAs={sharedDevice ? act : undefined}
        paused={paused}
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
    expect(screen.getByText('Anna says after 1980.')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/1985/)).toBeNull();

    await press('Reveal the answer');
    expect(screen.getByText('Spot on!')).toBeOnTheScreen();
    expect(screen.getByText('Anna wins the record.')).toBeOnTheScreen();
    expect(screen.getAllByLabelText('1985, Title 1985, Artist 1985')[0]).toBeOnTheScreen();

    await press('Named the artist and title');
    expect(screen.getByText('Anna earned a token for the artist and title')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Named the artist and title' })).toBeNull();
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
    expect(screen.getByText('Stolen!')).toBeOnTheScreen();
    expect(screen.getByText('Kim bet on the right gap and takes the record.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Kim bet on after 1980. Wins the record.')).toBeOnTheScreen();
    expect(latest.players[2]!.tokens).toBe(1);
  });

  test('a wrong place says where the song belongs', async () => {
    await render(<Table start={table()} viewer="shared" />);
    await unpack('Anna’s records');
    await choose('Before 1980');
    await press('Place it here');
    await press('Reveal the answer');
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
    expect(screen.getByText('Spot on!')).toBeOnTheScreen();
    expect(screen.queryByText('Anna wins!')).toBeNull();

    await press('See who won');
    expect(screen.getByText('Anna wins!')).toBeOnTheScreen();
    expect(screen.getByText('First to 3 records.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Anna’s winning records')).toBeOnTheScreen();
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
    await press('Bet 1 token');
    expect(screen.getByText('You bet on the right gap, so the record is yours.')).toBeOnTheScreen();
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
  expect(screen.getAllByText('1984')[0]).toBeOnTheScreen();
  expect(screen.getByText('You were closest, 1 year off.')).toBeOnTheScreen();
  const rows = screen.getAllByLabelText(/in total$/);
  expect(rows.map((row) => row.props.accessibilityLabel)).toEqual([
    'You: 1985, 1 year too late, 3 points, 3 in total',
    'Kim: 1970, 14 years too early, 0 points, 0 in total',
    'Bram: No guess, 0 points, 0 in total',
  ]);
  await press('Next song');
  expect(screen.getByRole('button', { name: 'Lock in 1988' })).toBeOnTheScreen();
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
    await jest.advanceTimersByTimeAsync(29_000);
    expect(latest.answers).toEqual([]);
    await jest.advanceTimersByTimeAsync(500);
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

  expect(screen.getByText('You knew it!')).toBeOnTheScreen();
  expect(screen.getByText('Picked by Bram and Kim. Everyone knew!')).toBeOnTheScreen();
  expect(screen.getByLabelText('You: Said Bram, right!, 2 points, 2 in total')).toBeOnTheScreen();
  expect(screen.getByLabelText('Kim: Picked this song, 0 points, 0 in total')).toBeOnTheScreen();
});

describe('the end', () => {
  test('a draw after the last round', async () => {
    const seats = [seat('Anna'), seat('Bram')];
    const start = { ...begin({ mode: 'year', rounds: 5 }, [1984, 1999], seats), turn: 5 };
    const almost = applyAction(start, 'anna', { type: 'guessYear', year: 1984 }, context);
    await render(<Table start={almost} viewer="bram" />);
    await fireEvent.changeText(screen.getByLabelText(/type a year/), '1984');
    await press('Lock in 1984');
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
