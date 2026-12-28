import type { ActionType, PlayerView } from '@multi-hits/game';
import { useEffect, useEffectEvent, useState } from 'react';

import type { PlayerColourName } from '../theme';
import type { GameScreenProps } from './types';
import type { Suspense } from './useSuspense';

/** What every part of the game screens needs, worked out once from the props. */
export interface Game extends GameScreenProps {
  readonly paused: boolean;
  readonly active: PlayerView | undefined;
  /** The player behind this screen. On a shared phone that is whoever holds it. */
  readonly you: PlayerView | undefined;
  readonly player: (id: string | null) => PlayerView | undefined;
  readonly can: (action: ActionType) => boolean;
  /** Whether texts say "you". On a shared phone everyone reads along, so they use names. */
  readonly isYou: (id: string | null) => boolean;
  readonly nameOf: (id: string | null) => string;
  /** "Your" or "Anna's". */
  readonly whose: (id: string | null) => string;
  readonly identity: (id: string) => { name: string; colour: PlayerColourName };
  readonly openMenu: () => void;
  /** How far the answer is. */
  readonly suspense: Suspense;
}

export function describeGame(
  props: GameScreenProps,
  openMenu: () => void,
  suspense: Suspense,
): Game {
  const { view, sharedDevice, colours } = props;
  const player = (id: string | null) => view.players.find((other) => other.id === id);
  const nameOf = (id: string | null) => player(id)?.name ?? 'Someone who left';
  const isYou = (id: string | null) => !sharedDevice && id !== null && id === view.you;
  return {
    ...props,
    paused: props.paused ?? false,
    active: player(view.activePlayerId),
    you: player(view.you),
    player,
    can: (action) => view.can.includes(action),
    isYou,
    nameOf,
    whose: (id) => (isYou(id) ? 'Your' : possessive(nameOf(id))),
    identity: (id) => ({ name: nameOf(id), colour: colours[id] ?? 'sand' }),
    openMenu,
    suspense,
  };
}

export const possessive = (name: string): string => `${name}’s`;

/** "Anna", "Anna and Bram" or "Anna, Bram and Kim". */
export function listNames(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export const upperFirst = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
export const lowerFirst = (text: string): string => text.charAt(0).toLowerCase() + text.slice(1);

/** State that starts again as soon as `key` changes, such as a choice within one round. */
export function useStatePer<Value>(key: string, initial: Value) {
  const [stored, setStored] = useState({ key, value: initial });
  const value = stored.key === key ? stored.value : initial;
  return [value, (next: Value) => setStored({ key, value: next })] as const;
}

/** Milliseconds for an answer to reach the server in time. */
const HEAD_START = 700;

/** Runs just before the time is up, for a choice that was made but not confirmed. */
export function useLastMoment({ deadlineAt, serverNow }: Game['view'], act: () => void): void {
  const now = useEffectEvent(act);
  useEffect(() => {
    if (deadlineAt === null) return;
    const timer = setTimeout(now, deadlineAt - serverNow - HEAD_START);
    return () => clearTimeout(timer);
  }, [deadlineAt, serverNow]);
}
