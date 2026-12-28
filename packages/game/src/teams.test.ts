import { describe, expect, test } from 'vitest';

import {
  type PlayerSeat,
  removePlayer,
  type Session,
  setOnline,
  type TeamId,
  winningPeople,
} from './index';
import { act, codeOf, NOW, see, song, start } from './testing';

const seat = (id: string, team?: TeamId): PlayerSeat => ({ id, name: id, team });
const SEATS = [seat('ann', 'A'), seat('bob', 'B'), seat('cas', 'A'), seat('dee', 'B')];
const SHARED = { sharedDevice: true };
const HOST = { isHost: true };

/** A-side holds 1980 and B-side 1990. The first song is from 1985. */
const begin = (seats: readonly PlayerSeat[] = SEATS) =>
  start(
    { mode: 'teamTimeline', songsToWin: 3 },
    seats,
    [1980, 1990, 1985, 1986, 1987, 1988, 1989, 1984].map((year) => song(year)),
  );
const captain = (session: Session, team: TeamId) =>
  see(session, null).teams.find(({ id }) => id === team)!.captainId;
const side = (session: Session, team: TeamId) =>
  see(session, null).players.find(({ id }) => id === team)!;
const place = (session: Session, by: string, slot: number) =>
  act(session, by, { type: 'place', slot });
const next = (session: Session) => act(session, null, { type: 'next' }, HOST);

describe('starting', () => {
  test('each team has one timeline, and the team of the first seat starts', () => {
    const view = see(begin(), 'cas');
    expect(view.players.map(({ id, name, score }) => [id, name, score])).toEqual([
      ['A', 'A-side', 1],
      ['B', 'B-side', 1],
    ]);
    expect(view).toMatchObject({ you: 'A', me: 'cas', activePlayerId: 'A' });

    const swapped = begin([seat('bob', 'B'), seat('ann', 'A'), seat('cas', 'A')]);
    expect(see(swapped, 'ann').activePlayerId).toBe('B');
  });

  test('teams may differ in size, but need somebody each', () => {
    expect(codeOf(() => begin([seat('a', 'A'), seat('b', 'A'), seat('c', 'B')]))).toBeNull();
    expect(codeOf(() => begin([seat('a', 'A'), seat('b', 'A'), seat('c', 'A')]))).toBe(
      'invalidPlayers',
    );
    expect(codeOf(() => begin([seat('a', 'A'), seat('b', 'B'), seat('c')]))).toBe('invalidPlayers');
  });
});

describe('who decides', () => {
  test('the captain places, a teammate only suggests, and the other team waits', () => {
    const session = begin();
    expect(see(session, 'ann').can).toEqual(['place']);
    expect(see(session, 'cas').can).toEqual(['suggest']);
    expect(see(session, 'bob').can).toEqual([]);
    expect(codeOf(() => place(session, 'cas', 1))).toBe('notAllowed');
  });

  test('the role goes round in each team', () => {
    let session = begin();
    const captains: string[] = [];
    for (let turn = 1; turn <= 5; turn += 1) {
      const team = see(session, null).activePlayerId as TeamId;
      captains.push(captain(session, team));
      // Always wrong, because the songs come from the years in between.
      session = place(session, captain(session, team), team === 'A' ? 0 : 1);
      session = next(act(session, null, { type: 'reveal' }, HOST));
    }
    expect(captains).toEqual(['ann', 'bob', 'cas', 'dee', 'ann']);
  });

  test('a teammate takes over while the captain is offline', () => {
    const session = setOnline(begin(), 'ann', false, NOW);
    expect(captain(session, 'A')).toBe('cas');
    expect(see(session, 'cas').can).toEqual(['place']);
    expect(side(session, 'A').online).toBe(true);
    expect(side(setOnline(session, 'cas', false, NOW), 'A').online).toBe(false);
    expect(captain(setOnline(session, 'ann', true, NOW), 'A')).toBe('ann');
  });

  test('on a shared phone the team acts as a whole', () => {
    let session = begin();
    expect(see(session, 'A', SHARED).can).toEqual(['place', 'skipSong']);
    // Elsewhere nobody can pretend to be a team.
    expect(see(session, 'A')).toMatchObject({ you: null, can: [] });
    session = act(session, 'A', { type: 'place', slot: 0 }, SHARED);
    session = act(session, 'B', { type: 'challenge', slot: 1 }, SHARED);
    expect(see(session, null)).toMatchObject({ phase: 'revealed', songWinnerId: 'B' });
  });
});

describe('suggestions', () => {
  test('only the own team sees them, and the next moment starts without', () => {
    let session = act(begin(), 'cas', { type: 'suggest', answer: 0 });
    session = act(session, 'cas', { type: 'suggest', answer: 1 });
    const seenBy = (id: string | null) =>
      see(session, id).teams.flatMap(({ members }) =>
        members.flatMap(({ id: member, suggestion }) =>
          suggestion === undefined ? [] : [[member, suggestion]],
        ),
      );
    expect(seenBy('ann')).toEqual([['cas', 1]]);
    expect(seenBy('cas')).toEqual([['cas', 1]]);
    expect(seenBy('bob')).toEqual([]);
    expect(seenBy(null)).toEqual([]);

    session = place(session, 'ann', 1);
    expect(seenBy('ann')).toEqual([]);
    session = act(session, 'dee', { type: 'suggest', answer: null });
    expect(seenBy('bob')).toEqual([['dee', null]]);
    expect(seenBy('ann')).toEqual([]);
  });

  test('must be possible, and never decide anything', () => {
    const session = begin();
    expect(codeOf(() => act(session, 'cas', { type: 'suggest', answer: 2 }))).toBe('invalidAnswer');
    expect(codeOf(() => act(session, 'cas', { type: 'suggest', answer: null }))).toBe(
      'invalidAnswer',
    );
    expect(codeOf(() => act(session, 'ann', { type: 'suggest', answer: 1 }))).toBe('notAllowed');
    expect(see(act(session, 'cas', { type: 'suggest', answer: 1 }), null).placement).toBeNull();
  });
});

describe('playing', () => {
  test('the other team steals with a bet, for a token of the team', () => {
    let session = place(begin(), 'ann', 0);
    expect(see(session, 'bob').can).toEqual(['challenge', 'pass']);
    session = act(session, 'bob', { type: 'challenge', slot: 1 });
    expect(see(session, null)).toMatchObject({ phase: 'revealed', songWinnerId: 'B' });
    expect(side(session, 'B')).toMatchObject({ score: 2, tokens: 1 });
    // Everybody in the other team may give the bonus, nobody in this one.
    expect(see(session, 'dee').can).toContain('awardBonus');
    expect(see(session, 'cas').can).toEqual(['next']);
  });

  test('a team plays on without someone who left, and stops when it is empty', () => {
    let session = removePlayer(begin(), 'ann', NOW);
    expect(see(session, 'cas').can).toEqual(['place']);
    expect(see(session, null).endReason).toBeNull();
    session = removePlayer(session, 'cas', NOW);
    expect(see(session, null).endReason).toBe('tooFewPlayers');
  });

  test('the whole team wins, and awards go to people', () => {
    // B-side steals two songs, each time with another captain, and gets a third.
    let session = place(begin(), 'ann', 0);
    session = next(act(session, 'bob', { type: 'challenge', slot: 1 }));
    // 1986, between 1985 and 1990.
    session = place(session, 'bob', 1);
    session = act(session, 'ann', { type: 'pass' });
    const view = see(session, null);
    expect(view).toMatchObject({ endReason: 'target', winnerIds: ['B'] });
    expect(winningPeople(view)).toEqual(['bob', 'dee']);
    expect(session.history[0]).toMatchObject({ activePlayerId: 'ann', songWinnerId: 'bob' });
  });
});
