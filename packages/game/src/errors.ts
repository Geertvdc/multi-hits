export type GameErrorCode =
  | 'invalidSettings'
  | 'invalidPlayers'
  | 'notEnoughSongs'
  | 'gameOver'
  | 'wrongPhase'
  | 'alreadyAnswered'
  | 'notAllowed'
  | 'invalidAnswer';

const MESSAGES: Record<GameErrorCode, string> = {
  invalidSettings: 'These settings are not possible.',
  invalidPlayers: 'This mode does not work with these players.',
  notEnoughSongs: 'There are not enough songs.',
  gameOver: 'The game is over.',
  wrongPhase: 'This is not possible at this moment.',
  alreadyAnswered: 'This player has already answered.',
  notAllowed: 'This player may not do this.',
  invalidAnswer: 'This answer is not possible.',
};

/** The messages are fixed, so an error can never give away anything about the song. */
export class GameError extends Error {
  override readonly name = 'GameError';

  constructor(readonly code: GameErrorCode) {
    super(MESSAGES[code]);
  }
}
