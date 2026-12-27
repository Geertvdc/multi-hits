import type { Action, SessionView } from '@multi-hits/game';
import type { PlayerColour } from '@multi-hits/protocol';
import type { ReactNode } from 'react';

/** The one set of game screens, used by both the one-phone game and the party game. */
export interface GameScreenProps {
  readonly view: SessionView;
  readonly colours: Readonly<Record<string, PlayerColour>>;
  /** One phone that is passed around: everyone's actions happen on this device. */
  readonly sharedDevice: boolean;
  /** Does nothing when the action comes too late; the next view tells what happened. */
  readonly send: (action: Action) => void;
  /** One phone only: a challenge by someone other than `view.you`. */
  readonly sendAs?: (playerId: string, action: Action) => void;
  /** True while disconnected; every control is disabled. */
  readonly paused?: boolean;
  /** Whether the music is playing, for the spinning record. */
  readonly playing: boolean;
  /** Music controls and problems, shown on the device that plays the music. */
  readonly jukebox?: ReactNode;
  /** Games won tonight, by player ID, with this one included once it is over. */
  readonly wins?: Readonly<Record<string, number>>;
  /** Set when the screen opens on an answer that nobody has seen yet. */
  readonly freshAnswer?: boolean;
  readonly banner?: ReactNode;
  readonly onLeave: () => void;
  /** Only given to someone who may start again. */
  readonly onPlayAgain?: () => void;
}
