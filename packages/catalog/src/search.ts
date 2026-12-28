import { artistKey, artistsOf } from './artists';
import { type Random, spreadDecades } from './shuffle';
import { type Song, songs } from './songs';
import { toWords, withoutSpaces } from './text';

const NO_MATCH = Infinity;
/** Shorter searches only match the start of a word. */
const MIN_LENGTH_INSIDE_WORD = 3;

/** Best matches in title or artist first. Without a query: varied suggestions, always the same. */
export function searchSongs(query: string, limit = 20, from = songs): Song[] {
  const words = toWords(query);
  const found = words === '' ? suggestions(from) : matches(words, from);
  return found.slice(0, Math.max(0, limit));
}

function matches(query: string, from: readonly Song[]): Song[] {
  return from
    .map((song) => ({ song, rank: rankOf(song, query) }))
    .filter(({ rank }) => rank !== NO_MATCH)
    .sort((a, b) => a.rank - b.rank)
    .map(({ song }) => song);
}

function rankOf(song: Song, query: string): number {
  const title = toWords(song.title);
  const artists = artistsOf(song).map(toWords);
  const best = Math.min(
    rankText(title, query),
    // At the same rank, a title goes before an artist.
    ...artists.map((artist) => rankText(artist, query) + 0.5),
  );
  if (best !== NO_MATCH) return best;
  // Words from title and artist together, in any order: "queen bohemian".
  const text = ` ${title} ${artists.join(' ')}`;
  return query.split(' ').every((word) => text.includes(` ${word}`)) ? 4 : NO_MATCH;
}

function rankText(text: string, query: string): number {
  const [joinedText, joinedQuery] = [withoutSpaces(text), withoutSpaces(query)];
  if (joinedText === joinedQuery) return 0;
  if (joinedText.startsWith(joinedQuery)) return 1;
  if (` ${text}`.includes(` ${query}`)) return 2;
  const insideWord = joinedQuery.length >= MIN_LENGTH_INSIDE_WORD;
  return insideWord && joinedText.includes(joinedQuery) ? 3 : NO_MATCH;
}

/** A different artist each time for as long as possible, from all decades. */
function suggestions(from: readonly Song[]): Song[] {
  const seen = new Set<string>();
  const first: Song[] = [];
  const later: Song[] = [];
  for (const song of spreadDecades(from, fixedRandom())) {
    const keys = artistsOf(song).map(artistKey);
    (keys.some((key) => seen.has(key)) ? later : first).push(song);
    for (const key of keys) seen.add(key);
  }
  return [...first, ...later];
}

/** The same numbers every time (a linear congruential generator). */
function fixedRandom(): Random {
  let state = 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}
