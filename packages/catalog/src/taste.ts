import { artistKey, artistsOf } from './artists';
import { type Random, spread, spreadDecades } from './shuffle';
import type { Song } from './songs';

type Tier = 'shared' | 'picked' | 'other';

/** Out of every ten songs. */
const PATTERN: readonly Tier[] = [
  ...Array<Tier>(6).fill('shared'),
  ...Array<Tier>(3).fill('picked'),
  'other',
];

/**
 * All `matching` songs, with those by the players' artists early.
 * @param favourites The favourite songs of each player.
 */
export function tasteOrder(
  matching: readonly Song[],
  favourites: readonly (readonly Song[])[],
  random: Random,
): Song[] {
  const fans = new Map<string, number>();
  for (const picks of favourites) {
    for (const key of new Set(picks.flatMap(artistsOf).map(artistKey))) {
      fans.set(key, (fans.get(key) ?? 0) + 1);
    }
  }
  if (fans.size === 0) return spreadDecades(matching, random);

  const tierOf = (song: Song): Tier => {
    const most = Math.max(0, ...artistsOf(song).map((name) => fans.get(artistKey(name)) ?? 0));
    return most > 1 ? 'shared' : most === 1 ? 'picked' : 'other';
  };
  const queueFor = (tier: Tier) =>
    spreadDecades(
      matching.filter((song) => tierOf(song) === tier),
      random,
    );
  const queues = {
    shared: queueFor('shared'),
    picked: queueFor('picked'),
    other: queueFor('other'),
  };

  const deck: Song[] = [];
  while (deck.length < matching.length) {
    for (const tier of spread(PATTERN, (name) => name, random)) {
      const song =
        queues[tier].pop() ?? queues.other.pop() ?? queues.picked.pop() ?? queues.shared.pop();
      if (song) deck.push(song);
    }
  }
  return deck;
}
