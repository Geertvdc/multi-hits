/** Rules for all modes. Pure functions: every change returns a new session. */
export { GameError, type GameErrorCode } from './errors';
export { ENCORE_ROUNDS } from '@multi-hits/catalog';
export {
  isCorrectSlot,
  MAX_BID,
  MAX_TOKENS,
  ROPE_STEPS,
  STARTING_TOKENS,
  suggestedLength,
  yearPoints,
} from './rules';
export {
  applyAction,
  createSession,
  currentSong,
  GUESS_YEARS,
  removePlayer,
  setOnline,
  startTimer,
  tick,
  type NewSessionOptions,
} from './session';
export { OFFLINE_GRACE_MS, type Session, type ViewContext } from './state';
export {
  contestantCount,
  everyoneAnswers,
  isTeamMode,
  isTimelineMode,
  peopleIn,
  takesTurns,
  TEAM_NAMES,
  winningPeople,
} from './teams';
export * from './types';
export { viewFor } from './view';
