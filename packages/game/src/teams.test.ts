import { describe, expect, test } from 'vitest';

import {
  type PlayerSeat,
  removePlayer,
  ROPE_STEPS,
  type Session,
  setOnline,
  startTimer,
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

describe('Tug of war', () => {
  const years = [1985, 1986, 1987, 1988, 1989, 1984, 1983, 1982];
  const pull = () =>
    start(
      { mode: 'tugOfWar', rounds: 5 },
      SEATS,
      years.map((year) => song(year)),
    );
  const guess = (session: Session, by: string, year: number, context = {}) =>
    act(session, by, { type: 'guessYear', year }, context);
  const all = (session: Session, a: number, b: number) =>
    guess(guess(session, 'A', a, SHARED), 'B', b, SHARED);
  const steps = (session: Session) => see(session, null).players.map(({ score }) => score);

  test('everyone guesses and the average of the team counts', () => {
    let session = guess(pull(), 'ann', 1980);
    expect(codeOf(() => guess(session, 'ann', 1985))).toBe('alreadyAnswered');
    expect(see(session, 'ann')).toMatchObject({ yourAnswer: 1980, can: [] });
    // A teammate only sees that Ann is ready.
    expect(see(session, 'cas')).toMatchObject({ yourAnswer: null, can: ['guessYear'] });
    expect(see(session, 'cas').teams[0]!.members).toEqual([
      { id: 'ann', name: 'ann', online: true, answered: true },
      { id: 'cas', name: 'cas', online: true, answered: false },
    ]);

    session = guess(guess(session, 'cas', 1986), 'bob', 1984);
    expect(see(session, null).players.map(({ answered }) => answered)).toEqual([true, false]);
    // One wild guess hurts everybody.
    session = guess(session, 'dee', 1950);
    const view = see(session, null);
    expect(view.phase).toBe('revealed');
    expect(view.results).toEqual([
      { playerId: 'A', answer: 1983, correct: false, points: 1 },
      { playerId: 'B', answer: 1967, correct: false, points: 0 },
    ]);
    expect(view.teams[1]!.members.map((member) => member.guess)).toEqual([1984, 1950]);
  });

  test('spot on pulls two steps, equally close pulls none', () => {
    const exact = all(pull(), 1985, 1986);
    expect(steps(exact)).toEqual([2, 0]);
    expect(steps(all(next(exact), 1985, 1987))).toEqual([2, 0]);
  });

  test('ends when the rope is over the line', () => {
    let session = all(pull(), 1985, 1980);
    expect(see(session, null).endReason).toBeNull();
    session = all(next(session), 1986, 1980);
    expect(steps(session)).toEqual([ROPE_STEPS, 0]);
    expect(see(session, null)).toMatchObject({ endReason: 'target', winnerIds: ['A'] });
  });

  test('without that, the team that is ahead after the last round wins', () => {
    let session = pull();
    for (const [index, year] of years.slice(0, 5).entries()) {
      session = index % 2 ? all(session, year + 9, year + 1) : all(session, year + 1, year + 9);
      if (index < 4) session = next(session);
    }
    expect(steps(session)).toEqual([3, 2]);
    expect(see(session, null)).toMatchObject({ endReason: 'rounds', winnerIds: ['A'] });
  });

  test('does not wait long for a member who is gone, and not at all for one who left', () => {
    let session = pull();
    for (const id of ['ann', 'bob']) session = guess(session, id, 1985);
    session = setOnline(session, 'cas', false, NOW);
    session = removePlayer(session, 'dee', NOW);
    expect(see(session, null).phase).toBe('answering');
    expect(see(session, null, { now: NOW + 31_000 }).phase).toBe('revealed');
  });
});

describe('Prove it', () => {
  // The first song is from 1985.
  const table = (settings = {}) =>
    start(
      { mode: 'proveIt', rounds: 5, ...settings },
      SEATS,
      [1985, 1986, 1987, 1988, 1989, 1990].map((year) => song(year)),
    );
  const bid = (session: Session, by: string, years: number) =>
    act(session, by, { type: 'bid', years });
  const doubt = (session: Session, by: string) => act(session, by, { type: 'doubt' });
  const guess = (session: Session, by: string, year: number) =>
    act(session, by, { type: 'guessYear', year });
  const points = (session: Session) => see(session, null).players.map(({ score }) => score);

  test('teams outbid each other until one has to prove it', () => {
    let session = table();
    expect(see(session, 'ann').can).toEqual(['bid']);
    expect(see(session, 'cas').can).toEqual(['suggest']);
    expect(see(session, 'bob').can).toEqual([]);
    session = bid(session, 'ann', 5);
    expect(see(session, 'bob').can).toEqual(['bid', 'doubt']);
    expect(codeOf(() => bid(session, 'bob', 5))).toBe('invalidAnswer');
    session = bid(session, 'bob', 3);
    expect(see(session, null)).toMatchObject({
      activePlayerId: 'A',
      bid: { playerId: 'B', years: 3 },
      proving: false,
    });
    session = doubt(session, 'ann');
    expect(see(session, null)).toMatchObject({ activePlayerId: 'B', proving: true });
    expect(see(session, 'bob').can).toEqual(['guessYear']);
    expect(see(session, 'ann').can).toEqual([]);

    // Just within three years: the point is theirs.
    expect(points(guess(session, 'bob', 1982))).toEqual([0, 1]);
    // Just outside: it goes to the team that doubted.
    const missed = guess(session, 'bob', 1981);
    expect(points(missed)).toEqual([1, 0]);
    expect(see(missed, null)).toMatchObject({ phase: 'revealed', songWinnerId: 'A' });
    // The other team opens the next song.
    expect(see(next(missed), null)).toMatchObject({ activePlayerId: 'B', bid: null });
  });

  test('exactly right cannot be outbid, so it must be proven at once', () => {
    const session = bid(table(), 'ann', 0);
    expect(see(session, null)).toMatchObject({ activePlayerId: 'A', proving: true });
    expect(points(guess(session, 'ann', 1986))).toEqual([0, 1]);
  });

  test('teammates advise on bids, doubts and the year', () => {
    const advise = (session: Session, by: string, answer: number | null) =>
      act(session, by, { type: 'suggest', answer });
    const heard = (session: Session, by: string) =>
      see(session, by).teams.flatMap(({ members }) =>
        members.flatMap(({ suggestion }) => (suggestion === undefined ? [] : [suggestion])),
      );
    let session = table();
    expect(codeOf(() => advise(session, 'cas', null))).toBe('invalidAnswer');
    session = advise(session, 'cas', 4);
    expect(heard(session, 'ann')).toEqual([4]);
    expect(heard(session, 'bob')).toEqual([]);
    session = advise(bid(session, 'ann', 4), 'dee', null);
    expect(heard(session, 'bob')).toEqual([null]);
    session = doubt(session, 'bob');
    expect(codeOf(() => advise(session, 'cas', 4))).toBe('invalidAnswer');
    expect(heard(advise(session, 'cas', 1984), 'ann')).toEqual([1984]);
  });

  test('when the time is up a bid is doubted, a proof fails, and no bid is worth nothing', () => {
    const timed = startTimer(table({ answerSeconds: 30 }), NOW);
    const at = (session: Session, seconds: number) =>
      see(session, null, { now: NOW + seconds * 1000 });
    expect(at(timed, 30)).toMatchObject({ phase: 'revealed', results: [], songWinnerId: null });

    // Fifteen seconds to answer a bid, then thirty to prove it.
    const session = bid(timed, 'ann', 5);
    expect(at(session, 14)).toMatchObject({ proving: false });
    expect(at(session, 20)).toMatchObject({ proving: true, activePlayerId: 'A' });
    expect(at(session, 20).deadlineAt).toBe(NOW + 45_000);
    expect(at(session, 45)).toMatchObject({ phase: 'revealed', songWinnerId: 'B' });
  });

  test('a replaced song starts the bidding again with the same team', () => {
    const session = doubt(bid(table(), 'ann', 5), 'bob');
    const skipped = act(session, null, { type: 'skipSong' }, HOST);
    expect(see(skipped, null)).toMatchObject({ activePlayerId: 'A', bid: null, proving: false });
    const again = act(bid(table(), 'ann', 5), null, { type: 'skipSong' }, HOST);
    expect(see(again, null)).toMatchObject({ activePlayerId: 'A', bid: null });
  });

  test('the host cannot reveal while teams are still bidding', () => {
    const session = bid(table(), 'ann', 5);
    expect(see(session, null, HOST).can).toEqual(['skipSong']);
    expect(see(doubt(session, 'bob'), null, HOST).can).toEqual(['reveal', 'skipSong']);
  });
});
