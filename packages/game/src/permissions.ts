import { GameError } from './errors';
import { canAnswer, findPlayer, isOver, type Session, type ViewContext } from './state';
import type { ActionType } from './types';

/** The only place that decides who may do what. Both `applyAction` and `viewFor` use it. */
export function allowedActions(
  session: Session,
  actorId: string | null,
  { isHost, sharedDevice, hostOnline = true }: ViewContext,
): ActionType[] {
  if (isOver(session)) return [];
  const { mode } = session.settings;
  const player = findPlayer(session, actorId);
  const inCharge = isHost || sharedDevice;
  const allowed: ActionType[] = [];

  if (session.phase === 'revealed') {
    const isActive = player !== undefined && player.id === session.activePlayerId;
    if (
      mode === 'timeline' &&
      session.activePlayerId !== null &&
      !session.bonusAwarded &&
      (sharedDevice || (player !== undefined && !isActive))
    ) {
      allowed.push('awardBonus');
    }
    if (inCharge || isActive || (mode !== 'timeline' && player !== undefined && !hostOnline)) {
      allowed.push('next');
    }
    return allowed;
  }

  if (player && canAnswer(session, player)) {
    if (session.phase === 'challenging') allowed.push('challenge', 'pass');
    else if (mode === 'timeline') allowed.push('place');
    else allowed.push(mode === 'year' ? 'guessYear' : 'guessOwner');
  }
  if (inCharge) {
    // In Timeline there is nothing to reveal before the song has a place.
    if (mode !== 'timeline' || session.phase === 'challenging') allowed.push('reveal');
    allowed.push('skipSong');
  }
  return allowed;
}

/** Explains why an action is not in `allowedActions`. */
export function refusal(session: Session, actorId: string | null, type: ActionType): GameError {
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
          : type === 'reveal' && settings.mode === 'timeline'
            ? phase === 'challenging'
            : phase !== 'revealed';
  if (!rightPhase) return new GameError('wrongPhase');

  const hasAnswered =
    (isGuess && session.answers.some(({ playerId }) => playerId === actorId)) ||
    ((type === 'challenge' || type === 'pass') &&
      (session.passed.includes(actorId ?? '') ||
        session.challenges.some(({ playerId }) => playerId === actorId)));
  return new GameError(hasAnswered ? 'alreadyAnswered' : 'notAllowed');
}
