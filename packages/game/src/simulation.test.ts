import { expect, test } from 'vitest';

import {
  contestantCount,
  ENCORE_ROUNDS,
  isTeamMode,
  isTimelineMode,
  LIMITS,
  MAX_BID,
  MAX_TOKENS,
  peopleIn,
  removePlayer,
  setOnline,
  startTimer,
  tick,
  type Action,
  type ActionType,
  type Mode,
  type Session,
  type SessionView,
} from './index';
import { act, codeOf, NOW, see, song, start } from './testing';

const GAMES = 300;
const ALL_ACTIONS: ActionType[] = [
  'place',
  'challenge',
  'pass',
  'guessYear',
  'guessOwner',
  'suggest',
  'bid',
  'doubt',
  'reveal',
  'awardBonus',
  'next',
  'skipSong',
];

/** Repeatable random numbers (mulberry32). */
function randomFrom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Every song is in exactly one place. A revealed song has already moved to its new place. */
function songIds(session: Session): string[] {
  const places = [
    ...session.players.flatMap(({ timeline }) => timeline),
    ...session.deck,
    ...session.discarded,
    ...(session.phase === 'revealed' ? [] : [session.song]),
  ];
  return places.map(({ id }) => id).sort();
}

function playGame(mode: Mode, seed: number): string {
  // Much faster than `expect`, which would run millions of times here.
  const check = (holds: boolean, problem: string) => {
    if (!holds) throw new Error(`${mode} game ${seed}: ${problem}`);
  };

  const random = randomFrom(seed);
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1));
  const pick = <T>(items: readonly T[]): T => items[int(0, items.length - 1)]!;

  const { min, max } = LIMITS.players[mode];
  const ids = Array.from({ length: int(min, max) }, (_, i) => `p${i}`);
  const songs = Array.from({ length: int(ids.length + 1, 60) }, (_, i) =>
    song(int(1960, 2020), `s${i}`),
  );
  const players = ids.map((id, index) => ({
    id,
    name: id,
    ...(isTeamMode(mode) && { team: index % 2 ? ('B' as const) : ('A' as const) }),
    favourites: songs
      .filter((_, i) => i % ids.length === index || i % 7 === index)
      .map((s) => s.id),
  }));
  let session = start(
    { mode, songsToWin: int(3, 8), rounds: int(5, 20), answerSeconds: pick([30, 60, null]) },
    players,
    songs,
  );
  const expected = songs
    .map(({ id }) => id)
    .sort()
    .join();
  const sharedDevice = mode !== 'whose' && random() < 0.3;
  let now = NOW;

  const actionOf = (type: ActionType, view: SessionView): Action => {
    switch (type) {
      case 'place':
      case 'challenge':
        return { type, slot: view.openSlots.length > 0 ? pick(view.openSlots) : 0 };
      case 'guessYear':
        return { type, year: int(1960, 2020) };
      case 'guessOwner':
        return { type, playerId: pick(view.players).id };
      case 'suggest':
        if (view.proving) return { type, answer: int(1960, 2020) };
        return { type, answer: view.openSlots.length > 0 ? pick(view.openSlots) : 0 };
      case 'bid':
        return { type, years: int(0, (view.bid?.years ?? MAX_BID + 1) - 1) };
      default:
        return { type };
    }
  };

  for (let step = 0; step < 3000; step++) {
    now += int(0, 4000);
    const before = session;
    const chance = random();
    if (chance < 0.05) session = setOnline(session, pick(ids), random() < 0.6, now);
    else if (chance < 0.055) session = removePlayer(session, pick(ids), now);
    else if (chance < 0.15) session = startTimer(session, now);
    else if (chance < 0.25) session = tick(session, now);
    else {
      const people = peopleIn(see(session, null));
      const hostId = people[0]!.id;
      // On a shared phone a team acts as a whole.
      const actors = sharedDevice ? [...people, ...session.players] : people;
      const actor = random() < 0.05 ? null : pick(actors).id;
      const rights = {
        now,
        sharedDevice,
        isHost: actor === hostId || actor === null,
        hostOnline: random() < 0.9,
      };
      const view = see(session, actor, rights);
      for (const type of ALL_ACTIONS) {
        const code = codeOf(() => act(session, actor, actionOf(type, view), rights));
        check((code === null) === view.can.includes(type), `${type} by ${actor}: ${code}`);
      }
      const usesSlots =
        isTimelineMode(mode) &&
        ['place', 'challenge', 'suggest'].some((type) => view.can.includes(type as ActionType));
      check(view.openSlots.length > 0 === usesSlots, 'open slots');
      // Hosts rarely reveal early or skip, otherwise no game would be played.
      const sensible = view.can.filter(
        (type) => (type !== 'reveal' && type !== 'skipSong') || random() < 0.05,
      );
      if (sensible.length > 0) {
        session = act(session, actor, actionOf(pick(sensible), view), rights);
      }
    }

    check(songIds(session).join() === expected, 'a song was lost or duplicated');
    check(session.round >= before.round, 'the round went back');
    for (const { tokens, timeline } of session.players) {
      check(tokens >= 0 && tokens <= MAX_TOKENS, `${tokens} tokens`);
      check(
        timeline.every((s, i) => i === 0 || timeline[i - 1]!.year <= s.year),
        'a timeline is out of order',
      );
    }
    const view = see(session, null, { now });
    const mostRounds = view.settings.rounds + ENCORE_ROUNDS;
    check(isTimelineMode(mode) || view.turn <= mostRounds, 'too many rounds');
    check(session.history.length <= view.turn, 'too much history');
    check(session.players.length <= contestantCount(mode, ids.length), 'too many sides');
    check(
      session.teams.every(({ members }) => members.length > 0) || view.endReason !== null,
      'an empty team plays on',
    );
    const honoured = new Set(view.awards.map(({ playerId }) => playerId));
    check(honoured.size === view.awards.length && honoured.size <= 3, 'awards not shared out');
    check(view.awards.length === 0 || view.endReason !== null, 'awards before the end');
    check((view.song !== null) === (view.phase === 'revealed'), 'song shown at the wrong time');
    check(view.winnerIds.length > 0 === (view.endReason !== null), 'winners without an end');
    if (session.endReason) {
      expect(JSON.parse(JSON.stringify(session))).toEqual(session);
      return session.endReason;
    }
  }
  throw new Error(`${mode} game ${seed} did not end.`);
}

test.each(['timeline', 'year', 'whose', 'teamTimeline', 'tugOfWar', 'proveIt'] as const)(
  `${GAMES} random games of %s keep to the rules and end`,
  (mode) => {
    const reasons = new Set(Array.from({ length: GAMES }, (_, seed) => playGame(mode, seed + 1)));
    const usual =
      mode === 'tugOfWar' ? ['target', 'rounds'] : [isTimelineMode(mode) ? 'target' : 'rounds'];
    expect([...reasons].sort()).toEqual(['songsOut', 'tooFewPlayers', ...usual].sort());
  },
  60_000,
);
