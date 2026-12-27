import {
  isTimelineMode,
  peopleIn,
  ROPE_STEPS,
  type RoundResult,
  type SessionView,
  winningPeople,
} from '@multi-hits/game';

import { gapLabel } from '../ui';
import { type Game, listNames, lowerFirst, upperFirst } from './game';

export type Tone = 'good' | 'bad' | 'signal';

export interface Verdict {
  readonly headline: string;
  readonly detail: string;
  readonly tone: Tone;
  /** Whether the people looking at this screen have something to celebrate. */
  readonly celebrate: boolean;
}

/** Extra rounds so far, while the lead is shared. Zero in the normal rounds and in Timeline. */
export const encoreNumber = ({ settings, turn }: SessionView): number =>
  isTimelineMode(settings.mode) ? 0 : Math.max(0, turn - settings.rounds);

/** "Round 3 of 10" or "Encore 1". Timeline has no fixed number of rounds. */
export function roundLabel(view: SessionView): string {
  const { settings, turn } = view;
  if (isTimelineMode(settings.mode)) return `Song ${turn}`;
  const encore = encoreNumber(view);
  return encore > 0 ? `Encore ${encore}` : `Round ${turn} of ${settings.rounds}`;
}

/** Why another song follows after the last round, or null when it does not. */
export function encoreNote({ view, isYou }: Game): string | null {
  const { settings, turn, phase, endReason, players } = view;
  if (isTimelineMode(settings.mode) || phase !== 'revealed' || endReason !== null) return null;
  if (turn < settings.rounds) return null;
  const best = Math.max(...players.map(({ score }) => score));
  const leaders = players
    .filter(({ score }) => score === best)
    .sort((a, b) => Number(isYou(b.id)) - Number(isYou(a.id)));
  const names =
    leaders.length > 3
      ? `${leaders.length} players`
      : upperFirst(listNames(leaders.map(({ id, name }) => (isYou(id) ? 'you' : name))));
  return `${names} are level. One more song!`;
}

/** The active player's timeline as it was while the song was hidden, so slots still fit. */
export function yearsBeforeReveal({ view, active }: Game): number[] {
  return (active?.timeline ?? []).filter(({ id }) => id !== view.song?.id).map(({ year }) => year);
}

/** "It belongs before 1984". Next to a record from the same year, both sides are right. */
function rightPlace(years: readonly number[], year: number): string {
  const same = years.filter((other) => other === year).length;
  if (same === 1) return `It belongs right before or after the record from ${year}.`;
  if (same > 1) return `It belongs with the records from ${year}.`;
  const slot = years.filter((other) => other < year).length;
  return `It belongs ${lowerFirst(gapLabel(years, slot))}.`;
}

export function timelineVerdict(game: Game): Verdict {
  const { view, isYou, nameOf } = game;
  const { songWinnerId: winner, activePlayerId, placement, song } = view;
  const celebrate = winner !== null && (game.sharedDevice || isYou(winner));

  if (winner !== null && winner === activePlayerId) {
    return {
      headline: 'Spot on!',
      detail: isYou(winner) ? 'The record is yours.' : `${nameOf(winner)} wins the record.`,
      tone: 'good',
      celebrate,
    };
  }
  if (winner !== null) {
    return {
      headline: isYou(winner) ? 'You steal it!' : `${nameOf(winner)} steals it!`,
      detail: `From ${isYou(activePlayerId) ? 'you' : nameOf(activePlayerId)}, for 1 token.`,
      tone: 'signal',
      celebrate,
    };
  }
  const place = rightPlace(yearsBeforeReveal(game), song!.year);
  if (placement === null && view.results.length > 0) {
    return {
      headline: 'Time’s up!',
      detail: `${place} Nobody gets the record.`,
      tone: 'bad',
      celebrate,
    };
  }
  return {
    headline: 'Not there',
    detail: `${place} Nobody gets the record.`,
    tone: 'bad',
    celebrate,
  };
}

const years = (count: number) => (count === 1 ? '1 year' : `${count} years`);

/** Closest first; without a guess last. */
export function byDistance(results: readonly RoundResult[], year: number): RoundResult[] {
  const off = ({ answer }: RoundResult) =>
    typeof answer === 'number' ? Math.abs(answer - year) : Infinity;
  return [...results].sort((a, b) => (off(a) === off(b) ? 0 : off(a) - off(b)));
}

export function distanceLabel(answer: RoundResult['answer'], year: number): string {
  if (typeof answer !== 'number') return 'No guess';
  if (answer === year) return 'Exactly right';
  return `${years(Math.abs(answer - year))} too ${answer < year ? 'early' : 'late'}`;
}

function distanceHeadline(off: number): Pick<Verdict, 'headline' | 'tone'> {
  if (off === 0) return { headline: 'Bullseye!', tone: 'good' };
  if (off <= 3) return { headline: 'So close!', tone: 'signal' };
  if (off <= 5) return { headline: 'Not bad!', tone: 'signal' };
  return { headline: 'Way off!', tone: 'bad' };
}

/** The headline is about the viewer, or about the best guess when everyone looks together. */
export function yearVerdict({ view, sharedDevice, isYou, nameOf }: Game): Verdict {
  const { year } = view.song!;
  const guesses = byDistance(view.results, year).filter(({ answer }) => answer !== null);
  const best = guesses[0];
  if (!best) {
    return { headline: 'Time’s up!', detail: 'Nobody guessed.', tone: 'bad', celebrate: false };
  }
  const closest = guesses.filter(
    ({ answer }) => distanceOf(answer, year) === distanceOf(best.answer, year),
  );
  const names = listNames(
    closest.map(({ playerId }) => (isYou(playerId) ? 'you' : nameOf(playerId))),
  );
  const people = upperFirst(names);
  const plural = closest.length > 1 || isYou(closest[0]!.playerId);
  const off = distanceOf(best.answer, year);
  const detail =
    off === 0
      ? `${people} got it exactly right!`
      : `${people} ${plural ? 'were' : 'was'} closest, ${years(off)} off.`;
  const celebrate = off === 0 && (sharedDevice || closest.some(({ playerId }) => isYou(playerId)));
  const mine = sharedDevice ? undefined : view.results.find(({ playerId }) => isYou(playerId));
  if (mine && mine.answer === null) {
    return { headline: 'Too late!', detail, tone: 'bad', celebrate };
  }
  return { ...distanceHeadline(mine ? distanceOf(mine.answer, year) : off), detail, celebrate };
}

/** "1 step" */
export const stepsLabel = (count: number): string =>
  count === 0 ? 'no pull' : count === 1 ? '1 step' : `${count} steps`;

/** "Within 3 years" */
export const bidLabel = (off: number): string =>
  off === 0 ? 'Exactly right' : `Within ${years(off)}`;

/** Whether the last bid was more than talk. */
export function proofVerdict({ view, sharedDevice, isYou, nameOf }: Game): Verdict {
  const { bid, songWinnerId: winner, results } = view;
  if (!bid || winner === null) {
    return {
      headline: 'Nobody?',
      detail: 'No bid, so no point.',
      tone: 'bad',
      celebrate: false,
    };
  }
  const prover = nameOf(bid.playerId);
  const isYours = isYou(bid.playerId);
  const celebrate = sharedDevice || isYou(winner);
  const answer = results.find(({ playerId }) => playerId === bid.playerId)?.answer;
  const point = `The point goes to ${isYou(winner) ? 'you' : nameOf(winner)}.`;
  if (typeof answer !== 'number') {
    return { headline: 'Time’s up!', detail: `No year. ${point}`, tone: 'bad', celebrate };
  }
  const off = distanceOf(answer, view.song!.year);
  if (winner === bid.playerId) {
    return {
      headline: 'Proven!',
      detail:
        off === 0
          ? `${isYours ? 'You were' : `${prover} was`} exactly right.`
          : `${upperFirst(years(off))} off, and ${bid.years} was enough. ${point}`,
      tone: sharedDevice || isYours ? 'good' : 'bad',
      celebrate,
    };
  }
  return {
    headline: 'Busted!',
    detail: `${years(off)} off, but ${isYours ? 'you' : prover} said ${bidLabel(bid.years).toLowerCase()}. ${point}`,
    tone: isYours ? 'bad' : 'good',
    celebrate,
  };
}

/** Who pulled the rope, and why. */
export function tugVerdict({ view, sharedDevice, isYou, nameOf }: Game): Verdict {
  const { year } = view.song!;
  const [best, other] = byDistance(view.results, year);
  if (!best || best.answer === null) {
    return { headline: 'Time’s up!', detail: 'Nobody guessed.', tone: 'bad', celebrate: false };
  }
  const off = distanceOf(best.answer, year);
  if (best.points === 0) {
    const both = off === 0 ? 'exactly right' : `${years(off)} off`;
    return {
      headline: 'Stuck!',
      detail: `Both teams were ${both}, so the rope stays where it is.`,
      tone: 'signal',
      celebrate: false,
    };
  }
  const isYours = isYou(best.playerId);
  const name = nameOf(best.playerId);
  const than = other?.answer == null ? '' : `, against ${years(distanceOf(other.answer, year))}`;
  return {
    headline: isYours ? 'You pull!' : `${name} pulls!`,
    detail:
      off === 0
        ? `Spot on, and that’s worth ${stepsLabel(best.points)}.`
        : `${isYours ? 'You were' : `${name} was`} ${years(off)} off${than}.`,
    tone: isYours || sharedDevice ? 'good' : 'bad',
    celebrate: sharedDevice || isYours,
  };
}

const distanceOf = (answer: RoundResult['answer'], year: number) => Math.abs(Number(answer) - year);

export function whoseVerdict({ view, isYou, nameOf }: Game): Verdict {
  const { ownerIds, results, you } = view;
  const owners = listNames(ownerIds.map((id) => (isYou(id) ? 'you' : nameOf(id))));
  const guessers = results.filter(({ playerId }) => !ownerIds.includes(playerId));
  const right = guessers.filter(({ correct }) => correct).length;
  const mine = results.find(({ playerId }) => playerId === you);
  const isOwner = ownerIds.some(isYou);
  const headline = ownerIds.length === 0 ? 'Who was it?' : `It was ${owners}!`;
  const detail =
    ownerIds.length === 0
      ? 'Whoever picked this song has left.'
      : right === 0
        ? 'Nobody saw it coming.'
        : right === guessers.length
          ? 'Everyone knew!'
          : `${right} of ${guessers.length} guessed right.`;
  return {
    headline,
    detail,
    tone: isOwner || mine?.correct ? 'good' : 'signal',
    celebrate: mine !== undefined && mine.points > 0,
  };
}

export const verdictOf = (game: Game): Verdict =>
  isTimelineMode(game.view.settings.mode)
    ? timelineVerdict(game)
    : game.view.settings.mode === 'year'
      ? yearVerdict(game)
      : game.view.settings.mode === 'tugOfWar'
        ? tugVerdict(game)
        : game.view.settings.mode === 'proveIt'
          ? proofVerdict(game)
          : whoseVerdict(game);

/** Why the game is over, in one sentence. */
export function endLabel({ view }: Game): string {
  const { endReason, settings, winnerIds } = view;
  const isDraw = winnerIds.length > 1;
  const encores = encoreNumber(view);
  switch (endReason) {
    case 'target':
      if (settings.mode === 'tugOfWar') return `${ROPE_STEPS} steps ahead: over the line!`;
      return `First to ${settings.songsToWin} records.`;
    case 'rounds':
      if (encores > 0) {
        return isDraw
          ? `Still level after ${encores} ${encores === 1 ? 'encore' : 'encores'}.`
          : 'Won in the encore.';
      }
      return isDraw
        ? `Equal after ${settings.rounds} rounds.`
        : settings.mode === 'tugOfWar'
          ? `Ahead on the rope after ${settings.rounds} rounds.`
          : `The most points after ${settings.rounds} rounds.`;
    case 'songsOut':
      return `The songs ran out, so ${isDraw ? 'the leaders share the win' : 'the leader wins'}.`;
    case 'tooFewPlayers':
      if (view.teams.length > 0) return 'Nobody is left in the other team.';
      return `Too few players are left, so ${isDraw ? 'it ends level' : 'the leader wins'}.`;
    case null:
      return '';
  }
}

export function winnerTitle({ view, isYou, nameOf }: Game): string {
  const { winnerIds } = view;
  if (winnerIds.length > 1) return 'It’s a draw!';
  return isYou(winnerIds[0]!) ? 'You win!' : `${nameOf(winnerIds[0]!)} wins!`;
}

/** What a screen reader hears when the game moves on. Never says anything about a hidden song. */
export function announcement(game: Game, showsResults: boolean): string {
  const { view, isYou, nameOf, active, whose, deciderOf } = game;
  if (showsResults) return `${winnerTitle(game)} ${endLabel(game)}`;
  if (view.phase === 'revealed' && view.song) {
    const { headline, detail } = verdictOf(game);
    const { title, artist, year } = view.song;
    return `${headline} ${detail} ${title} by ${artist}, ${year}.`;
  }
  const round = roundLabel(view);
  if (view.settings.mode === 'year' || view.settings.mode === 'tugOfWar')
    return `${round}. Which year is this song from?`;
  if (view.settings.mode === 'whose') return `${round}. Whose song is this?`;
  if (view.settings.mode === 'proveIt' && active) {
    const { bid, proving } = view;
    if (!bid) return `${round}. ${whose(active.id)} turn to open the bidding.`;
    const last = `${isYou(bid.playerId) ? 'You say' : `${nameOf(bid.playerId)} says`} ${bidLabel(bid.years).toLowerCase()}.`;
    return proving ? `${last} Prove it!` : `${last} ${whose(active.id)} turn.`;
  }
  if (!active) return round;
  if (view.phase === 'answering') {
    const decider = deciderOf(active.id);
    return `${round}. ${whose(decider)} turn to place the record.`;
  }
  const years = active.timeline.map(({ year }) => year);
  const place = view.placement === null ? '' : lowerFirst(gapLabel(years, view.placement));
  return `${isYou(active.id) ? 'You say' : `${nameOf(active.id)} says`} ${place}. Now the others may bet.`;
}

/** "Tonight: Bram 2, Anna 1", from the second game on. Null before that. */
export function tonightLabel({ view, wins }: Game): string | null {
  if (!wins) return null;
  const isWinner = (id: string) =>
    view.endReason !== 'tooFewPlayers' && winningPeople(view).includes(id);
  const people = peopleIn(view);
  const before = people.some(({ id }) => (wins[id] ?? 0) > (isWinner(id) ? 1 : 0));
  if (!before) return null;
  const list = people
    .map(({ id, name }) => ({ name, count: wins[id] ?? 0 }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.count - a.count)
    .map(({ name, count }) => `${name} ${count}`);
  return `Tonight: ${list.join(', ')}`;
}
