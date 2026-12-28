import { GameError } from './errors';
import { canAnswer, findPlayer, isOver, type Session, type ViewContext } from './state';
import {
  decides,
  everyoneAnswers,
  isTimelineMode,
  membersToAnswer,
  sideOf,
  takesTurns,
} from './teams';
import type { ActionType } from './types';

/** The only place that decides who may do what. Both `applyAction` and `viewFor` use it. */
export function allowedActions(
  session: Session,
  actorId: string | null,
  { isHost, sharedDevice, hostOnline = true }: ViewContext,
): ActionType[] {
  if (isOver(session)) return [];
  const { mode } = session.settings;
  const onTimeline = isTimelineMode(mode);
  const player = findPlayer(session, sideOf(session, actorId, sharedDevice));
  const inCharge = isHost || sharedDevice;
  const allowed: ActionType[] = [];

  if (session.phase === 'revealed') {
    const isActive = player !== undefined && player.id === session.activePlayerId;
    if (
      onTimeline &&
      session.activePlayerId !== null &&
      !session.bonusAwarded &&
      (sharedDevice || (player !== undefined && !isActive))
    ) {
      allowed.push('awardBonus');
    }
    if (
      inCharge ||
      (onTimeline && isActive) ||
      (!onTimeline && player !== undefined && !hostOnline)
    ) {
      allowed.push('next');
    }
    return allowed;
  }

  if (player && canAnswer(session, player)) {
    if (everyoneAnswers(mode)) {
      const isWaitedFor = membersToAnswer(session, player.id).some(({ id }) => id === actorId);
      if (isWaitedFor || actorId === player.id) allowed.push('guessYear');
    } else if (!decides(session, actorId!, player.id)) allowed.push('suggest');
    else if (session.phase === 'challenging') allowed.push('challenge', 'pass');
    else if (onTimeline) allowed.push('place');
    else if (mode === 'proveIt' && !session.proving) {
      allowed.push('bid');
      if (session.bid) allowed.push('doubt');
    } else if (mode === 'proveIt') allowed.push('guessYear');
    else allowed.push(mode === 'year' ? 'guessYear' : 'guessOwner');
  }
  if (inCharge) {
    // Nothing to reveal before the song has a place, or somebody has to prove their bid.
    const isTooEarly = mode === 'proveIt' ? !session.proving : session.phase === 'answering';
    if (!takesTurns(mode) || !isTooEarly) allowed.push('reveal');
    allowed.push('skipSong');
  }
  return allowed;
}

/**
 * Explains why an action is not in `allowedActions`.
 * @param sideId Whose answer it would be: the player, their team, or a member who answers alone.
 */
export function refusal(session: Session, sideId: string | null, type: ActionType): GameError {
  if (isOver(session)) return new GameError('gameOver');
  const { phase, settings } = session;
  const isGuess = type === 'guessYear' || type === 'guessOwner';
  const rightPhase =
    type === 'next' || type === 'awardBonus'
      ? phase === 'revealed'
      : type === 'place' || isGuess
        ? phase === 'answering'
        : type === 'challenge' || type === 'pass'
          ? phase === 'challenging'
          : type === 'reveal' && isTimelineMode(settings.mode)
            ? phase === 'challenging'
            : phase !== 'revealed';
  if (!rightPhase) return new GameError('wrongPhase');

  const hasAnswered =
    (isGuess && session.answers.some(({ playerId }) => playerId === sideId)) ||
    ((type === 'challenge' || type === 'pass') &&
      (session.passed.includes(sideId ?? '') ||
        session.challenges.some(({ playerId }) => playerId === sideId)));
  return new GameError(hasAnswered ? 'alreadyAnswered' : 'notAllowed');
}
