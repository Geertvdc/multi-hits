import type { Song } from '@multi-hits/catalog';
import { expect, test } from 'vitest';

import {
  currentSong,
  isTeamMode,
  isTimelineMode,
  removePlayer,
  setOnline,
  startTimer,
  tick,
  type Mode,
  type Session,
} from './index';
import { act, NOW, seats, see, song, start } from './testing';

const SENTINEL: Song = {
  id: 'SENTINEL_ID',
  uri: 'SENTINEL_URI',
  title: 'SENTINEL_TITLE',
  artist: 'SENTINEL_ARTIST',
  year: 1234,
  genres: ['dance'],
};
const SECRETS = ['SENTINEL', '1234', 'dance', 'favourites'];

/** Four players; the sentinel comes first after the starter songs, ordinary songs follow. */
function begin(mode: Mode): Session {
  const starterYears = isTeamMode(mode) ? [1980, 1981] : [1980, 1981, 1982, 1983];
  const starters = isTimelineMode(mode) ? starterYears.map((year) => song(year)) : [];
  const rest = [1990, 1991, 1992].map((year) => song(year));
  const players = seats('ann', 'bob', 'cas', 'dee').map((seat, i) => ({
    ...seat,
    team: i % 2 ? ('B' as const) : ('A' as const),
    favourites: [i === 0 ? SENTINEL.id : rest[i - 1]!.id],
  }));
  return start({ mode, rounds: 5, answerSeconds: 30 }, players, [...starters, SENTINEL, ...rest]);
}

function statesBeforeReveal(mode: Mode): Session[] {
  const fresh = begin(mode);
  const timed = startTimer(fresh, NOW);
  const states = [
    fresh,
    timed,
    setOnline(timed, 'bob', false, NOW),
    removePlayer(timed, 'dee', NOW),
  ];
  if (isTimelineMode(mode)) {
    const placed = act(timed, 'ann', { type: 'place', slot: 0 });
    states.push(placed, removePlayer(placed, 'dee', NOW));
    states.push(
      isTeamMode(mode)
        ? act(timed, 'cas', { type: 'suggest', answer: 1 })
        : act(placed, 'bob', { type: 'pass' }),
    );
  } else if (mode === 'proveIt') {
    const bid = act(timed, 'ann', { type: 'bid', years: 5 });
    const doubted = act(bid, 'bob', { type: 'doubt' });
    states.push(bid, doubted, act(doubted, 'cas', { type: 'suggest', answer: 1950 }));
  } else {
    const guess = { ann: 1950, bob: 1951, cas: 1952 };
    let session = timed;
    for (const [id, year] of Object.entries(guess)) {
      session = act(
        session,
        id,
        mode === 'whose' ? { type: 'guessOwner', playerId: 'bob' } : { type: 'guessYear', year },
      );
      states.push(session);
    }
  }
  // The game can end before the reveal.
  states.push(['dee', 'cas', 'bob'].reduce((s, id) => removePlayer(s, id, NOW), timed));
  return states;
}

test.each(['timeline', 'year', 'whose', 'teamTimeline', 'tugOfWar', 'proveIt'] as const)(
  '%s: no view gives the song away',
  (mode) => {
    const states = statesBeforeReveal(mode);
    for (const session of states) {
      expect(currentSong(session)).toEqual(SENTINEL);
      for (const viewer of ['ann', 'bob', 'cas', 'dee', 'stranger', null]) {
        for (const isHost of [true, false]) {
          for (const sharedDevice of [true, false]) {
            const json = JSON.stringify(see(session, viewer, { isHost, sharedDevice }));
            for (const secret of SECRETS) expect(json).not.toContain(secret);
          }
        }
      }
    }

    // A replaced song stays secret as well.
    const skipped = act(states[0]!, null, { type: 'skipSong' }, { isHost: true });
    expect(JSON.stringify(see(skipped, 'ann'))).not.toContain('SENTINEL');

    // And the test would notice: after the reveal everything is there.
    const revealed = tick(states[1]!, NOW + 30_000);
    expect(JSON.stringify(see(revealed, null))).toContain('SENTINEL_TITLE');
  },
);

test.each(['timeline', 'year', 'whose', 'teamTimeline', 'tugOfWar', 'proveIt'] as const)(
  '%s: what is kept for the awards stays inside until the game is over',
  (mode) => {
    for (const session of statesBeforeReveal(mode)) {
      expect(session.history).toEqual([]);
      expect(see(session, 'ann').awards).toEqual([]);
    }

    let session = tick(startTimer(begin(mode), NOW), NOW + 30_000);
    expect(session.history).toMatchObject([{ turn: 1, year: SENTINEL.year }]);
    expect(see(session, 'ann').awards).toEqual([]);
    session = act(session, null, { type: 'next' }, { isHost: true });
    for (const viewer of ['ann', null]) {
      const view = see(session, viewer);
      expect(view).not.toHaveProperty('history');
      expect(view.awards).toEqual([]);
      // The previous song, which is only in the history now.
      expect(JSON.stringify(view)).not.toContain(String(SENTINEL.year));
    }
  },
);

test('errors do not give the song away', () => {
  const session = begin('year');
  expect(() => act(session, 'ann', { type: 'guessYear', year: -1 })).toThrow(
    /^This answer is not possible\.$/,
  );
});
