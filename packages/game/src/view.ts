import { awardsFor } from './awards';
import { allowedActions } from './permissions';
import { settle } from './session';
import {
  canAnswer,
  findPlayer,
  freeSlots,
  isOver,
  scoreOf,
  type Session,
  type SessionPlayer,
  type ViewContext,
} from './state';
import { captainOf, everyoneAnswers, isTimelineMode, membersToAnswer, sideOf } from './teams';
import type { SessionView } from './types';

/**
 * What one viewer may know at `context.now`. Every field is copied by name, so a secret that is added
 * to the session later does not slip through.
 */
export function viewFor(
  stored: Session,
  viewerId: string | null,
  context: ViewContext,
): SessionView {
  const session = settle(stored, context.now);
  const viewer = findPlayer(session, sideOf(session, viewerId, context.sharedDevice));
  const isRevealed = session.phase === 'revealed';
  const can = allowedActions(session, viewerId, context);

  const usesSlots =
    isTimelineMode(session.settings.mode) &&
    can.some((type) => ['place', 'challenge', 'suggest'].includes(type));

  return {
    settings: session.settings,
    round: session.round,
    turn: session.turn,
    songsLeft: session.deck.length,
    phase: session.phase,
    you: viewer?.id ?? null,
    me: viewer ? viewerId : null,
    can,
    players: session.players.map((player) => ({
      id: player.id,
      name: player.name,
      score: scoreOf(session, player),
      tokens: player.tokens,
      timeline: player.timeline,
      answered: isDone(session, player),
      online: player.offlineSince === null,
    })),
    teams: session.teams.map(({ id, members }) => {
      const waitsFor =
        session.phase === 'answering' && everyoneAnswers(session.settings.mode)
          ? membersToAnswer(session, id)
          : [];
      return {
        id,
        captainId: captainOf(session, id),
        members: members.map((member) => {
          const said = session.suggestions.find(({ playerId }) => playerId === member.id);
          return {
            id: member.id,
            name: member.name,
            online: member.offlineSince === null,
            answered: !waitsFor.includes(member),
            ...(isRevealed && everyoneAnswers(session.settings.mode)
              ? { guess: yearOf(session, member.id) }
              : {}),
            ...(said && id === viewer?.id ? { suggestion: said.answer } : {}),
          };
        }),
      };
    }),
    activePlayerId: session.activePlayerId,
    openSlots: usesSlots ? freeSlots(session) : [],
    placement: session.placement,
    challenges: session.challenges,
    bid: session.bid,
    proving: session.proving,
    yourAnswer: viewer ? (answerOf(session, viewer.id) ?? answerOf(session, viewerId ?? '')) : null,
    song: isRevealed ? session.song : null,
    results: isRevealed ? session.results : [],
    songWinnerId: isRevealed ? session.songWinnerId : null,
    ownerIds: isRevealed ? session.ownerIds : [],
    bonusAwarded: session.bonusAwarded,
    deadlineAt: session.deadlineAt,
    serverNow: context.now,
    winnerIds: session.winnerIds,
    endReason: session.endReason,
    awards: isOver(session)
      ? awardsFor(
          session.settings.mode,
          session.players.flatMap((player) => {
            const team = session.teams.find(({ id }) => id === player.id);
            return (team?.members ?? [player]).map(({ id }) => ({
              id,
              score: scoreOf(session, player),
              isWinner: session.winnerIds.includes(player.id),
            }));
          }),
          session.history,
        )
      : [],
  };
}

function isDone(session: Session, player: SessionPlayer): boolean {
  if (isTimelineMode(session.settings.mode) && session.phase === 'answering' && !isOver(session)) {
    // The others can still bet once the song has a place, unless they have no tokens.
    return player.id !== session.activePlayerId && player.tokens === 0;
  }
  return !canAnswer(session, player);
}

function yearOf({ answers }: Session, id: string): number | null {
  const answer = answers.find(({ playerId }) => playerId === id)?.answer;
  return typeof answer === 'number' ? answer : null;
}

function answerOf(session: Session, id: string): number | string | null {
  if (id === session.activePlayerId) return session.placement;
  return (
    session.challenges.find(({ playerId }) => playerId === id)?.slot ??
    session.answers.find(({ playerId }) => playerId === id)?.answer ??
    null
  );
}
