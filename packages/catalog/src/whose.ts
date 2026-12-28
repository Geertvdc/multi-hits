import { type Random, shuffle } from './shuffle';
import type { Song } from './songs';

interface OwnedSong {
  readonly song: Song;
  /** Positions of the players who picked it. */
  readonly owners: readonly number[];
}

const MAX_RUN = 2;
const ORDER_ATTEMPTS = 50;

/**
 * At most `rounds` favourites, spread evenly over the players who picked them, and after those at
 * most `extra` more for an encore.
 * @param favourites The favourite songs of each player.
 */
export function favouritesOrder(
  favourites: readonly (readonly Song[])[],
  rounds: number,
  extra: number,
  random: Random,
): Song[] {
  const owned = new Map<string, { song: Song; owners: number[] }>();
  favourites.forEach((picks, player) => {
    for (const song of new Set(picks)) {
      const entry = owned.get(song.id);
      if (entry) entry.owners.push(player);
      else owned.set(song.id, { song, owners: [player] });
    }
  });
  const chosen = choose([...owned.values()], favourites.length, rounds + extra, random);

  let best = chosen;
  let fewest = Infinity;
  for (let attempt = 0; attempt < ORDER_ATTEMPTS && fewest > 0; attempt++) {
    // Apart, so that the normal rounds are fair without an encore.
    const normal = arrange(chosen.slice(0, rounds), [], random);
    const encore = arrange(chosen.slice(rounds), normal.order, random);
    const tooLong = normal.tooLong + encore.tooLong;
    if (tooLong < fewest) [best, fewest] = [[...normal.order, ...encore.order], tooLong];
  }
  return best.map(({ song }) => song);
}

/** Each time, the player with the fewest songs so far gets one. */
function choose(
  owned: readonly OwnedSong[],
  playerCount: number,
  rounds: number,
  random: Random,
): OwnedSong[] {
  const counts = Array<number>(playerCount).fill(0);
  const countOf = (player: number) => counts[player] ?? 0;
  const left = shuffle(owned, random);
  const chosen: OwnedSong[] = [];

  while (chosen.length < rounds && left.length > 0) {
    // Fewest for the neediest owner first, then avoid giving more to someone who already has many.
    const score = ({ owners }: OwnedSong) => {
      const each = owners.map(countOf);
      return Math.min(...each) * 1000 + Math.max(...each);
    };
    const lowest = Math.min(...left.map(score));
    const options = left.filter((entry) => score(entry) === lowest);
    // Choose the player first, so that someone with many favourites is not favoured.
    const needy = [...new Set(options.flatMap(({ owners }) => owners))].filter(
      (player) => countOf(player) === Math.floor(lowest / 1000),
    );
    const player = shuffle(needy, random)[0];
    const next = options.find(({ owners }) => owners.some((owner) => owner === player));
    if (!next) break;
    left.splice(left.indexOf(next), 1);
    chosen.push(next);
    for (const owner of next.owners) counts[owner] = countOf(owner) + 1;
  }
  return chosen;
}

/** Tries to have no more than two songs in a row from the same player, counting `earlier` songs. */
function arrange(
  chosen: readonly OwnedSong[],
  earlier: readonly OwnedSong[],
  random: Random,
): { order: OwnedSong[]; tooLong: number } {
  const left = shuffle(chosen, random);
  const order: OwnedSong[] = [];
  let tooLong = 0;

  while (left.length > 0) {
    const recent = [...earlier, ...order].slice(-MAX_RUN);
    const isBlocked = (owner: number) =>
      recent.length === MAX_RUN && recent.every(({ owners }) => owners.includes(owner));
    // This player has so many songs left that one has to come now.
    const isUrgent = (owner: number) => {
      const own = left.filter(({ owners }) => owners.includes(owner)).length;
      return own > MAX_RUN * (left.length - own);
    };
    const score = ({ owners }: OwnedSong) =>
      owners.filter(isUrgent).length - 1000 * owners.filter(isBlocked).length;

    const scores = left.map(score);
    const index = scores.indexOf(Math.max(...scores));
    const [next] = left.splice(index, 1);
    if (!next) break;
    if (next.owners.some(isBlocked)) tooLong++;
    order.push(next);
  }
  return { order, tooLong };
}
