import { describe, expect, test } from 'vitest';

import { ENCORE_ROUNDS, LIMITS, removePlayer, suggestedLength, type Session } from './index';
import { act, NOW, seats, see, song, start } from './testing';

const HOST = { isHost: true };
const ROUNDS = 5;

const begin = (songs = 20) =>
  start(
    { mode: 'year', rounds: ROUNDS },
    seats('ann', 'bob', 'cas'),
    Array.from({ length: songs }, (_, i) => song(1980 + i)),
  );

/** Everyone in `exact` guesses the year; the others are far off. */
function playRound(before: Session, exact: readonly string[]): Session {
  return before.players.reduce(
    (session, { id }) =>
      act(session, id, {
        type: 'guessYear',
        year: exact.includes(id) ? before.song.year : 1900,
      }),
    before,
  );
}
const next = (session: Session) => act(session, null, { type: 'next' }, HOST);

/** The last normal round has been revealed. */
function afterLastRound(exact: readonly string[], songs?: number): Session {
  let session = playRound(begin(songs), exact);
  while (session.turn < ROUNDS) session = playRound(next(session), exact);
  return session;
}

describe('encore', () => {
  test('a shared lead adds a round for everyone, and the highest total wins', () => {
    const tied = afterLastRound(['ann', 'bob']);
    expect(see(tied, 'ann', HOST)).toMatchObject({
      turn: ROUNDS,
      endReason: null,
      winnerIds: [],
      can: ['next'],
    });
    const encore = next(tied);
    expect(see(encore, 'cas')).toMatchObject({ turn: ROUNDS + 1, can: ['guessYear'] });
    expect(see(playRound(encore, ['bob', 'cas']), 'ann', HOST)).toMatchObject({
      endReason: 'rounds',
      winnerIds: ['bob'],
      can: [],
    });
  });

  test('there is none when one player leads', () => {
    expect(see(afterLastRound(['ann']), null)).toMatchObject({ endReason: 'rounds' });
  });

  test('after three ties it is a draw', () => {
    let session = afterLastRound(['ann', 'bob']);
    for (let extra = 1; extra <= ENCORE_ROUNDS; extra++) {
      expect(see(session, null).endReason).toBeNull();
      session = playRound(next(session), []);
      expect(see(session, null).turn).toBe(ROUNDS + extra);
    }
    expect(see(session, null)).toMatchObject({ endReason: 'rounds', winnerIds: ['ann', 'bob'] });
  });

  test('without songs left it is a draw at once', () => {
    expect(see(afterLastRound(['ann', 'bob'], ROUNDS), null)).toMatchObject({
      endReason: 'rounds',
      winnerIds: ['ann', 'bob'],
    });
    const encore = next(afterLastRound(['ann', 'bob'], ROUNDS + 1));
    expect(see(act(encore, null, { type: 'skipSong' }, HOST), null)).toMatchObject({
      endReason: 'songsOut',
      winnerIds: ['ann', 'bob'],
    });
  });

  test('the game ends when someone leaves and breaks the tie', () => {
    const tied = afterLastRound(['ann', 'bob']);
    expect(see(removePlayer(tied, 'cas', NOW), null).endReason).toBeNull();
    expect(see(removePlayer(tied, 'ann', NOW), null)).toMatchObject({
      endReason: 'rounds',
      winnerIds: ['bob'],
    });
  });
});

test('the suggested length fits the mode', () => {
  const songsToWin = (players: number) => suggestedLength('timeline', players).songsToWin;
  expect([1, 2, 3, 4, 5, 6, 12].map(songsToWin)).toEqual([10, 10, 8, 6, 5, 5, 5]);
  expect([2, 6, 7, 12].map((players) => suggestedLength('year', players).rounds)).toEqual([
    10, 10, 8, 8,
  ]);
  expect(suggestedLength('whose', 0).rounds).toBeLessThanOrEqual(LIMITS.rounds.max);
});
