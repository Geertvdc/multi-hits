import type { Song } from '@multi-hits/catalog';

import { GameError } from './errors';
import { allowedActions, refusal } from './permissions';
import { endReason, finish, reveal } from './reveal';
import { MAX_BID, MAX_TOKENS, STARTING_TOKENS } from './rules';
import {
  canAnswer,
  EMPTY_ROUND,
  findPlayer,
  freeSlots,
  isAbsent,
  isOver,
  ownersOf,
  type Session,
  type SessionPlayer,
  type SessionTeam,
  type ViewContext,
} from './state';
import {
  everyoneAnswers,
  isTeamMode,
  isTimelineMode,
  membersToAnswer,
  sideOf,
  takesTurns,
  TEAM_NAMES,
  withMembers,
} from './teams';
import { LIMITS, type Action, type PlayerSeat, type Settings } from './types';

/** Years that can be guessed in Closest year. */
export const GUESS_YEARS = { min: 1900, max: 2100 } as const;
const MIN_CHALLENGE_SECONDS = 15;

export interface NewSessionOptions {
  readonly settings: Settings;
  /** In playing order. The first one starts. */
  readonly seats: readonly PlayerSeat[];
  /** Already filtered, and in the order in which they will be played. */
  readonly songs: readonly Song[];
  readonly now: number;
  /** Not used yet: all chance is in the order of `songs`. */
  readonly random?: () => number;
}

export function createSession({ settings, seats, songs, now }: NewSessionOptions): Session {
  requireSettings(settings);
  const { min, max } = LIMITS.players[settings.mode];
  const ids = new Set(seats.map(({ id }) => id));
  if (seats.length < min || seats.length > max || ids.size !== seats.length) {
    throw new GameError('invalidPlayers');
  }

  const isTimeline = isTimelineMode(settings.mode);
  const teams = isTeamMode(settings.mode) ? teamsFrom(seats) : [];
  const sides: readonly PlayerSeat[] =
    teams.length > 0 ? teams.map(({ id }) => ({ id, name: TEAM_NAMES[id] })) : seats;
  const players = sides.map(({ id, name, favourites = [] }, index): SessionPlayer => {
    const starter = isTimeline ? songs[index] : undefined;
    return {
      id,
      name,
      favourites,
      tokens: isTimeline ? STARTING_TOKENS : 0,
      timeline: starter ? [starter] : [],
      points: 0,
      offlineSince: null,
    };
  });
  const undealt = isTimeline ? songs.slice(players.length) : songs;
  const playable =
    settings.mode === 'whose'
      ? undealt.filter((song) => ownersOf(players, song).length > 0)
      : undealt;
  const [song, ...deck] = playable;
  if (!song) throw new GameError('notEnoughSongs');

  return settle(
    {
      ...EMPTY_ROUND,
      settings,
      players,
      teams,
      round: 1,
      turn: 1,
      song,
      deck,
      discarded: [],
      activePlayerId: takesTurns(settings.mode) ? players[0]!.id : null,
      winnerIds: [],
      endReason: null,
      history: [],
    },
    now,
  );
}

/** The team of the first seat comes first, so it starts. */
function teamsFrom(seats: readonly PlayerSeat[]): SessionTeam[] {
  const first = seats[0]!.team;
  const order = first === 'B' ? (['B', 'A'] as const) : (['A', 'B'] as const);
  const teams = order.map((id) => ({
    id,
    members: seats
      .filter(({ team }) => team === id)
      .map((seat) => ({ id: seat.id, name: seat.name, offlineSince: null })),
  }));
  const isComplete = seats.every(({ team }) => team !== undefined);
  if (!isComplete || teams.some(({ members }) => members.length === 0)) {
    throw new GameError('invalidPlayers');
  }
  return teams;
}

/** `actorId` is null when someone who does not play acts, such as a host who joined too late. */
export function applyAction(
  before: Session,
  actorId: string | null,
  action: Action,
  context: ViewContext,
): Session {
  const { now } = context;
  const session = settle(before, now);
  const sideId = sideOf(session, actorId, context.sharedDevice);
  const answererId = sideId !== null && everyoneAnswers(session.settings.mode) ? actorId : sideId;
  if (!allowedActions(session, actorId, context).includes(action.type)) {
    throw refusal(session, answererId, action.type);
  }
  if (action.type === 'suggest') return suggest(session, actorId!, action.answer);
  return settle(perform(session, answererId, action, now), now);
}

/** Replaces what this member said before. */
function suggest(session: Session, memberId: string, answer: number | null): Session {
  if (session.settings.mode !== 'proveIt') {
    requireAnswer(
      answer === null ? session.phase === 'challenging' : freeSlots(session).includes(answer),
    );
  } else if (session.proving) requireYear(answer);
  else if (answer === null) requireAnswer(session.bid !== null);
  else requireBid(session, answer);
  const others = session.suggestions.filter(({ playerId }) => playerId !== memberId);
  return { ...session, suggestions: [...others, { playerId: memberId, answer }] };
}

function perform(
  session: Session,
  sideId: string | null,
  action: Exclude<Action, { type: 'suggest' }>,
  now: number,
): Session {
  // Actions that need a player are only allowed when `sideId` is one.
  const playerId = sideId ?? '';
  switch (action.type) {
    case 'place':
      requireAnswer(freeSlots(session).includes(action.slot));
      return {
        ...session,
        phase: 'challenging',
        placement: action.slot,
        suggestions: [],
        deadlineAt: challengeDeadline(session.settings, now),
      };
    case 'challenge':
      requireAnswer(freeSlots(session).includes(action.slot));
      return {
        ...session,
        players: changeTokens(session.players, [playerId], -1),
        challenges: [...session.challenges, { playerId, slot: action.slot }],
      };
    case 'pass':
      return { ...session, passed: [...session.passed, playerId] };
    case 'guessYear': {
      const { year } = action;
      requireYear(year);
      return { ...session, answers: [...session.answers, { playerId, answer: year }] };
    }
    case 'guessOwner':
      requireAnswer(findPlayer(session, action.playerId) !== undefined);
      return { ...session, answers: [...session.answers, { playerId, answer: action.playerId }] };
    case 'bid': {
      requireBid(session, action.years);
      const others: Session = {
        ...session,
        bid: { playerId, years: action.years },
        activePlayerId: session.players.find(({ id }) => id !== playerId)!.id,
        suggestions: [],
        deadlineAt: challengeDeadline(session.settings, now),
      };
      // Nobody can go below zero.
      return action.years === 0 ? callForProof(others, now) : others;
    }
    case 'doubt':
      return callForProof(session, now);
    case 'reveal':
      return reveal(session);
    case 'awardBonus':
      return {
        ...session,
        players: changeTokens(session.players, [session.activePlayerId!], 1),
        bonusAwarded: true,
        history: session.history.map((song, index, { length }) =>
          index === length - 1 ? { ...song, bonusAwarded: true } : song,
        ),
      };
    case 'next':
      return drawSong({ ...session, turn: session.turn + 1, activePlayerId: upNext(session, now) });
    case 'skipSong':
      return replaceSong(session);
  }
}

/** Reveals when the time is up or nobody is left to wait for. Call it about every second. */
export function tick(session: Session, now: number): Session {
  return settle(session, now);
}

export function setOnline(
  before: Session,
  playerId: string,
  online: boolean,
  now: number,
): Session {
  const session = settle(before, now);
  const offlineSince = online ? null : now;
  if (session.teams.length > 0) {
    const member = findMember(session, playerId);
    if (!member || (member.offlineSince === null) === online) return session;
    return withMembers(session, (members) =>
      members.map((other) => (other.id === playerId ? { ...other, offlineSince } : other)),
    );
  }
  const player = findPlayer(session, playerId);
  if (!player || (player.offlineSince === null) === online) return session;
  return changePlayer(session, playerId, { offlineSince });
}

const findMember = ({ teams }: Session, id: string) =>
  teams.flatMap(({ members }) => members).find((member) => member.id === id);

/** For a player who leaves for good. Once the game is over, the final standing stays as it is. */
export function removePlayer(before: Session, playerId: string, now: number): Session {
  const session = settle(before, now);
  if (session.teams.length > 0) {
    if (!findMember(session, playerId)) return session;
    if (isOver(session)) return setOnline(session, playerId, false, now);
    return settle(withoutMember(session, playerId), now);
  }
  const index = session.players.findIndex(({ id }) => id === playerId);
  if (index === -1) return session;
  if (isOver(session)) return setOnline(session, playerId, false, now);
  return settle(withoutPlayer(session, index, now), now);
}

/** The team keeps its records and plays on, unless nobody is left in it. */
function withoutMember(before: Session, memberId: string): Session {
  const session = withMembers(
    {
      ...before,
      suggestions: before.suggestions.filter(({ playerId }) => playerId !== memberId),
      answers: before.answers.filter(({ playerId }) => playerId !== memberId),
    },
    (members) => members.filter(({ id }) => id !== memberId),
  );
  const isEmpty = session.teams.some(({ members }) => members.length === 0);
  return isEmpty ? finish(session, 'tooFewPlayers') : session;
}

function withoutPlayer(before: Session, index: number, now: number): Session {
  const leaver = before.players[index]!;
  const isOther = ({ playerId }: { readonly playerId: string }) => playerId !== leaver.id;
  const wasActive = before.activePlayerId === leaver.id;
  const players = before.players.filter(({ id }) => id !== leaver.id);
  const isPlayable = (song: Song) =>
    before.settings.mode !== 'whose' || ownersOf(players, song).length > 0;

  const session: Session = {
    ...before,
    players,
    deck: before.deck.filter(isPlayable),
    discarded: [
      ...before.discarded,
      ...leaver.timeline,
      ...before.deck.filter((song) => !isPlayable(song)),
    ],
    activePlayerId: wasActive ? null : before.activePlayerId,
    nextPlayerId:
      wasActive || before.nextPlayerId === leaver.id
        ? before.players[(index + 1) % before.players.length]!.id
        : before.nextPlayerId,
    challenges: before.challenges.filter(isOther),
    passed: before.passed.filter((id) => id !== leaver.id),
    // Whoever pointed at the leaver may answer again.
    answers:
      before.phase === 'revealed'
        ? before.answers.filter(isOther)
        : before.answers.filter((entry) => isOther(entry) && entry.answer !== leaver.id),
    results: before.results.filter(isOther),
    songWinnerId: before.songWinnerId === leaver.id ? null : before.songWinnerId,
    ownerIds: before.ownerIds.filter((id) => id !== leaver.id),
  };

  if (players.length < LIMITS.players[session.settings.mode].min) {
    return finish(session, 'tooFewPlayers');
  }
  if (session.phase === 'revealed') {
    // Their leaving can break the tie that asked for an encore, or take the last songs along.
    const reason = endReason(session);
    return reason ? finish(session, reason) : session;
  }
  if (wasActive) return replaceSong({ ...session, activePlayerId: upNext(session, now) });
  return isPlayable(session.song) ? session : replaceSong(session);
}

/** Starts the time to answer. Call it when the music really plays; repeating it does no harm. */
export function startTimer(session: Session, now: number): Session {
  const { answerSeconds } = session.settings;
  if (
    isOver(session) ||
    session.phase !== 'answering' ||
    session.deadlineAt !== null ||
    answerSeconds === null
  ) {
    return session;
  }
  return { ...session, deadlineAt: now + answerSeconds * 1000 };
}

/** The secret song. Only for the phone that plays the music. */
export const currentSong = (session: Session): Song => session.song;

/**
 * Everything that happens by itself. It runs before each action too, so an answer that arrives after
 * the deadline is late even when the clock has not ticked yet.
 */
export function settle(session: Session, now: number): Session {
  if (isOver(session) || session.phase === 'revealed') return session;
  const isLate = session.deadlineAt !== null && now >= session.deadlineAt;
  const isWaiting = session.players.some((player) =>
    everyoneAnswers(session.settings.mode)
      ? membersToAnswer(session, player.id).some((member) => !isAbsent(member, now))
      : canAnswer(session, player) && !isAbsent(player, now),
  );
  if (!isLate && isWaiting) return session;
  // Who does not answer a bid in time doubts it.
  if (session.bid && !session.proving) {
    return settle(callForProof(session, isLate ? session.deadlineAt! : now), now);
  }
  return reveal(session);
}

/** The team with the last bid has to name the year. */
function callForProof(session: Session, now: number): Session {
  const { answerSeconds } = session.settings;
  return {
    ...session,
    proving: true,
    activePlayerId: session.bid!.playerId,
    suggestions: [],
    deadlineAt: answerSeconds === null ? null : now + answerSeconds * 1000,
  };
}

/** Prove it: the teams take turns to open the bidding. */
const openerOf = ({ players }: Session, turn: number): string =>
  players[(turn - 1) % players.length]!.id;

/** The next player in turn. Players who have been away for a while are passed over. */
function upNext(session: Session, now: number): string | null {
  if (session.settings.mode === 'proveIt') return openerOf(session, session.turn + 1);
  if (!isTimelineMode(session.settings.mode)) return null;
  const { players, activePlayerId, nextPlayerId } = session;
  const start =
    nextPlayerId === null
      ? players.findIndex(({ id }) => id === activePlayerId) + 1
      : players.findIndex(({ id }) => id === nextPlayerId);
  const order = [...players.slice(start), ...players.slice(0, start)];
  return (order.find((player) => !isAbsent(player, now)) ?? order[0]!).id;
}

function drawSong(session: Session): Session {
  const [song, ...deck] = session.deck;
  return { ...session, ...EMPTY_ROUND, round: session.round + 1, song: song!, deck };
}

/** Swaps an unrevealed song for the next one. Bets are paid back. */
function replaceSong(session: Session): Session {
  const { mode } = session.settings;
  const refunded: Session = {
    ...session,
    ...EMPTY_ROUND,
    activePlayerId: mode === 'proveIt' ? openerOf(session, session.turn) : session.activePlayerId,
    players: changeTokens(
      session.players,
      session.challenges.map(({ playerId }) => playerId),
      1,
    ),
  };
  if (session.deck.length === 0) return finish(refunded, 'songsOut');
  return drawSong({ ...refunded, discarded: [...session.discarded, session.song] });
}

function challengeDeadline({ answerSeconds }: Settings, now: number): number | null {
  if (answerSeconds === null) return null;
  return now + Math.max(MIN_CHALLENGE_SECONDS, answerSeconds / 2) * 1000;
}

function changePlayer(session: Session, id: string, change: Partial<SessionPlayer>): Session {
  return {
    ...session,
    players: session.players.map((player) =>
      player.id === id ? { ...player, ...change } : player,
    ),
  };
}

function changeTokens(
  players: readonly SessionPlayer[],
  ids: readonly string[],
  change: number,
): SessionPlayer[] {
  return players.map((player) =>
    ids.includes(player.id)
      ? { ...player, tokens: Math.min(MAX_TOKENS, player.tokens + change) }
      : player,
  );
}

function requireAnswer(isPossible: boolean): void {
  if (!isPossible) throw new GameError('invalidAnswer');
}

const requireYear = (year: number | null): void =>
  requireAnswer(
    year !== null && Number.isInteger(year) && year >= GUESS_YEARS.min && year <= GUESS_YEARS.max,
  );

const requireBid = ({ bid }: Session, years: number): void =>
  requireAnswer(Number.isInteger(years) && years >= 0 && years < (bid?.years ?? MAX_BID + 1));

function requireSettings({ mode, songsToWin, rounds, answerSeconds }: Settings): void {
  const fits = (value: number, { min, max }: { min: number; max: number }) =>
    Number.isInteger(value) && value >= min && value <= max;
  if (
    !Object.hasOwn(LIMITS.players, mode) ||
    !fits(songsToWin, LIMITS.songsToWin) ||
    !fits(rounds, LIMITS.rounds) ||
    ![30, 60, null].includes(answerSeconds)
  ) {
    throw new GameError('invalidSettings');
  }
}
