import { LIMITS, type Settings } from '@multi-hits/game';
import type { PlaybackProblem, RoomPlayer, RoomView } from '@multi-hits/protocol';

import { GENRE_NAMES, MODE_NAMES } from '../game/mix';
import { decadeLabel } from '../theme';
import { spokenAddress } from './address';
import type { PartyProblem } from './PartyClient';

export interface ProblemCopy {
  /** Two or three lines in poster lettering. Words of more than six letters do not fit. */
  readonly headline: string;
  readonly message: string;
  /** Things to check, most likely first. */
  readonly tips?: readonly string[];
}

export function problemCopy(
  problem: PartyProblem,
  { code, server, inApp }: { code: string | null; server: string | null; inApp: boolean },
): ProblemCopy {
  const room = code ? `room ${code}` : 'this room';
  switch (problem) {
    case 'roomNotFound':
      return {
        headline: 'No such\nroom',
        message: `We looked everywhere, but ${room} isn’t here. Check the code with your host. It has four letters, and never an I or an O.`,
      };
    case 'roomFull':
      return {
        headline: 'Full\nhouse',
        message: `There are already ${LIMITS.players.year.max} players in ${room}. Ask someone to share a screen, or start a second party.`,
      };
    case 'roomGone':
      return {
        headline: 'The\nshow’s\nover',
        message: `${code ? `Room ${code}` : 'This room'} has closed. That happens when the server restarts, or when nobody plays for two hours.`,
      };
    case 'removed':
      return {
        headline: 'You’re\nout',
        message: `You’re no longer in ${room}. If that was a mistake, just join again.`,
      };
    case 'replaced':
      return {
        headline: 'Two\ntabs\nopen',
        message:
          'You opened this game in another tab or window, so this one stopped. You can only play in one place at a time.',
      };
    case 'tooManyRequests':
      return {
        headline: 'Easy\nthere',
        message: 'That was a lot of tries in a short time. Wait a minute, then try again.',
      };
    case 'unreachable':
      return {
        headline: 'Is this\nthing\non?',
        message: server
          ? `The party server at ${spokenAddress(server)} doesn’t answer.`
          : 'The party server doesn’t answer.',
        tips: [
          'Is this device on the same Wi-Fi as the computer that runs the party?',
          inApp
            ? 'Is the address the same as on the computer? It can change from day to day.'
            : 'Is the computer awake, and is the party server still running?',
          'Did the computer ask to allow incoming connections? Choose Allow.',
          'Guest Wi-Fi often keeps devices apart. Use the normal network or a hotspot.',
        ],
      };
    case 'nameTaken':
    case 'badName':
    case 'badMessage':
    case 'notAllowed':
      return {
        headline: 'Off\nthe\nrails',
        message: inApp
          ? 'The app and the server don’t understand each other. Update both to the same version.'
          : 'Reload this page and try again.',
      };
  }
}

export const nameOf = (room: RoomView, playerId: string | null): string | null =>
  room.players.find(({ id }) => id === playerId)?.name ?? null;

const list = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

const count = (amount: number, one: string, many = `${one}s`): string =>
  `${amount} ${amount === 1 ? one : many}`;

/** Why the game cannot start yet, or null. */
export function startBlockedText(room: RoomView): string | null {
  const { mode } = room.settings;
  const { min, max } = LIMITS.players[mode];
  const here = room.players.filter(({ online }) => online);
  switch (room.startBlockedBy) {
    case null:
      return null;
    case 'needMorePlayers':
      return `${MODE_NAMES[mode]} needs ${min} players. Invite ${min - here.length} more.`;
    case 'tooManyPlayers':
      return `${MODE_NAMES[mode]} is for up to ${max} players. Choose another game for a bigger group.`;
    case 'notEnoughSongs':
      return `Only ${count(room.matchingSongs, 'song')} match. Add decades or genres, or play a shorter game.`;
    case 'needFavourites': {
      if (mode !== 'whose') return 'Your taste needs favourites. Someone has to pick a few songs.';
      const missing = here
        .filter(({ favouriteCount }) => favouriteCount < LIMITS.favourites.min)
        .sort((a, b) => Number(b.id === room.you) - Number(a.id === room.you))
        .map(({ id, name }) => (id === room.you ? 'you' : name));
      return `Waiting for favourites from ${list(missing)}.`;
    }
    case 'jukeboxOffline':
      return `${nameOf(room, room.jukeboxId) ?? 'Someone'} plays the music, but is offline. Choose another phone.`;
  }
}

/** Whether favourites matter for the next game. */
export const usesFavourites = ({ mode, mix }: Settings): boolean =>
  mode === 'whose' || mix === 'taste';

export interface SettingsText {
  readonly title: string;
  readonly length: string;
  readonly time: string;
  readonly songs: string;
}

export function settingsText({ settings, matchingSongs }: RoomView): SettingsText {
  const { mode, songsToWin, rounds, decades, genres, mix, answerSeconds } = settings;
  const music = [
    decades.length === 0 ? 'All decades' : decades.map(decadeLabel).join(', '),
    genres.length === 0 ? 'every genre' : genres.map((genre) => GENRE_NAMES[genre]).join(', '),
  ].join(', ');
  return {
    title: MODE_NAMES[mode],
    length: mode === 'timeline' ? `First to ${songsToWin} records` : `${rounds} rounds`,
    time: answerSeconds === null ? 'No time limit' : `${answerSeconds} seconds each`,
    songs:
      mode === 'whose'
        ? 'Only songs you all picked'
        : `${music}. ${count(matchingSongs, 'song')}${mix === 'taste' ? ', tuned to your taste' : ''}.`,
  };
}

/** What everyone without the music phone needs to know. Never mentions the song. */
export function musicTrouble(problem: PlaybackProblem, jukebox: RoomPlayer | undefined): string {
  if (!jukebox) return 'The phone with the music has left. The host can choose another one.';
  const { name } = jukebox;
  if (!jukebox.online) return `${name}’s phone is offline. The music returns when it does.`;
  switch (problem) {
    case 'notInstalled':
      return `Spotify isn’t installed on ${name}’s phone.`;
    case 'notPremium':
      return `The Spotify account on ${name}’s phone has no Premium.`;
    case 'cancelled':
      return `${name} still has to connect Spotify.`;
    case 'offline':
      return `${name}’s phone has no internet.`;
    case 'connectionLost':
      return `${name}’s phone lost touch with Spotify.`;
    case 'unplayable':
      return 'Spotify can’t play this song. The host can skip it.';
    case 'unknown':
      return `${name} needs to have a look at Spotify.`;
  }
}

/** Anna → Anna 2 → Anna 3 */
export const otherName = (name: string, maxLength: number): string => {
  const next = / (\d)$/.exec(name);
  const base = next ? name.slice(0, -2) : name;
  return `${base.slice(0, maxLength - 2).trim()} ${next ? Number(next[1]) + 1 : 2}`;
};
