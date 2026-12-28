import { type Random, spreadDecades } from './shuffle';
import { filterSongs, type Genre, type Song, songs as allSongs } from './songs';
import { tasteOrder } from './taste';
import { favouritesOrder } from './whose';

/** The part of the game settings that decides which songs are played. */
export interface DeckSettings {
  readonly mode: 'timeline' | 'year' | 'whose' | 'teamTimeline' | 'tugOfWar' | 'proveIt';
  readonly decades: readonly number[];
  readonly genres: readonly Genre[];
  readonly mix: 'catalogue' | 'taste';
  readonly rounds: number;
  readonly songsToWin: number;
}

export interface DeckSeat {
  readonly id: string;
  /** Song IDs. */
  readonly favourites?: readonly string[];
}

export interface DeckOptions {
  readonly settings: DeckSettings;
  readonly seats: readonly DeckSeat[];
  readonly random: Random;
  readonly songs?: readonly Song[];
}

/** Extra rounds at most, in Closest year and Whose song, while the lead is shared. */
export const ENCORE_ROUNDS = 3;

/** Timeline: for every song that is won, half a song that nobody places right. */
const SONGS_PER_WIN = 1.5;

/** How many songs a game needs to start. Whose song may end earlier; an encore needs more. */
export const neededSongs = (
  { mode, songsToWin, rounds }: Pick<DeckSettings, 'mode' | 'songsToWin' | 'rounds'>,
  playerCount: number,
): number => {
  // Teams share a timeline, so there are always two.
  const timelines = mode === 'timeline' ? playerCount : mode === 'teamTimeline' ? 2 : 0;
  return timelines > 0 ? Math.ceil(timelines * songsToWin * SONGS_PER_WIN) : rounds;
};

/** The songs for one game, in the order they are played. */
export function buildDeck({ settings, seats, random, songs = allSongs }: DeckOptions): Song[] {
  const byId = new Map(songs.map((song) => [song.id, song]));
  const favourites = seats.map((seat) =>
    (seat.favourites ?? []).flatMap((id) => byId.get(id) ?? []),
  );
  if (settings.mode === 'whose')
    return favouritesOrder(favourites, settings.rounds, ENCORE_ROUNDS, random);

  const matching = filterSongs(settings, songs);
  return settings.mix === 'taste'
    ? tasteOrder(matching, favourites, random)
    : spreadDecades(matching, random);
}
