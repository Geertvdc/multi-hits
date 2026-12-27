import { buildDeck, neededSongs } from '@multi-hits/catalog';
import {
  type Action,
  applyAction,
  createSession,
  currentSong,
  GameError,
  type Session,
  type SessionView,
  type Settings,
  startTimer,
  tick,
  viewFor,
} from '@multi-hits/game';
import type { PlayerColour } from '@multi-hits/protocol';
import { useCallback, useEffect, useEffectEvent, useMemo, useState } from 'react';

import type { Playback } from '../playback/playback';
import { type Jukebox, useJukebox } from '../playback/useJukebox';
import { forgetGame, type LocalGame, loadGame, saveGame } from './savedGame';
import type { LocalPlayer } from './setup';

/** Everyone looks at the screen together, such as for the answer in Closest year. */
export const EVERYONE = 'everyone';
/** Songs to keep in reserve. Every change is saved, so the whole catalogue would be a waste. */
const RESERVE = 150;

export interface LocalSession {
  /** Null while there is no game. */
  readonly game: {
    readonly view: SessionView;
    readonly colours: Readonly<Record<string, PlayerColour>>;
    /** Who must get the phone now: a player, `EVERYONE`, or null when it is in the right hands. */
    readonly handTo: string | null;
    readonly playing: boolean;
  } | null;
  readonly jukebox: Jukebox;
  readonly start: (players: readonly LocalPlayer[], settings: Settings) => void;
  /** Continues the saved game. False when there is none. */
  readonly resume: () => Promise<boolean>;
  /** The phone has reached whoever must have it. */
  readonly take: () => void;
  readonly send: (action: Action) => void;
  readonly sendAs: (playerId: string, action: Action) => void;
  readonly playAgain: () => void;
  /** Stops playing. The game stays saved. */
  readonly leave: () => void;
}

/** Whose turn it is to hold the phone. */
export function phoneBelongsTo(session: Session, view: SessionView): string {
  if (view.settings.mode === 'timeline') return session.activePlayerId ?? EVERYONE;
  if (view.phase === 'revealed') return EVERYONE;
  // Someone else starts each round, so nobody always has the longest time to think.
  const { players, turn } = view;
  const first = (turn - 1) % players.length;
  const order = [...players.slice(first), ...players.slice(0, first)];
  return order.find(({ answered }) => !answered)?.id ?? EVERYONE;
}

/** The one-phone game: the rules run in the app, and the phone goes from hand to hand. */
export function useLocalSession(playback: Playback): LocalSession {
  const jukebox = useJukebox(playback);
  const [game, setGame] = useState<LocalGame | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [holder, setHolder] = useState<string | null>(null);
  /**
   * In Closest year each player gets their own time, while a session has one for all. So here the
   * session has none, and the view shows this one while it belongs to the current turn.
   */
  const [turnTimer, setTurnTimer] = useState<{ turn: string; endsAt: number } | null>(null);

  const change = useCallback((next: (session: Session, now: number) => Session) => {
    const at = Date.now();
    setNow(at);
    setGame((current) => {
      if (!current) return current;
      try {
        const session = next(current.session, at);
        return session === current.session ? current : { ...current, session };
      } catch (error) {
        // Too late or tapped twice: the screen already shows what happened instead.
        if (error instanceof GameError) return current;
        throw error;
      }
    });
  }, []);

  const session = game?.session;
  const isShared = { now, isHost: true, sharedDevice: true };
  const publicView = session ? viewFor(session, null, isShared) : null;
  const owner = session && publicView ? phoneBelongsTo(session, publicView) : null;
  const isOver = publicView !== null && publicView.endReason !== null;
  // When the songs run out there is no answer to gather round for.
  const isCutShort = isOver && publicView.phase !== 'revealed';
  const handTo = owner !== holder && !isCutShort ? owner : null;
  const inHand = session !== undefined && handTo === null;
  const mode = session?.settings.mode;
  const turn = `${game?.id}-${session?.round}-${owner}`;

  const musicRound = game ? game.id + game.session.round : 0;
  const { available, status, round } = jukebox;
  // Without music the record still turns and the time still runs, to practise in a browser.
  const playing = available ? status === 'playing' && round === musicRound : inHand && !isOver;

  const setMusic = useEffectEvent(() => {
    if (!session) jukebox.stop();
    else if (jukebox.round === musicRound) return;
    else if (inHand && !isOver) jukebox.play(musicRound, currentSong(session).uri);
    // The next player gets the phone in silence.
    else jukebox.stop();
  });
  useEffect(() => setMusic(), [musicRound, inHand, isOver]);

  const deadlineAt = publicView?.deadlineAt ?? null;
  const beginTimer = useEffectEvent(() => {
    const seconds = session?.settings.answerSeconds;
    if (!seconds || publicView?.phase !== 'answering') return;
    if (mode === 'timeline') change(startTimer);
    else if (turnTimer?.turn !== turn) {
      setNow(Date.now());
      setTurnTimer({ turn, endsAt: Date.now() + seconds * 1000 });
    }
  });
  useEffect(() => {
    if (!playing || !inHand) return;
    const timer = setTimeout(beginTimer, 0);
    return () => clearTimeout(timer);
  }, [playing, inHand, turn]);

  useEffect(() => {
    if (deadlineAt === null) return;
    const timer = setInterval(() => change(tick), 500);
    return () => clearInterval(timer);
  }, [deadlineAt, change]);

  useEffect(() => {
    if (!game) return;
    if (game.session.endReason === null) saveGame(game);
    else forgetGame();
  }, [game]);

  const viewerId = owner === EVERYONE ? null : owner;
  const turnEndsAt = turnTimer?.turn === turn ? turnTimer.endsAt : null;
  const view = useMemo(() => {
    if (!session) return null;
    const own = viewFor(session, viewerId, { now, isHost: true, sharedDevice: true });
    return own.settings.mode === 'timeline' ? own : { ...own, deadlineAt: turnEndsAt };
  }, [session, viewerId, now, turnEndsAt]);

  const begin = (next: LocalGame) => {
    setNow(Date.now());
    setHolder(null);
    setGame(next);
  };

  const start = (players: readonly LocalPlayer[], settings: Settings) => {
    const seats = players.map(({ name }, index) => ({ id: `p${index + 1}`, name }));
    const deck = buildDeck({ settings, seats, random: Math.random });
    const songs = deck.slice(0, neededSongs(settings, seats.length) + RESERVE);
    const at = Date.now();
    begin({
      id: at,
      session: createSession({ settings, seats, songs, now: at }),
      colours: Object.fromEntries(players.map(({ colour }, index) => [seats[index]!.id, colour])),
    });
  };

  return {
    game: game && view ? { view, colours: game.colours, handTo, playing } : null,
    jukebox,
    start,
    resume: async () => {
      const saved = await loadGame();
      if (!saved) return false;
      // The clock ran on while the app was closed. The time starts again with the music.
      begin({ ...saved, session: { ...saved.session, deadlineAt: null } });
      return true;
    },
    take: () => {
      setNow(Date.now());
      setHolder(owner);
    },
    send: (action) => change((current, at) => applyAction(current, viewerId, action, context(at))),
    sendAs: (playerId, action) =>
      change((current, at) => applyAction(current, playerId, action, context(at))),
    playAgain: () => {
      if (!game) return;
      const { players, settings } = game.session;
      const seats = players.map(({ id, name }) => ({ name, colour: game.colours[id]! }));
      // Someone else goes first this time.
      start([...seats.slice(1), seats[0]!], settings);
    },
    leave: () => setGame(null),
  };
}

const context = (now: number) => ({ now, isHost: true, sharedDevice: true });
