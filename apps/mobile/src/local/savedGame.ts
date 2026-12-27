import AsyncStorage from '@react-native-async-storage/async-storage';
import { type Session, viewFor } from '@multi-hits/game';
import type { PlayerColour } from '@multi-hits/protocol';
import { useEffect, useState } from 'react';

import { listNames } from '../game/game';
import { MODE_NAMES } from '../game/mix';
import { roundLabel } from '../game/wording';

export interface LocalGame {
  /** When it started. Tells games apart. */
  readonly id: number;
  /** Holds the secret song: never log it. */
  readonly session: Session;
  readonly colours: Readonly<Record<string, PlayerColour>>;
}

/** Raise the number when the shape of a session changes: an old game is then forgotten. */
export const GAME_KEY = 'multi-hits/local-game/v1';

const listeners = new Set<() => void>();
/** Writes follow each other, so an older game never overwrites a newer one. */
let writing: Promise<void> = Promise.resolve();

function write(change: () => Promise<void>): void {
  writing = writing
    .then(change)
    // Without storage the game still works; it just cannot be continued later.
    .catch(() => undefined)
    .then(() => listeners.forEach((listener) => listener()));
}

export const saveGame = (game: LocalGame): void =>
  write(() => AsyncStorage.setItem(GAME_KEY, JSON.stringify(game)));

export const forgetGame = (): void => write(() => AsyncStorage.removeItem(GAME_KEY));

/** The game that was not finished, or null. Data that cannot be read is thrown away. */
export async function loadGame(): Promise<LocalGame | null> {
  await writing;
  try {
    const json = await AsyncStorage.getItem(GAME_KEY);
    if (json === null) return null;
    const game = JSON.parse(json) as LocalGame;
    if (isUsable(game)) return game;
  } catch {
    // Falls through to throwing it away.
  }
  forgetGame();
  return null;
}

function isUsable({ id, session, colours }: LocalGame): boolean {
  const { settings, players, endReason, winnerIds } = viewFor(session, null, {
    now: 0,
    isHost: true,
    sharedDevice: true,
  });
  return (
    typeof id === 'number' &&
    typeof session.song.uri === 'string' &&
    settings.mode in MODE_NAMES &&
    players.length > 0 &&
    players.every((player) => player.id in colours) &&
    endReason === null &&
    winnerIds.length === 0
  );
}

/** "Timeline with Anna and Bram. Song 5". Safe to show: it says nothing about the song. */
export function summaryOf({ session }: LocalGame): string {
  const view = viewFor(session, null, { now: 0, isHost: true, sharedDevice: true });
  const names = listNames(view.players.map(({ name }) => name));
  return `${MODE_NAMES[view.settings.mode]} with ${names}. ${roundLabel(view)}.`;
}

export interface SavedLocalGame {
  readonly exists: boolean;
  /** Null when there is no game. */
  readonly summary: string | null;
}

const NONE: SavedLocalGame = { exists: false, summary: null };

/** For the home screen. Stays up to date while the game is played. */
export function useSavedLocalGame(): SavedLocalGame {
  const [saved, setSaved] = useState(NONE);
  useEffect(() => {
    let mounted = true;
    const read = () =>
      void loadGame().then((game) => {
        if (mounted) setSaved(game ? { exists: true, summary: summaryOf(game) } : NONE);
      });
    read();
    listeners.add(read);
    return () => {
      mounted = false;
      listeners.delete(read);
    };
  }, []);
  return saved;
}
