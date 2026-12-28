import { describe, expect, test } from 'vitest';

import { awardsFor, type Contender, type RevealedSong } from './awards';
import { removePlayer, type Mode, type RoundResult } from './index';
import { act, NOW, seats, see, song, start } from './testing';

const HOST = { isHost: true };

const revealed = (changes: Partial<RevealedSong> = {}): RevealedSong => ({
  turn: 1,
  year: 1980,
  activePlayerId: null,
  songWinnerId: null,
  bets: [],
  ownerIds: [],
  results: [],
  bonusAwarded: false,
  ...changes,
});
const times = (count: number, entry: RevealedSong) => Array<RevealedSong>(count).fill(entry);
/** Songs that lead to nothing, to get past the minimum. */
const dull = times(3, revealed());

/** Ann wins with 9; Bob has 5, Cas 3 and Dee 3. */
const players: Contender[] = [
  { id: 'ann', score: 9, isWinner: true },
  { id: 'bob', score: 5, isWinner: false },
  { id: 'cas', score: 3, isWinner: false },
  { id: 'dee', score: 3, isWinner: false },
];
const give = (mode: Mode, history: readonly RevealedSong[], who = players) =>
  awardsFor(mode, who, history).map(({ id, playerId, value }) => `${id} ${playerId} ${value}`);

const turnOf = (activePlayerId: string, songWinnerId: string | null, ...bettors: string[]) =>
  revealed({
    activePlayerId,
    songWinnerId,
    bets: bettors.map((playerId, slot) => ({ playerId, slot })),
  });

const result = (playerId: string, answer: RoundResult['answer'], points = 0, correct = false) => ({
  playerId,
  answer,
  points,
  correct,
});
/** One song from 1980, with the guesses. */
const guesses = (answers: Record<string, number | null>) =>
  revealed({
    results: Object.entries(answers).map(([id, answer]) => result(id, answer, 0, answer === 1980)),
  });

describe('timeline', () => {
  test('pickpocket: from one steal', () => {
    expect(give('timeline', dull)).toEqual([]);
    expect(give('timeline', [...dull, turnOf('ann', 'bob', 'bob')])).toEqual(['pickpocket bob 1']);
  });

  test('on a roll: three own turns right in a row', () => {
    const right = turnOf('bob', 'bob');
    const others = turnOf('ann', null);
    const wrong = turnOf('bob', null);
    expect(give('timeline', [right, right, wrong, right, right])).toEqual([]);
    expect(give('timeline', [right, others, right, others, right])).toEqual(['onARoll bob 3']);
  });

  test('high roller: two bets that did not bring the song', () => {
    const lost = turnOf('ann', 'ann', 'cas');
    expect(give('timeline', [...dull, lost])).toEqual([]);
    expect(give('timeline', [...dull, lost, lost])).toEqual(['highRoller cas 2']);
  });
});

describe('closest year', () => {
  test('bullseye: two exact', () => {
    const exact = guesses({ bob: 1980 });
    expect(give('year', [...dull, exact])).toEqual([]);
    expect(give('year', [...dull, exact, exact])).toEqual(['bullseye bob 2']);
  });

  test('time traveller: fifteen years off, either way', () => {
    expect(give('year', [...dull, guesses({ bob: 1994 })])).toEqual([]);
    expect(give('year', [...dull, guesses({ bob: 1995 })])).toEqual(['timeTraveller bob 15']);
    expect(give('year', [...dull, guesses({ bob: 1960 })])).toEqual(['timeTraveller bob 20']);
  });

  test('stuck in the past: four years too early on average, over three answers', () => {
    const early = guesses({ bob: 1976 });
    expect(give('year', [early, early, guesses({ bob: null })])).toEqual([]);
    expect(give('year', [early, early, guesses({ bob: 1977 })])).toEqual([]);
    expect(give('year', times(3, guesses({ bob: 1984 })))).toEqual([]);
    // Without the missing answer: (4 + 4 + 6) / 3 = 4.67.
    const history = [early, early, guesses({ bob: null }), guesses({ bob: 1974 })];
    expect(give('year', history)).toEqual(['stuckInThePast bob 5']);
  });
});

describe('whose song', () => {
  const round = (...results: RoundResult[]) => revealed({ ownerIds: ['ann'], results });

  test('mind reader: three owners found, not counting your own songs', () => {
    const right = round(result('ann', 'ann', 0, true), result('bob', 'ann', 2, true));
    expect(give('whose', [...dull, right, right])).toEqual([]);
    expect(give('whose', [...dull, right, right, right])).toEqual(['mindReader bob 3']);
  });

  test('poker face: owner points in two rounds', () => {
    const fooled = round(result('ann', 'bob', 2), result('bob', 'cas'));
    expect(give('whose', [...dull, fooled])).toEqual([]);
    expect(give('whose', [...dull, fooled, fooled])).toEqual(['pokerFace ann 2']);
  });
});

describe('sharing out', () => {
  const steal = (id: string) => turnOf('x', id, id);

  test('nothing before three songs', () => {
    expect(give('timeline', [steal('bob'), steal('bob')])).toEqual([]);
    expect(give('timeline', [steal('bob'), steal('bob'), steal('bob')])).toHaveLength(1);
  });

  test('a tie goes to a loser, then to the lower score, then to the first seat', () => {
    const all = ['ann', 'bob', 'cas', 'dee'].map(steal);
    expect(give('timeline', all)).toEqual(['pickpocket cas 1']);
    expect(give('timeline', all, players.slice(0, 2))).toEqual(['pickpocket bob 1']);
  });

  test('the winner can get one, for the best result', () => {
    expect(give('timeline', [steal('ann'), steal('ann'), steal('bob')])).toEqual([
      'pickpocket ann 2',
    ]);
  });

  test('nobody gets two', () => {
    const lost = turnOf('x', null, 'bob');
    const history = [steal('bob'), lost, lost];
    expect(give('timeline', history)).toEqual(['pickpocket bob 1']);
    // Dee has lost as many tokens, so Dee gets the second award.
    const shared = turnOf('x', null, 'bob', 'dee');
    expect(give('timeline', [steal('bob'), shared, shared])).toEqual([
      'pickpocket bob 1',
      'highRoller dee 2',
    ]);
  });

  test('players who left are ignored', () => {
    const history = [steal('eve'), steal('eve'), steal('bob')];
    expect(give('timeline', history)).toEqual(['pickpocket bob 1']);
  });
});

describe('in a game', () => {
  test('the history has every revealed song, and the awards wait for the end', () => {
    // Ann holds 1980, Bob 1990 and Cas 1970.
    const years = [1980, 1990, 1970, 1985, 1986, 1987, 1988, 1989];
    let session = start(
      { songsToWin: 10 },
      seats('ann', 'bob', 'cas'),
      years.map((year) => song(year)),
    );
    session = act(session, null, { type: 'skipSong' }, HOST);
    expect(session.history).toEqual([]);
    session = act(session, 'ann', { type: 'place', slot: 0 });
    session = act(session, 'bob', { type: 'challenge', slot: 1 });
    session = act(session, 'cas', { type: 'awardBonus' });
    expect(session.history).toEqual([
      {
        turn: 1,
        year: 1986,
        activePlayerId: 'ann',
        songWinnerId: 'bob',
        bets: [{ playerId: 'bob', slot: 1 }],
        ownerIds: [],
        results: session.results,
        bonusAwarded: true,
      },
    ]);
    for (const id of ['bob', 'cas']) {
      session = act(session, null, { type: 'next' }, HOST);
      session = act(session, id, { type: 'place', slot: 0 });
      if (see(session, null).phase === 'challenging') {
        session = act(session, null, { type: 'reveal' }, HOST);
      }
    }
    expect(session.history.map(({ turn }) => turn)).toEqual([1, 2, 3]);
    expect(see(session, null)).toMatchObject({ endReason: null, awards: [] });

    session = act(session, null, { type: 'next' }, HOST);
    session = act(session, null, { type: 'skipSong' }, HOST);
    expect(see(session, null)).toMatchObject({
      endReason: 'songsOut',
      awards: [{ id: 'pickpocket', playerId: 'bob', value: 1 }],
    });
  });

  test('someone who left gets nothing', () => {
    let session = start(
      { mode: 'year', rounds: 5 },
      seats('ann', 'bob', 'cas'),
      Array.from({ length: 5 }, (_, i) => song(1980 + i)),
    );
    for (let round = 0; round < 5; round++) {
      if (round > 0) session = act(session, null, { type: 'next' }, HOST);
      session = act(session, 'cas', { type: 'guessYear', year: 1980 + round });
      session = act(session, 'bob', { type: 'guessYear', year: 1950 });
      if (round === 4) session = removePlayer(session, 'cas', NOW);
      session = act(session, 'ann', { type: 'guessYear', year: 1981 + round });
    }
    expect(see(session, null)).toMatchObject({
      winnerIds: ['ann'],
      awards: [{ id: 'timeTraveller', playerId: 'bob', value: 34 }],
    });
  });
});
