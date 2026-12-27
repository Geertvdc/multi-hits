import { type Random, spreadDecades } from './shuffle';
import { filterSongs, type Genre, type Song, songs as allSongs } from './songs';
import { tasteOrder } from './taste';
import { favouritesOrder } from './whose';

/** The part of the game settings that decides which songs are played. */
export interface DeckSettings {
  readonly mode: 'timeline' | 'year' | 'whose';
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

/** How many songs a game needs to be able to finish. Whose song may end earlier. */
export const neededSongs = (
  { mode, songsToWin, rounds }: Pick<DeckSettings, 'mode' | 'songsToWin' | 'rounds'>,
  playerCount: number,
): number => (mode === 'timeline' ? playerCount * songsToWin : rounds);

/** The songs for one game, in the order they are played. */
export function buildDeck({ settings, seats, random, songs = allSongs }: DeckOptions): Song[] {
  const byId = new Map(songs.map((song) => [song.id, song]));
  const favourites = seats.map((seat) =>
    (seat.favourites ?? []).flatMap((id) => byId.get(id) ?? []),
  );
  if (settings.mode === 'whose') return favouritesOrder(favourites, settings.rounds, random);

  const matching = filterSongs(settings, songs);
  return settings.mix === 'taste'
    ? tasteOrder(matching, favourites, random)
    : spreadDecades(matching, random);
}
