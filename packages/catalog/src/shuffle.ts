import { decadeOf, type Song } from './songs';

/** Like Math.random: at least 0 and less than 1. */
export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j] as T, result[i] as T];
  }
  return result;
}

const MAX_RUN = 2;

/**
 * Shuffles so that at most two items of the same group follow each other, for as long as the sizes
 * of the groups allow it. Larger groups come up more often, so all groups last about equally long.
 */
export function spread<T, G>(items: readonly T[], groupOf: (item: T) => G, random: Random): T[] {
  const groups = new Map<G, T[]>();
  for (const item of shuffle(items, random)) {
    const group = groups.get(groupOf(item));
    if (group) group.push(item);
    else groups.set(groupOf(item), [item]);
  }

  const result: T[] = [];
  let last: T[] | undefined;
  let run = 0;
  while (result.length < items.length) {
    const left = items.length - result.length;
    const filled = [...groups.values()].filter((group) => group.length > 0);
    const allowed = filled.filter((group) => group !== last || run < MAX_RUN);
    const options = allowed.length > 0 ? allowed : filled;
    // A group this large has to be used now, or only its items remain at the end.
    const urgent = options.find((group) => group.length > MAX_RUN * (left - group.length));
    const next = urgent ?? pickBySize(options, random);
    result.push(next.pop() as T);
    run = next === last ? run + 1 : 1;
    last = next;
  }
  return result;
}

function pickBySize<T>(groups: readonly T[][], random: Random): T[] {
  let position = random() * groups.reduce((total, group) => total + group.length, 0);
  for (const group of groups) {
    position -= group.length;
    if (position < 0) return group;
  }
  return groups[groups.length - 1] as T[];
}

export const spreadDecades = (from: readonly Song[], random: Random): Song[] =>
  spread(from, ({ year }) => decadeOf(year), random);
