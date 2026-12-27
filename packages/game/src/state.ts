import type { Song } from '@multi-hits/catalog';

import type { RevealedSong } from './awards';
import { everyoneAnswers, isTimelineMode, membersToAnswer, takesTurns } from './teams';
import type { EndReason, RoundResult, SessionView, Settings, TeamId } from './types';

/** After this long, an offline player counts as having passed. */
export const OFFLINE_GRACE_MS = 30_000;

/** Someone in a team. */
export interface SessionMember {
  readonly id: string;
  readonly name: string;
  /** Null while online. */
  readonly offlineSince: number | null;
}

export interface SessionTeam {
  /** Also the ID of the player that stands for this team. */
  readonly id: TeamId;
  /** In the order in which they decide. */
  readonly members: readonly SessionMember[];
}

/** Someone who plays for themselves, or a whole team. */
export interface SessionPlayer {
  readonly id: string;
  readonly name: string;
  readonly favourites: readonly string[];
  readonly tokens: number;
  /** Oldest first. Timeline only. */
  readonly timeline: readonly Song[];
  /** Closest year and Whose song only. */
  readonly points: number;
  /** Null while online. */
  readonly offlineSince: number | null;
}

/**
 * The whole game, including its secrets: only `viewFor` may reach a screen. Plain JSON, so it can be
 * stored and restored. Treat the fields as private to this package.
 */
export interface Session {
  readonly settings: Settings;
  readonly players: readonly SessionPlayer[];
  /** Empty when everyone plays for themselves. */
  readonly teams: readonly SessionTeam[];
  readonly round: number;
  readonly turn: number;
  readonly phase: SessionView['phase'];
  readonly song: Song;
  /** Still to come, in play order. */
  readonly deck: readonly Song[];
  /** Out of the game: not won, replaced, or left with a player. */
  readonly discarded: readonly Song[];
  /** Null outside Timeline, and when the active player left after the reveal. */
  readonly activePlayerId: string | null;
  /** Who is up next when the active player left after the reveal. */
  readonly nextPlayerId: string | null;
  readonly placement: number | null;
  readonly challenges: readonly { readonly playerId: string; readonly slot: number }[];
  readonly passed: readonly string[];
  /** Every mode without a timeline. In Tug of war these are from members, not teams. */
  readonly answers: readonly { readonly playerId: string; readonly answer: number | string }[];
  /** Prove it only, as in `SessionView`. */
  readonly bid: { readonly playerId: string; readonly years: number } | null;
  readonly proving: boolean;
  /** Teams only: what members would answer, for their own team. */
  readonly suggestions: readonly { readonly playerId: string; readonly answer: number | null }[];
  readonly results: readonly RoundResult[];
  readonly songWinnerId: string | null;
  readonly ownerIds: readonly string[];
  readonly bonusAwarded: boolean;
  readonly deadlineAt: number | null;
  readonly winnerIds: readonly string[];
  readonly endReason: EndReason | null;
  /** Every revealed song so far, for the awards. */
  readonly history: readonly RevealedSong[];
}

/** The part of a session that starts afresh with every song. */
export const EMPTY_ROUND = {
  phase: 'answering',
  nextPlayerId: null,
  placement: null,
  challenges: [],
  passed: [],
  answers: [],
  bid: null,
  proving: false,
  suggestions: [],
  results: [],
  songWinnerId: null,
  ownerIds: [],
  bonusAwarded: false,
  deadlineAt: null,
} as const satisfies Partial<Session>;

export interface ViewContext {
  readonly now: number;
  readonly isHost: boolean;
  /** One phone is passed around: whoever holds it has the rights of the host. */
  readonly sharedDevice: boolean;
  /** Without a host, any player may continue in Closest year and Whose song. Default true. */
  readonly hostOnline?: boolean;
}

export const isOver = (session: Session): boolean => session.endReason !== null;

export const findPlayer = (session: Session, id: string | null): SessionPlayer | undefined =>
  session.players.find((player) => player.id === id);

/** Offline for so long that the game no longer waits. */
export const isAbsent = (
  { offlineSince }: Pick<SessionPlayer, 'offlineSince'>,
  now: number,
): boolean => offlineSince !== null && now - offlineSince >= OFFLINE_GRACE_MS;

export const scoreOf = (session: Session, player: SessionPlayer): number =>
  isTimelineMode(session.settings.mode) ? player.timeline.length : player.points;

export const ownersOf = (players: readonly SessionPlayer[], song: Song): string[] =>
  players.filter(({ favourites }) => favourites.includes(song.id)).map(({ id }) => id);

/** Places in the active player's timeline that nobody has chosen yet. */
export function freeSlots(session: Session): number[] {
  const active = findPlayer(session, session.activePlayerId);
  if (!active) return [];
  const taken = new Set([session.placement, ...session.challenges.map(({ slot }) => slot)]);
  return Array.from({ length: active.timeline.length + 1 }, (_, slot) => slot).filter(
    (slot) => !taken.has(slot),
  );
}

export const canChallenge = (session: Session, player: SessionPlayer): boolean =>
  session.phase === 'challenging' &&
  player.id !== session.activePlayerId &&
  player.tokens > 0 &&
  !session.passed.includes(player.id) &&
  !session.challenges.some(({ playerId }) => playerId === player.id) &&
  freeSlots(session).length > 0;

/** Whether the player can still answer, bet or pass in the current phase. */
export function canAnswer(session: Session, player: SessionPlayer): boolean {
  if (isOver(session)) return false;
  if (session.phase === 'challenging') return canChallenge(session, player);
  if (session.phase === 'revealed') return false;
  if (everyoneAnswers(session.settings.mode)) return membersToAnswer(session, player.id).length > 0;
  if (takesTurns(session.settings.mode) && player.id !== session.activePlayerId) return false;
  return !session.answers.some(({ playerId }) => playerId === player.id);
}
