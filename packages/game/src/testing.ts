/** Helpers for the tests in this folder. */
import type { Song } from '@multi-hits/catalog';

import {
  applyAction,
  createSession,
  DEFAULT_SETTINGS,
  GameError,
  viewFor,
  type Action,
  type PlayerSeat,
  type Session,
  type Settings,
  type ViewContext,
} from './index';

export const NOW = 1_000_000;

export const song = (year: number, id = `id-${year}`): Song => ({
  id,
  uri: `spotify:track:${id}`,
  title: `Title ${id}`,
  artist: `Artist ${id}`,
  year,
  genres: ['pop'],
});

export const seats = (...ids: string[]): PlayerSeat[] => ids.map((id) => ({ id, name: id }));

export function start(
  settings: Partial<Settings>,
  players: readonly PlayerSeat[],
  songs: readonly Song[],
): Session {
  return createSession({
    settings: { ...DEFAULT_SETTINGS, ...settings },
    seats: players,
    songs,
    now: NOW,
  });
}

export const context = (changes: Partial<ViewContext> = {}): ViewContext => ({
  now: NOW,
  isHost: false,
  sharedDevice: false,
  ...changes,
});

/** `act(session, 'ann', …)` as a player; add `{ isHost: true }` for the host. */
export const act = (
  session: Session,
  actorId: string | null,
  action: Action,
  changes: Partial<ViewContext> = {},
): Session => applyAction(session, actorId, action, context(changes));

export const see = (
  session: Session,
  viewerId: string | null,
  changes: Partial<ViewContext> = {},
) => viewFor(session, viewerId, context(changes));

export function codeOf(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (error) {
    if (error instanceof GameError) return error.code;
    throw error;
  }
}
