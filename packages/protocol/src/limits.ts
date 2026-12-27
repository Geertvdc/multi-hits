/** Longest message the server accepts, in characters. Real ones are far smaller. */
export const MAX_MESSAGE_LENGTH = 8 * 1024;

/** Reasons the server gives when it closes a socket. Do not reconnect after these. */
export const CLOSE_CODES = {
  /** The same player connected again, for example in another tab. */
  replaced: 4000,
  tooManyRequests: 4001,
} as const;
