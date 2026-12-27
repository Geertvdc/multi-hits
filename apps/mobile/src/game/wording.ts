import type { RoundResult, SessionView } from '@multi-hits/game';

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

/** "Round 3 of 10". Timeline has no fixed number of rounds. */
export const roundLabel = ({ settings, turn }: SessionView): string =>
  settings.mode === 'timeline' ? `Song ${turn}` : `Round ${turn} of ${settings.rounds}`;

/** The active player's timeline as it was while the song was hidden, so slots still fit. */
export function yearsBeforeReveal({ view, active }: Game): number[] {
  return (active?.timeline ?? []).filter(({ id }) => id !== view.song?.id).map(({ year }) => year);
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
      headline: 'Stolen!',
      detail: isYou(winner)
        ? 'You bet on the right gap, so the record is yours.'
        : `${nameOf(winner)} bet on the right gap and takes the record.`,
      tone: 'signal',
      celebrate,
    };
  }
  const years = yearsBeforeReveal(game);
  const place = lowerFirst(gapLabel(years, years.filter((year) => year < song!.year).length));
  if (placement === null && view.results.length > 0) {
    return {
      headline: 'Time’s up!',
      detail: `It belongs ${place}. Nobody gets the record.`,
      tone: 'bad',
      celebrate,
    };
  }
  return {
    headline: 'Not there',
    detail: `It belongs ${place}. Nobody gets the record.`,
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

export function yearVerdict({ view, sharedDevice, isYou, nameOf }: Game): Verdict {
  const { year } = view.song!;
  const guesses = byDistance(view.results, year).filter(({ answer }) => answer !== null);
  const best = guesses[0];
  if (!best) {
    return { headline: String(year), detail: 'Nobody guessed.', tone: 'bad', celebrate: false };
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
  return { headline: String(year), detail, tone: off === 0 ? 'good' : 'signal', celebrate };
}

const distanceOf = (answer: RoundResult['answer'], year: number) => Math.abs(Number(answer) - year);

export function whoseVerdict({ view, isYou, nameOf }: Game): Verdict {
  const { ownerIds, results, you } = view;
  const owners = listNames(ownerIds.map((id) => (isYou(id) ? 'you' : nameOf(id))));
  const guessers = results.filter(({ playerId }) => !ownerIds.includes(playerId));
  const right = guessers.filter(({ correct }) => correct).length;
  const mine = results.find(({ playerId }) => playerId === you);
  const isOwner = ownerIds.some(isYou);
  const headline = isOwner ? 'Your song!' : mine?.correct ? 'You knew it!' : 'It was…';
  const detail =
    ownerIds.length === 0
      ? 'Whoever picked this song has left.'
      : `Picked by ${owners}. ${
          right === 0
            ? 'Nobody saw it coming.'
            : right === guessers.length
              ? 'Everyone knew!'
              : `${right} of ${guessers.length} guessed right.`
        }`;
  return {
    headline,
    detail,
    tone: isOwner || mine?.correct ? 'good' : 'signal',
    celebrate: mine !== undefined && mine.points > 0,
  };
}

export const verdictOf = (game: Game): Verdict =>
  game.view.settings.mode === 'timeline'
    ? timelineVerdict(game)
    : game.view.settings.mode === 'year'
      ? yearVerdict(game)
      : whoseVerdict(game);

/** Why the game is over, in one sentence. */
export function endLabel({ view }: Game): string {
  const { endReason, settings, winnerIds } = view;
  const isDraw = winnerIds.length > 1;
  switch (endReason) {
    case 'target':
      return `First to ${settings.songsToWin} records.`;
    case 'rounds':
      return isDraw
        ? `Equal after ${settings.rounds} rounds.`
        : `The most points after ${settings.rounds} rounds.`;
    case 'songsOut':
      return `The songs ran out, so ${isDraw ? 'the leaders share the win' : 'the leader wins'}.`;
    case 'tooFewPlayers':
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
  const { view, isYou, nameOf, active, whose } = game;
  if (showsResults) return `${winnerTitle(game)} ${endLabel(game)}`;
  if (view.phase === 'revealed' && view.song) {
    const { headline, detail } = verdictOf(game);
    const { title, artist, year } = view.song;
    return `${headline} ${detail} ${title} by ${artist}, ${year}.`;
  }
  const round = roundLabel(view);
  if (view.settings.mode === 'year') return `${round}. Which year is this song from?`;
  if (view.settings.mode === 'whose') return `${round}. Whose song is this?`;
  if (!active) return round;
  if (view.phase === 'answering') {
    return `${round}. ${whose(active.id)} turn to place the record.`;
  }
  const years = active.timeline.map(({ year }) => year);
  const place = view.placement === null ? '' : lowerFirst(gapLabel(years, view.placement));
  return `${isYou(active.id) ? 'You say' : `${nameOf(active.id)} says`} ${place}. Now the others may bet.`;
}
