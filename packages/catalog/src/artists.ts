import { type Song, songs } from './songs';
import { toWords, withoutSpaces } from './text';

/** Performers whose own name contains the separator. */
const NAMES_WITH_COMMA =
  /Earth, Wind (?:&|and) Fire|Tyler, the Creator|Blood, Sweat (?:&|and) Tears|Crosby, Stills(?:, Nash (?:&|and) Young| (?:&|and) Nash)|Emerson, Lake (?:&|and) Palmer|Peter, Paul (?:&|and) Mary/gi;
const PLACEHOLDER = '\u0000';

/** The separate performers of a song. */
export const artistsOf = ({ artist }: Pick<Song, 'artist'>): string[] =>
  artist
    .replace(NAMES_WITH_COMMA, (name) => name.replace(/, /g, PLACEHOLDER))
    .split(', ')
    .map((name) => name.split(PLACEHOLDER).join(', ').trim())
    .filter((name) => name !== '');

/** Equal for different spellings of the same name, such as "The Beatles" and "beatles". */
export const artistKey = (name: string): string =>
  withoutSpaces(toWords(name).replace(/^the (?=.)/, ''));

/** Songs by these artists, in the order of the names and without duplicates. */
export function matchArtists(names: readonly string[], from = songs): Song[] {
  const byArtist = new Map<string, Song[]>();
  for (const song of from) {
    for (const key of artistsOf(song).map(artistKey)) {
      byArtist.set(key, [...(byArtist.get(key) ?? []), song]);
    }
  }
  return [...new Set(names.flatMap((name) => byArtist.get(artistKey(name)) ?? []))];
}
