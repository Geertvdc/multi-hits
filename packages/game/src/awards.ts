/** The small prizes at the end of a game, worked out from what happened in every round. */
import type { Award, AwardId, Mode, RoundResult } from './types';

/** One revealed song. Replaced songs are not kept. Players who left stay in it. */
export interface RevealedSong {
  readonly turn: number;
  readonly year: number;
  /** Whose turn it was: on a timeline, or to prove a bid. */
  readonly activePlayerId: string | null;
  /** Who got the song, or the point for it in Prove it. */
  readonly songWinnerId: string | null;
  /** Timeline only. Every bet cost a token. */
  readonly bets: readonly { readonly playerId: string; readonly slot: number }[];
  /** Whose song only. Points of an owner are for fooling the others, not for their own guess. */
  readonly ownerIds: readonly string[];
  readonly results: readonly RoundResult[];
  readonly bonusAwarded: boolean;
}

export interface Contender {
  readonly id: string;
  readonly score: number;
  readonly isWinner: boolean;
}

const MIN_SONGS = 3;
const MAX_AWARDS = 3;

interface Rule {
  readonly id: AwardId;
  /** Below this the award is not given. */
  readonly min: number;
  /** The player with the highest result gets the award. */
  readonly measure: (history: readonly RevealedSong[], playerId: string) => number;
}

const TIMELINE: readonly Rule[] = [
  { id: 'pickpocket', min: 1, measure: steals },
  { id: 'onARoll', min: 3, measure: longestStreak },
  { id: 'highRoller', min: 2, measure: lostBets },
];

const YEARS: readonly Rule[] = [
  { id: 'bullseye', min: 2, measure: exactYears },
  { id: 'timeTraveller', min: 15, measure: biggestMiss },
  { id: 'stuckInThePast', min: 4, measure: averageTooEarly },
];

const RULES: Record<Mode, readonly Rule[]> = {
  timeline: TIMELINE,
  teamTimeline: TIMELINE,
  year: YEARS,
  tugOfWar: YEARS,
  proveIt: [
    // The other team could not prove it, so the song is won out of turn.
    { id: 'lieDetector', min: 2, measure: steals },
    { id: 'onARoll', min: 2, measure: longestStreak },
    { id: 'bullseye', min: 1, measure: exactYears },
  ],
  whose: [
    { id: 'mindReader', min: 3, measure: ownersFound },
    { id: 'pokerFace', min: 2, measure: timesFooled },
  ],
};

/**
 * An award only goes to someone with the highest result for it, so it is always true. Players who did
 * not win the game choose first, and nobody gets two.
 * @param players Who is still in the game, in seat order.
 */
export function awardsFor(
  mode: Mode,
  players: readonly Contender[],
  history: readonly RevealedSong[],
): Award[] {
  if (history.length < MIN_SONGS) return [];
  // Sorting keeps the seat order of players with the same score.
  const byScore = [...players].sort((a, b) => a.score - b.score);
  const rules = RULES[mode].map(({ id, min, measure }) => {
    const results = byScore.map((player) => ({ player, value: measure(history, player.id) }));
    const best = Math.max(...results.map(({ value }) => value));
    return { id, best, holders: best >= min ? results.filter(({ value }) => value === best) : [] };
  });

  const given = new Map<AwardId, Award>();
  const honoured = new Set<string>();
  for (const isWinner of [false, true]) {
    for (const { id, best, holders } of rules) {
      if (given.has(id)) continue;
      const holder = holders.find(
        ({ player }) => player.isWinner === isWinner && !honoured.has(player.id),
      );
      if (!holder) continue;
      honoured.add(holder.player.id);
      given.set(id, { id, playerId: holder.player.id, value: Math.round(best) });
    }
  }
  return [...given.values()].slice(0, MAX_AWARDS);
}

function steals(history: readonly RevealedSong[], id: string): number {
  return history.filter((song) => song.songWinnerId === id && song.activePlayerId !== id).length;
}

function longestStreak(history: readonly RevealedSong[], id: string): number {
  let longest = 0;
  let current = 0;
  for (const { activePlayerId, songWinnerId } of history) {
    if (activePlayerId !== id) continue;
    current = songWinnerId === id ? current + 1 : 0;
    longest = Math.max(longest, current);
  }
  return longest;
}

function lostBets(history: readonly RevealedSong[], id: string): number {
  return history.filter(
    (song) => song.songWinnerId !== id && song.bets.some(({ playerId }) => playerId === id),
  ).length;
}

/** For every year this player guessed: how many years too early. Negative is too late. */
function yearsTooEarly(history: readonly RevealedSong[], id: string): number[] {
  return history.flatMap(({ year, results }) => {
    const answer = results.find(({ playerId }) => playerId === id)?.answer;
    return typeof answer === 'number' ? [year - answer] : [];
  });
}

function exactYears(history: readonly RevealedSong[], id: string): number {
  return yearsTooEarly(history, id).filter((years) => years === 0).length;
}

function biggestMiss(history: readonly RevealedSong[], id: string): number {
  return Math.max(0, ...yearsTooEarly(history, id).map(Math.abs));
}

function averageTooEarly(history: readonly RevealedSong[], id: string): number {
  const all = yearsTooEarly(history, id);
  return all.length < 3 ? 0 : all.reduce((sum, years) => sum + years, 0) / all.length;
}

function ownersFound(history: readonly RevealedSong[], id: string): number {
  return history.filter(
    ({ ownerIds, results }) =>
      !ownerIds.includes(id) && results.some(({ playerId, correct }) => playerId === id && correct),
  ).length;
}

function timesFooled(history: readonly RevealedSong[], id: string): number {
  return history.filter(
    ({ ownerIds, results }) =>
      ownerIds.includes(id) &&
      results.some(({ playerId, points }) => playerId === id && points > 0),
  ).length;
}
