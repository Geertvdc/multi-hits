export type Log = (message: string) => void;

/**
 * Describes an error without its message, because that may hold a song or a secret.
 * The stack only has names of functions and files.
 */
export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return 'Unknown error';
  const places = (error.stack ?? '').split('\n').filter((line) => /^\s+at /.test(line));
  return [error.name, ...places.slice(0, 6)].join('\n');
}
