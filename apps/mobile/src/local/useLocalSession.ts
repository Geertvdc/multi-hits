import { buildDeck, neededSongs } from '@multi-hits/catalog';
import {
  type Action,
  applyAction,
  createSession,
  currentSong,
  GameError,
  isTimelineMode,
  peopleIn,
  type Session,
  type SessionView,
  type Settings,
  startTimer,
  takesTurns,
  tick,
  viewFor,
  winningPeople,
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
    /** Games won tonight, by player ID. */
    readonly wins: Readonly<Record<string, number>>;
    /** False for an answer that was already seen before the app was closed. */
    readonly isFresh: boolean;
    /** Who must get the phone now: a player, a team, `EVERYONE`, or null when it is in the right hands. */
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

const NOBODY: readonly string[] = [];

const missedIn = ({ session, missed }: LocalGame): readonly string[] =>
  missed.round === session.round ? missed.playerIds : NOBODY;

/** Shows the answer once everyone has guessed or run out of time. The rules wait for a guess. */
function closeRound(game: LocalGame, now: number): LocalGame {
  const { session } = game;
  const missed = missedIn(game);
  if (missed.length === 0 || session.phase !== 'answering') return game;
  const { players } = viewFor(session, null, context(now));
  if (players.some(({ id, answered }) => !answered && !missed.includes(id))) return game;
  return { ...game, session: applyAction(session, null, { type: 'reveal' }, context(now)) };
}

/** By name, with the winners of this game once it is over. */
function winsAfter({ wins }: LocalGame, view: SessionView): Record<string, number> {
  const all = { ...wins };
  const winners = winningPeople(view);
  for (const { id, name } of peopleIn(view)) {
    if (winners.includes(id)) all[name] = (all[name] ?? 0) + 1;
  }
  return all;
}

/** Whose turn it is to hold the phone. */
export function phoneBelongsTo(
  session: Session,
  view: SessionView,
  missed: readonly string[] = [],
): string {
  if (isTimelineMode(view.settings.mode)) return session.activePlayerId ?? EVERYONE;
  // In Prove it the phone stays between the teams.
  if (view.phase === 'revealed' || view.settings.mode === 'proveIt') return EVERYONE;
  // Someone else starts each round, so nobody always has the longest time to think.
  const { players, turn } = view;
  const first = (turn - 1) % players.length;
  const order = [...players.slice(first), ...players.slice(0, first)];
  return order.find(({ id, answered }) => !answered && !missed.includes(id))?.id ?? EVERYONE;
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
        return session === current.session ? current : closeRound({ ...current, session }, at);
      } catch (error) {
        // Too late or tapped twice: the screen already shows what happened instead.
        if (error instanceof GameError) return current;
        throw error;
      }
    });
  }, []);

  const session = game?.session;
  const missed = game ? missedIn(game) : NOBODY;
  const isShared = { now, isHost: true, sharedDevice: true };
  const publicView = session ? viewFor(session, null, isShared) : null;
  const owner = session && publicView ? phoneBelongsTo(session, publicView, missed) : null;
  // The answer they were looking at when the app closed is no news.
  const [restoredRound, setRestoredRound] = useState<number | null>(null);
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
    if (mode && takesTurns(mode)) change(startTimer);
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

  const viewerId = mode === 'proveIt' ? session!.activePlayerId : owner === EVERYONE ? null : owner;
  const turnEndsAt = turnTimer?.turn === turn ? turnTimer.endsAt : null;
  const missTurn = useEffectEvent(() => {
    if (!game || !viewerId || publicView?.phase !== 'answering') return;
    const at = Date.now();
    setNow(at);
    const playerIds = [...missed, viewerId];
    setGame(closeRound({ ...game, missed: { round: game.session.round, playerIds } }, at));
  });
  useEffect(() => {
    if (turnEndsAt === null) return;
    const timer = setTimeout(missTurn, turnEndsAt - Date.now());
    return () => clearTimeout(timer);
  }, [turnEndsAt]);

  const view = useMemo(() => {
    if (!session) return null;
    const own = viewFor(session, viewerId, { now, isHost: true, sharedDevice: true });
    if (takesTurns(own.settings.mode)) return own;
    const players = own.players.map((player) =>
      missed.includes(player.id) ? { ...player, answered: true } : player,
    );
    return { ...own, players, deadlineAt: turnEndsAt };
  }, [session, missed, viewerId, now, turnEndsAt]);

  const begin = (next: LocalGame) => {
    setNow(Date.now());
    setRestoredRound(null);
    setHolder(null);
    setGame(next);
  };

  const start = (
    players: readonly LocalPlayer[],
    settings: Settings,
    wins: LocalGame['wins'] = {},
  ) => {
    const seats = players.map(({ name, team }, index) => ({ id: `p${index + 1}`, name, team }));
    const deck = buildDeck({ settings, seats, random: Math.random });
    const songs = deck.slice(0, neededSongs(settings, seats.length) + RESERVE);
    const at = Date.now();
    begin({
      id: at,
      session: createSession({ settings, seats, songs, now: at }),
      colours: Object.fromEntries(players.map(({ colour }, index) => [seats[index]!.id, colour])),
      wins,
      missed: { round: 0, playerIds: [] },
    });
  };

  return {
    game:
      game && view
        ? {
            view,
            colours: game.colours,
            wins: Object.fromEntries(
              peopleIn(view).map(({ id, name }) => [id, winsAfter(game, view)[name] ?? 0]),
            ),
            isFresh: view.round !== restoredRound,
            handTo,
            playing,
          }
        : null,
    jukebox,
    start: (players, settings) => start(players, settings),
    resume: async () => {
      const saved = await loadGame();
      if (!saved) return false;
      // The clock ran on while the app was closed. The time starts again with the music.
      begin({ ...saved, session: { ...saved.session, deadlineAt: null } });
      if (saved.session.phase === 'revealed') setRestoredRound(saved.session.round);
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
      if (!game || !view) return;
      const { players, teams, settings } = game.session;
      // Someone else goes first this time, and with teams the other team does.
      const inTeams = [...teams]
        .reverse()
        .flatMap(({ id: team, members }) =>
          goRound(members).map((member) => ({ ...member, team })),
        );
      const people =
        teams.length > 0
          ? inTeams
          : goRound(players).map((player) => ({ ...player, team: 'A' as const }));
      start(
        people.map(({ id, name, team }) => ({ name, team, colour: game.colours[id]! })),
        settings,
        winsAfter(game, view),
      );
    },
    leave: () => setGame(null),
  };
}

const goRound = <T>(list: readonly T[]): readonly T[] => [...list.slice(1), ...list.slice(0, 1)];

const context = (now: number) => ({ now, isHost: true, sharedDevice: true });
