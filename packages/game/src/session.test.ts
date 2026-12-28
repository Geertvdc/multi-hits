import { describe, expect, test } from 'vitest';

import {
  currentSong,
  isCorrectSlot,
  MAX_TOKENS,
  OFFLINE_GRACE_MS,
  removePlayer,
  setOnline,
  startTimer,
  tick,
  yearPoints,
  type Session,
} from './index';
import { act, codeOf, NOW, seats, see, song, start } from './testing';

const HOST = { isHost: true };
const SHARED = { sharedDevice: true };
const LATER = NOW + OFFLINE_GRACE_MS;

const years = (session: Session, id: string) =>
  see(session, id)
    .players.find((player) => player.id === id)!
    .timeline.map(({ year }) => year);
const player = (session: Session, id: string) =>
  see(session, id).players.find((candidate) => candidate.id === id)!;
const scores = (session: Session) => see(session, null).players.map(({ score }) => score);

/** Ann holds 1980, Bob 1990 and Cas 1970. The first song is from 1985. */
const deal = (...rest: number[]) => [1980, 1990, 1970, 1985, ...rest].map((year) => song(year));
const timeline = (settings = {}, rest = [2001, 2002, 2003, 2004, 2005]) =>
  start({ mode: 'timeline', ...settings }, seats('ann', 'bob', 'cas'), deal(...rest));

/** Ann has put 1985 in a place: 1 is right, 0 is wrong. */
const placed = (slot = 0, settings = {}) => act(timeline(settings), 'ann', { type: 'place', slot });

const closest = (settings = {}, count = 8) =>
  start(
    { mode: 'year', rounds: 5, ...settings },
    seats('ann', 'bob', 'cas'),
    Array.from({ length: count }, (_, i) => song(1980 + i)),
  );

const whoseSeats = [
  { id: 'ann', name: 'Ann', favourites: ['a', 'ab'] },
  { id: 'bob', name: 'Bob', favourites: ['b', 'ab'] },
  { id: 'cas', name: 'Cas', favourites: ['c'] },
  { id: 'dee', name: 'Dee', favourites: ['d'] },
];
const whose = (order: string[], settings = {}) =>
  start(
    { mode: 'whose', rounds: 5, ...settings },
    whoseSeats,
    order.map((id, i) => song(1980 + i, id)),
  );

describe('starting', () => {
  test('timeline deals one song each, in deck order, and the first seat starts', () => {
    const view = see(timeline(), 'ann');
    expect(view.players.map(({ timeline: songs }) => songs[0]!.year)).toEqual([1980, 1990, 1970]);
    expect(view.players.map(({ tokens }) => tokens)).toEqual([2, 2, 2]);
    expect(view).toMatchObject({ activePlayerId: 'ann', phase: 'answering', songsLeft: 5 });
    expect(currentSong(timeline()).year).toBe(1985);
  });

  test('refuses impossible games', () => {
    const songs = deal();
    expect(codeOf(() => start({}, seats('ann'), songs))).toBe('invalidPlayers');
    expect(codeOf(() => start({}, seats('ann', 'ann'), songs))).toBe('invalidPlayers');
    expect(codeOf(() => start({ mode: 'whose' }, seats('a', 'b'), songs))).toBe('invalidPlayers');
    expect(codeOf(() => start({ mode: 'whose' }, whoseSeats, songs))).toBe('notEnoughSongs');
    expect(codeOf(() => start({}, seats('a', 'b', 'c', 'd'), songs))).toBe('notEnoughSongs');
    expect(codeOf(() => start({ songsToWin: 1 }, seats('a', 'b'), songs))).toBe('invalidSettings');
    expect(codeOf(() => start({ rounds: 21 }, seats('a', 'b'), songs))).toBe('invalidSettings');
  });
});

describe('timeline', () => {
  test.each([
    [0, false],
    [1, true],
    [2, false],
  ])('1985 between 1980 and 2000: slot %i is %s', (slot, expected) => {
    expect(isCorrectSlot([song(1980), song(2000)], song(1985), slot)).toBe(expected);
  });

  test('accepts either side of a song from the same year', () => {
    expect(isCorrectSlot([song(1985)], song(1985), 0)).toBe(true);
    expect(isCorrectSlot([song(1985)], song(1985), 1)).toBe(true);
  });

  test('only the active player places, and only in a place that exists', () => {
    const session = timeline();
    expect(see(session, 'ann')).toMatchObject({ can: ['place'], openSlots: [0, 1] });
    expect(see(session, 'bob')).toMatchObject({ can: [], openSlots: [] });
    expect(codeOf(() => act(session, 'bob', { type: 'place', slot: 0 }))).toBe('notAllowed');
    for (const slot of [-1, 2, 0.5, NaN]) {
      expect(codeOf(() => act(session, 'ann', { type: 'place', slot }))).toBe('invalidAnswer');
    }
  });

  test('is revealed once everybody has challenged or passed', () => {
    let session = placed(1);
    expect(see(session, 'bob')).toMatchObject({ can: ['challenge', 'pass'], openSlots: [0] });
    expect(see(session, 'ann')).toMatchObject({ can: [], openSlots: [], yourAnswer: 1 });
    session = act(session, 'bob', { type: 'pass' });
    expect(player(session, 'bob').answered).toBe(true);
    expect(player(session, 'cas').answered).toBe(false);
    expect(codeOf(() => act(session, 'bob', { type: 'pass' }))).toBe('alreadyAnswered');
    session = act(session, 'cas', { type: 'pass' });

    expect(see(session, 'ann')).toMatchObject({
      phase: 'revealed',
      songWinnerId: 'ann',
      song: { year: 1985 },
      results: [{ playerId: 'ann', answer: 1, correct: true, points: 1 }],
    });
    expect(years(session, 'ann')).toEqual([1980, 1985]);
  });

  test('a correct challenger pays a token and wins the song', () => {
    // The last open place is taken, so there is no need to wait for Cas.
    const session = act(placed(0), 'bob', { type: 'challenge', slot: 1 });
    expect(see(session, 'cas')).toMatchObject({ phase: 'revealed', songWinnerId: 'bob' });
    expect(years(session, 'bob')).toEqual([1985, 1990]);
    expect(player(session, 'bob').tokens).toBe(1);
  });

  test('the active player wins when both places are right, and the challenge still costs', () => {
    const songs = [1985, 1990, 1970, 1985, 2000].map((year, i) => song(year, `s${i}`));
    let session = start({}, seats('ann', 'bob', 'cas'), songs);
    session = act(session, 'ann', { type: 'place', slot: 1 });
    session = act(session, 'bob', { type: 'challenge', slot: 0 });
    expect(see(session, 'bob')).toMatchObject({
      songWinnerId: 'ann',
      yourAnswer: 0,
      results: [
        { playerId: 'ann', correct: true, points: 1 },
        { playerId: 'bob', correct: true, points: 0 },
      ],
    });
    expect(player(session, 'bob').tokens).toBe(1);
  });

  test('a taken place cannot be chosen again', () => {
    expect(codeOf(() => act(placed(0), 'bob', { type: 'challenge', slot: 0 }))).toBe(
      'invalidAnswer',
    );
  });

  test('there is no challenge phase when nobody has tokens', () => {
    const base = timeline();
    const broke = { ...base, players: base.players.map((p) => ({ ...p, tokens: 0 })) };
    expect(see(act(broke, 'ann', { type: 'place', slot: 0 }), 'ann')).toMatchObject({
      phase: 'revealed',
      songWinnerId: null,
    });
  });

  test('the host can stop waiting for challenges, but cannot reveal before a placement', () => {
    expect(codeOf(() => act(timeline(), 'bob', { type: 'reveal' }, HOST))).toBe('wrongPhase');
    expect(codeOf(() => act(placed(), 'bob', { type: 'reveal' }))).toBe('notAllowed');
    expect(see(act(placed(), 'bob', { type: 'reveal' }, HOST), null).phase).toBe('revealed');
  });

  test('turns go round, and only the host or active player continues', () => {
    let session = timeline({ songsToWin: 10 });
    const order: (string | null)[] = [];
    for (let turn = 0; turn < 4; turn++) {
      const { activePlayerId } = see(session, null);
      order.push(activePlayerId);
      session = act(session, activePlayerId, { type: 'place', slot: 0 });
      session = act(session, null, { type: 'reveal' }, HOST);
      const other = activePlayerId === 'ann' ? 'bob' : 'ann';
      expect(codeOf(() => act(session, other, { type: 'next' }))).toBe('notAllowed');
      session = act(session, activePlayerId, { type: 'next' });
    }
    expect(order).toEqual(['ann', 'bob', 'cas', 'ann']);
    expect(see(session, null)).toMatchObject({ round: 5, turn: 5, song: null, placement: null });
  });

  test('the first player with enough songs wins, and then the game is over', () => {
    let session = start({ songsToWin: 3 }, seats('ann', 'bob'), [
      ...[1980, 1990, 1985, 2000, 1986, 2010].map((year) => song(year)),
    ]);
    const play = (id: string, slot: number) => {
      session = act(session, id, { type: 'place', slot });
      session = act(session, null, { type: 'reveal' }, HOST);
    };
    play('ann', 1);
    session = act(session, 'ann', { type: 'next' });
    play('bob', 0);
    session = act(session, 'bob', { type: 'next' });
    play('ann', 2);
    expect(see(session, 'ann', HOST)).toMatchObject({
      winnerIds: ['ann'],
      endReason: 'target',
      can: [],
    });
    expect(codeOf(() => act(session, 'ann', { type: 'next' }))).toBe('gameOver');
  });

  test('when songs run out, the longest timelines win', () => {
    const session = act(
      act(timeline({}, []), 'ann', { type: 'place', slot: 0 }),
      null,
      { type: 'reveal' },
      HOST,
    );
    expect(see(session, null)).toMatchObject({
      endReason: 'songsOut',
      winnerIds: ['ann', 'bob', 'cas'],
    });
  });
});

describe('the bonus', () => {
  const revealed = act(placed(1), null, { type: 'reveal' }, HOST);

  test('comes from another player, once', () => {
    expect(codeOf(() => act(revealed, 'ann', { type: 'awardBonus' }))).toBe('notAllowed');
    expect(codeOf(() => act(revealed, 'ann', { type: 'awardBonus' }, HOST))).toBe('notAllowed');
    expect(codeOf(() => act(revealed, null, { type: 'awardBonus' }, HOST))).toBe('notAllowed');
    const session = act(revealed, 'bob', { type: 'awardBonus' });
    expect(player(session, 'ann').tokens).toBe(3);
    expect(see(session, 'bob')).toMatchObject({ bonusAwarded: true, can: [] });
    expect(codeOf(() => act(session, 'cas', { type: 'awardBonus' }))).toBe('notAllowed');
  });

  test('can always be given on a shared phone', () => {
    const session = act(revealed, 'ann', { type: 'awardBonus' }, SHARED);
    expect(player(session, 'ann').tokens).toBe(3);
  });

  test('never goes over the maximum, and does not exist before the reveal or in other modes', () => {
    const rich = {
      ...revealed,
      players: revealed.players.map((p) => ({ ...p, tokens: MAX_TOKENS })),
    };
    expect(player(act(rich, 'bob', { type: 'awardBonus' }), 'ann').tokens).toBe(MAX_TOKENS);
    expect(codeOf(() => act(placed(), 'bob', { type: 'awardBonus' }))).toBe('wrongPhase');
    const year = act(closest(), null, { type: 'reveal' }, HOST);
    expect(codeOf(() => act(year, 'bob', { type: 'awardBonus' }, SHARED))).toBe('notAllowed');
  });
});

describe('closest year', () => {
  test.each([
    [1985, 5],
    [1984, 3],
    [1986, 3],
    [1987, 2],
    [1982, 2],
    [1981, 1],
    [1990, 1],
    [1991, 0],
  ])('guessing %i for 1985 gives %i', (guess, points) => {
    expect(yearPoints(guess, 1985)).toBe(points);
  });

  test('plays all rounds, reveals by itself and ends with a winner', () => {
    let session = closest();
    for (let round = 0; round < 5; round++) {
      session = act(session, 'ann', { type: 'guessYear', year: 1980 + round });
      session = act(session, 'bob', { type: 'guessYear', year: 1981 + round });
      expect(see(session, 'cas').phase).toBe('answering');
      session = act(session, 'cas', { type: 'guessYear', year: 2020 });
      expect(see(session, null).phase).toBe('revealed');
      if (round < 4) session = act(session, 'ann', { type: 'next' }, HOST);
    }
    expect(scores(session)).toEqual([25, 15, 0]);
    expect(see(session, null)).toMatchObject({ winnerIds: ['ann'], endReason: 'rounds', turn: 5 });
  });

  test('others only see that somebody answered, and an answer is final', () => {
    const session = act(closest(), 'ann', { type: 'guessYear', year: 1977 });
    expect(see(session, 'ann')).toMatchObject({ yourAnswer: 1977, can: [] });
    expect(player(session, 'ann').answered).toBe(true);
    for (const viewer of ['bob', 'cas', null]) {
      expect(JSON.stringify(see(session, viewer))).not.toContain('1977');
    }
    expect(codeOf(() => act(session, 'ann', { type: 'guessYear', year: 1980 }))).toBe(
      'alreadyAnswered',
    );
    expect(codeOf(() => act(session, 'bob', { type: 'guessYear', year: 19.5 }))).toBe(
      'invalidAnswer',
    );
    expect(codeOf(() => act(session, 'bob', { type: 'place', slot: 0 }))).toBe('notAllowed');
  });

  test('the host continues, or anyone while the host is offline', () => {
    const session = act(closest(), null, { type: 'reveal' }, HOST);
    expect(see(session, null).results).toContainEqual({
      playerId: 'ann',
      answer: null,
      correct: false,
      points: 0,
    });
    expect(codeOf(() => act(session, 'ann', { type: 'next' }))).toBe('notAllowed');
    expect(see(act(session, 'ann', { type: 'next' }, { hostOnline: false }), null).round).toBe(2);
  });

  test('ends in a draw when the songs run out', () => {
    const session = act(closest({}, 1), null, { type: 'reveal' }, HOST);
    expect(see(session, null)).toMatchObject({
      endReason: 'songsOut',
      winnerIds: ['ann', 'bob', 'cas'],
    });
  });
});

describe('whose song', () => {
  const guess = (session: Session, guesses: Record<string, string>) =>
    Object.entries(guesses).reduce(
      (state, [id, playerId]) => act(state, id, { type: 'guessOwner', playerId }),
      session,
    );

  test('a right guess is worth 2, and so is fooling only some of the others', () => {
    const session = guess(whose(['a', 'b']), { ann: 'ann', bob: 'ann', cas: 'ann', dee: 'bob' });
    expect(see(session, null)).toMatchObject({ phase: 'revealed', ownerIds: ['ann'] });
    expect(scores(session)).toEqual([2, 2, 2, 0]);
  });

  test.each([
    ['everyone', { ann: 'bob', bob: 'ann', cas: 'ann', dee: 'ann' }, [0, 2, 2, 2]],
    ['nobody', { ann: 'ann', bob: 'cas', cas: 'bob', dee: 'bob' }, [0, 0, 0, 0]],
  ])('the owner gets nothing when %s is right', (_, guesses, expected) => {
    expect(scores(guess(whose(['a', 'b']), guesses))).toEqual(expected);
  });

  test('any owner is a right answer, and owners do not score with their own guess', () => {
    const session = guess(whose(['ab', 'c']), { ann: 'bob', bob: 'ann', cas: 'bob', dee: 'ann' });
    expect(see(session, null).ownerIds).toEqual(['ann', 'bob']);
    expect(scores(session)).toEqual([0, 0, 2, 2]);
  });

  test('plays until the songs run out, and refuses unknown players', () => {
    let session = whose(['a', 'b', 'c']);
    expect(codeOf(() => guess(session, { ann: 'nobody' }))).toBe('invalidAnswer');
    for (const owner of ['ann', 'bob', 'cas']) {
      session = guess(session, { ann: owner, bob: owner, cas: owner, dee: owner });
      if (owner !== 'cas') session = act(session, 'bob', { type: 'next' }, HOST);
    }
    expect(see(session, null)).toMatchObject({ endReason: 'songsOut', winnerIds: ['dee'] });
  });

  test('when the only owner leaves, the song and their other songs go', () => {
    const session = removePlayer(whose(['a', 'b', 'a2', 'ab']), 'ann', NOW);
    expect(currentSong(session).id).toBe('b');
    expect(see(session, null)).toMatchObject({ round: 2, turn: 1, songsLeft: 1 });
  });

  test('whoever pointed at a leaver may answer again', () => {
    let session = guess(whose(['a', 'b']), { ann: 'dee', bob: 'ann' });
    session = removePlayer(session, 'dee', NOW);
    expect(see(session, 'ann')).toMatchObject({ yourAnswer: null, can: ['guessOwner'] });
    expect(see(session, 'bob')).toMatchObject({ yourAnswer: 'ann', can: [] });
    session = guess(session, { ann: 'ann', cas: 'ann' });
    expect(see(session, null).phase).toBe('revealed');
  });
});

describe('leaving', () => {
  test('when the active player leaves, bets are paid back and the next player gets a new song', () => {
    const start4 = start(
      {},
      seats('ann', 'bob', 'cas', 'dee'),
      [1980, 1990, 1970, 1960, 1985, 1986, 1987, 1988].map((year) => song(year)),
    );
    const base = {
      ...start4,
      players: start4.players.map((p) =>
        p.id === 'ann' ? { ...p, timeline: [song(1980), song(1999)] } : p,
      ),
    };
    let session = act(base, 'ann', { type: 'place', slot: 0 });
    session = act(session, 'cas', { type: 'challenge', slot: 1 });
    expect(player(session, 'cas').tokens).toBe(1);
    session = removePlayer(session, 'ann', NOW);
    expect(see(session, null)).toMatchObject({
      activePlayerId: 'bob',
      phase: 'answering',
      round: 2,
      challenges: [],
      placement: null,
    });
    expect(player(session, 'cas').tokens).toBe(2);
    expect(currentSong(session).year).toBe(1986);
  });

  test('during answering the turn passes on, also from the last seat', () => {
    expect(see(removePlayer(timeline(), 'ann', NOW), null).activePlayerId).toBe('bob');
    let session = timeline();
    for (const id of ['ann', 'bob']) {
      session = act(session, id, { type: 'place', slot: 0 });
      session = act(session, null, { type: 'reveal' }, HOST);
      session = act(session, id, { type: 'next' });
    }
    expect(see(session, null).activePlayerId).toBe('cas');
    expect(see(removePlayer(session, 'cas', NOW), null).activePlayerId).toBe('ann');
  });

  test('after the reveal the result stays, and the right player is up next', () => {
    const revealed = act(placed(1), null, { type: 'reveal' }, HOST);
    const session = removePlayer(revealed, 'ann', NOW);
    expect(see(session, 'bob')).toMatchObject({
      phase: 'revealed',
      activePlayerId: null,
      songWinnerId: null,
      results: [],
      can: [],
    });
    expect(see(act(session, null, { type: 'next' }, HOST), null).activePlayerId).toBe('bob');
  });

  test('two leavers after the reveal still leave the right player up', () => {
    let session = start({}, seats('a', 'b', 'c', 'd'), [
      ...[1980, 1981, 1982, 1983, 1984, 1985, 1986].map((year) => song(year)),
    ]);
    session = act(session, 'a', { type: 'place', slot: 0 });
    session = act(session, null, { type: 'reveal' }, HOST);
    session = removePlayer(removePlayer(session, 'a', NOW), 'b', NOW);
    expect(see(act(session, null, { type: 'next' }, HOST), null).activePlayerId).toBe('c');
  });

  test('a waiting player who leaves no longer holds up the reveal', () => {
    const waitingForCas = act(placed(), 'bob', { type: 'pass' });
    expect(see(removePlayer(waitingForCas, 'cas', NOW), null).phase).toBe('revealed');
    let year = act(closest(), 'ann', { type: 'guessYear', year: 1980 });
    year = act(year, 'bob', { type: 'guessYear', year: 1980 });
    expect(see(removePlayer(year, 'cas', NOW), null).phase).toBe('revealed');
  });

  test('with too few players the leaders win, and the secret song stays secret', () => {
    let session = removePlayer(timeline(), 'cas', NOW);
    expect(see(session, null).endReason).toBeNull();
    session = removePlayer(session, 'ann', NOW);
    expect(see(session, 'bob')).toMatchObject({
      endReason: 'tooFewPlayers',
      winnerIds: ['bob'],
      song: null,
      can: [],
    });
    // The final standing stays when the winner leaves as well.
    expect(see(removePlayer(session, 'bob', NOW), null).winnerIds).toEqual(['bob']);
    expect(removePlayer(session, 'unknown', NOW)).toBe(session);
  });
});

describe('offline', () => {
  test('the game waits 30 seconds, and then plays on', () => {
    let session = act(closest(), 'ann', { type: 'guessYear', year: 1980 });
    session = act(session, 'bob', { type: 'guessYear', year: 1980 });
    session = setOnline(session, 'cas', false, NOW);
    expect(player(session, 'cas').online).toBe(false);
    // Reporting it again does not start the 30 seconds again.
    session = setOnline(session, 'cas', false, NOW + 20_000);
    expect(see(tick(session, LATER - 1), null).phase).toBe('answering');
    expect(see(tick(session, LATER), null).phase).toBe('revealed');
  });

  test('coming back in time counts', () => {
    let session = setOnline(timeline(), 'ann', false, NOW);
    session = setOnline(session, 'ann', true, LATER - 1);
    expect(see(tick(session, LATER + 60_000), null).phase).toBe('answering');
  });

  test('an active player who is away loses the turn, and is passed over after that', () => {
    let session = tick(setOnline(timeline(), 'ann', false, NOW), LATER);
    expect(see(session, null)).toMatchObject({
      phase: 'revealed',
      songWinnerId: null,
      results: [{ playerId: 'ann', answer: null, correct: false, points: 0 }],
    });
    const order: (string | null)[] = [];
    for (let turn = 0; turn < 3; turn++) {
      session = act(session, null, { type: 'next' }, { ...HOST, now: LATER });
      const { activePlayerId } = see(session, null, { now: LATER });
      order.push(activePlayerId);
      session = act(session, activePlayerId, { type: 'place', slot: 0 }, { now: LATER });
      session = act(session, null, { type: 'reveal' }, { ...HOST, now: LATER });
    }
    expect(order).toEqual(['bob', 'cas', 'bob']);
  });

  test('an offline challenger counts as having passed', () => {
    let session = setOnline(placed(), 'cas', false, NOW);
    session = act(session, 'bob', { type: 'pass' });
    expect(see(session, null).phase).toBe('challenging');
    expect(see(tick(session, LATER), null).phase).toBe('revealed');
  });
});

describe('deadlines', () => {
  test('start with the music, once, and a late answer does not count', () => {
    let session = closest({ answerSeconds: 30 });
    expect(see(session, null).deadlineAt).toBeNull();
    session = startTimer(session, NOW);
    expect(see(startTimer(session, NOW + 5000), null).deadlineAt).toBe(NOW + 30_000);
    expect(see(tick(session, NOW + 29_999), null).phase).toBe('answering');
    expect(see(tick(session, NOW + 30_000), null)).toMatchObject({
      phase: 'revealed',
      deadlineAt: null,
    });
    const late = () =>
      act(session, 'ann', { type: 'guessYear', year: 1980 }, { now: NOW + 30_000 });
    expect(codeOf(late)).toBe('wrongPhase');
    expect(see(session, 'ann', { now: NOW + 30_000 })).toMatchObject({
      phase: 'revealed',
      can: [],
    });
  });

  test('a placement counts until the very last moment', () => {
    const session = startTimer(timeline({ answerSeconds: 30 }), NOW);
    const place = (now: number) => act(session, 'ann', { type: 'place', slot: 1 }, { now });
    expect(see(place(NOW + 29_999), null, { now: NOW + 29_999 })).toMatchObject({
      phase: 'challenging',
      placement: 1,
      deadlineAt: NOW + 29_999 + 15_000,
    });
    expect(codeOf(() => place(NOW + 30_000))).toBe('wrongPhase');
  });

  test('a missed placement skips the turn', () => {
    const session = tick(startTimer(timeline({ answerSeconds: 60 }), NOW), NOW + 60_000);
    expect(see(session, 'bob')).toMatchObject({
      phase: 'revealed',
      placement: null,
      songWinnerId: null,
    });
  });

  test.each([
    [30 as const, 15],
    [60 as const, 30],
  ])('with %i seconds to place there are %i to challenge', (answerSeconds, seconds) => {
    const session = placed(0, { answerSeconds });
    expect(see(session, null).deadlineAt).toBe(NOW + seconds * 1000);
    expect(startTimer(session, NOW + 1)).toBe(session);
    expect(see(tick(session, NOW + seconds * 1000), null).phase).toBe('revealed');
  });

  test('do not exist without a time limit', () => {
    expect(see(startTimer(timeline(), NOW), null).deadlineAt).toBeNull();
    expect(see(placed(), null).deadlineAt).toBeNull();
  });
});

describe('skipping a song', () => {
  test('starts the same turn again with another song and clears the deadline', () => {
    const base = closest({ answerSeconds: 30 });
    let session = act(startTimer(base, NOW), 'ann', { type: 'guessYear', year: 1980 });
    expect(codeOf(() => act(session, 'ann', { type: 'skipSong' }))).toBe('notAllowed');
    session = act(session, 'ann', { type: 'skipSong' }, HOST);
    expect(currentSong(session).year).toBe(1981);
    expect(see(session, 'ann')).toMatchObject({
      round: 2,
      turn: 1,
      yourAnswer: null,
      deadlineAt: null,
      can: ['guessYear'],
    });
  });

  test('pays back tokens and keeps the turn, also on a shared phone', () => {
    const base = timeline();
    const longer = {
      ...base,
      players: base.players.map((p) =>
        p.id === 'ann' ? { ...p, timeline: [song(1960), song(1961)] } : p,
      ),
    };
    let session = act(longer, 'ann', { type: 'place', slot: 0 });
    session = act(session, 'bob', { type: 'challenge', slot: 1 });
    session = act(session, 'cas', { type: 'skipSong' }, SHARED);
    expect(player(session, 'bob').tokens).toBe(2);
    expect(see(session, null)).toMatchObject({ activePlayerId: 'ann', phase: 'answering' });
  });

  test('is too late after the reveal, and ends the game without songs left', () => {
    const revealed = act(placed(), null, { type: 'reveal' }, HOST);
    expect(codeOf(() => act(revealed, null, { type: 'skipSong' }, HOST))).toBe('wrongPhase');
    const session = act(closest({}, 1), null, { type: 'skipSong' }, HOST);
    expect(see(session, null)).toMatchObject({ endReason: 'songsOut', song: null });
  });
});

test('a stored game continues exactly where it was', () => {
  const session = act(placed(0, { answerSeconds: 30 }), 'cas', { type: 'pass' });
  const restored = JSON.parse(JSON.stringify(session)) as Session;
  expect(restored).toEqual(session);
  const finish = (state: Session) => act(state, 'bob', { type: 'challenge', slot: 1 });
  expect(finish(restored)).toEqual(finish(session));
});

test('actions do not change the session they start from', () => {
  const session = placed();
  const copy = JSON.parse(JSON.stringify(session)) as Session;
  act(session, 'bob', { type: 'challenge', slot: 1 });
  removePlayer(session, 'ann', NOW);
  expect(session).toEqual(copy);
});
