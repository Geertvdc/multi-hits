import { randomInt } from 'node:crypto';

import {
  buildDeck,
  countSongs,
  neededSongs,
  songs as allSongs,
  type Song,
} from '@multi-hits/catalog';
import {
  applyAction,
  createSession,
  currentSong,
  GameError,
  removePlayer,
  setOnline,
  startTimer,
  suggestedLength,
  tick,
  viewFor,
  winningPeople,
  type Session,
} from '@multi-hits/game';

import { NotAllowedError, type Game, type GameLibrary } from './game';

const secureRandom = () => randomInt(2 ** 32) / 2 ** 32;

/** Joins the real rules and song list to the server. This is the only file that knows both. */
export function createLibrary(
  songs: readonly Song[] = allSongs,
  random = secureRandom,
): GameLibrary {
  const ids = new Set(songs.map(({ id }) => id));
  return {
    isSong: (id) => ids.has(id),
    countSongs: (settings) => countSongs(settings, songs),
    // Whose song plays favourites only, whatever the filters say.
    neededSongs: (settings, playerCount) =>
      settings.mode === 'whose' ? 0 : neededSongs(settings, playerCount),
    suggestedLength,
    start: (settings, seats, now) => {
      const deck = buildDeck({ settings, seats, random, songs });
      return toGame(createSession({ settings, seats, songs: deck, now, random }));
    },
  };
}

function toGame(initial: Session): Game {
  let session = initial;
  return {
    apply(actorId, action, context) {
      try {
        session = applyAction(session, actorId, action, { ...context, sharedDevice: false });
      } catch (error) {
        if (error instanceof GameError) throw new NotAllowedError(error.code);
        throw error;
      }
    },
    tick(now) {
      const before = session;
      session = tick(session, now);
      return session !== before;
    },
    setOnline(playerId, online, now) {
      session = setOnline(session, playerId, online, now);
    },
    remove(playerId, now) {
      session = removePlayer(session, playerId, now);
    },
    startTimer(now) {
      session = startTimer(session, now);
    },
    progress() {
      const view = viewFor(session, null, {
        now: 0,
        isHost: false,
        sharedDevice: false,
      });
      const { round, phase, endReason } = view;
      return {
        round,
        isOver: endReason !== null,
        isRevealed: phase === 'revealed',
        winnerIds: endReason === 'tooFewPlayers' ? [] : winningPeople(view),
      };
    },
    view: (viewerId, context) => viewFor(session, viewerId, { ...context, sharedDevice: false }),
    song: () => currentSong(session),
  };
}
