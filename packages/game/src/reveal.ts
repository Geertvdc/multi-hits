import { ENCORE_ROUNDS } from '@multi-hits/catalog';

import { insertByYear, isCorrectSlot, ROPE_STEPS, yearPoints } from './rules';
import { findPlayer, ownersOf, scoreOf, type Session } from './state';
import { captainOf, everyoneAnswers, isTimelineMode, teamYear } from './teams';
import type { EndReason, RoundResult } from './types';

/** Shows the answer, hands out the song or the points, and ends the game when it is time. */
export function reveal(session: Session): Session {
  const scored = isTimelineMode(session.settings.mode)
    ? scoreTimeline(session)
    : session.settings.mode === 'year'
      ? scoreYear(session)
      : session.settings.mode === 'whose'
        ? scoreWhose(session)
        : session.settings.mode === 'tugOfWar'
          ? scoreTug(session)
          : scoreProof(session);
  // Awards go to people, so a team is remembered as the member who decided for it.
  const personOf = (id: string) => captainOf(session, id);
  const byPerson = <T extends { readonly playerId: string }>(entry: T): T => ({
    ...entry,
    playerId: personOf(entry.playerId),
  });
  const { activePlayerId, songWinnerId } = scored;
  const revealed: Session = {
    ...scored,
    phase: 'revealed',
    deadlineAt: null,
    history: [
      ...scored.history,
      {
        turn: scored.turn,
        year: scored.song.year,
        activePlayerId: activePlayerId && personOf(activePlayerId),
        songWinnerId: songWinnerId && personOf(songWinnerId),
        bets: scored.challenges.map(byPerson),
        ownerIds: scored.ownerIds,
        results: (everyoneAnswers(scored.settings.mode) ? ownGuesses(scored) : scored.results).map(
          byPerson,
        ),
        bonusAwarded: false,
      },
    ],
  };
  const reason = endReason(revealed);
  return reason ? finish(revealed, reason) : revealed;
}

/** Ends the game. Whoever leads now wins; an equal score is a draw. */
export function finish(session: Session, reason: EndReason): Session {
  return { ...session, deadlineAt: null, endReason: reason, winnerIds: leaderIds(session) };
}

function leaderIds(session: Session): string[] {
  const scores = session.players.map((player) => scoreOf(session, player));
  const best = Math.max(...scores);
  return session.players.filter((_, index) => scores[index] === best).map(({ id }) => id);
}

/** Why the game is over after this reveal, or null when another song follows. */
export function endReason(session: Session): EndReason | null {
  const { mode, songsToWin, rounds } = session.settings;
  if (isTimelineMode(mode)) {
    if (session.players.some(({ timeline }) => timeline.length >= songsToWin)) return 'target';
  } else if (mode === 'tugOfWar' && ropeLead(session) >= ROPE_STEPS) {
    return 'target';
  } else if (session.turn >= rounds) {
    const hasEncore =
      session.turn < rounds + ENCORE_ROUNDS &&
      session.deck.length > 0 &&
      leaderIds(session).length > 1;
    return hasEncore ? null : 'rounds';
  }
  return session.deck.length === 0 ? 'songsOut' : null;
}

function scoreTimeline(session: Session): Session {
  const { song, placement, challenges } = session;
  const active = findPlayer(session, session.activePlayerId)!;
  // The active player goes first, so they win when a challenger is right as well.
  const guesses = [{ playerId: active.id, slot: placement }, ...challenges];
  const isCorrect = (slot: number | null) =>
    slot !== null && isCorrectSlot(active.timeline, song, slot);
  const songWinnerId = guesses.find(({ slot }) => isCorrect(slot))?.playerId ?? null;

  return {
    ...session,
    songWinnerId,
    results: guesses.map(({ playerId, slot }) => ({
      playerId,
      answer: slot,
      correct: isCorrect(slot),
      points: playerId === songWinnerId ? 1 : 0,
    })),
    players: session.players.map((player) =>
      player.id === songWinnerId
        ? { ...player, timeline: insertByYear(player.timeline, song) }
        : player,
    ),
    discarded: songWinnerId === null ? [...session.discarded, song] : session.discarded,
  };
}

const answerOf = (session: Session, id: string) =>
  session.answers.find(({ playerId }) => playerId === id)?.answer ?? null;

function scoreYear(session: Session): Session {
  const { year } = session.song;
  return addPoints(
    session,
    session.players.map(({ id }) => {
      const answer = answerOf(session, id);
      return {
        playerId: id,
        answer,
        correct: answer === year,
        points: typeof answer === 'number' ? yearPoints(answer, year) : 0,
      };
    }),
  );
}

/** How many steps the leading team is ahead. */
function ropeLead({ players }: Session): number {
  const steps = players.map(({ points }) => points);
  return Math.max(...steps) - Math.min(...steps);
}

/** The closest team pulls the rope one step, or two when it is exactly right. */
function scoreTug(session: Session): Session {
  const { year } = session.song;
  const guesses = session.players.map(({ id }) => {
    const answer = teamYear(session, id);
    return { id, answer, off: answer === null ? Infinity : Math.abs(answer - year) };
  });
  const least = Math.min(...guesses.map(({ off }) => off));
  const isDraw = guesses.every(({ off }) => off === least);
  return addPoints(
    session,
    guesses.map(({ id, answer, off }) => ({
      playerId: id,
      answer,
      correct: off === 0,
      points: isDraw || off > least ? 0 : off === 0 ? 2 : 1,
    })),
  );
}

/** The point goes to the team that kept its word, or else to the other. Without a bid to nobody. */
function scoreProof(session: Session): Session {
  const { bid, song } = session;
  if (!bid) return { ...session, discarded: [...session.discarded, song] };
  const answer = answerOf(session, bid.playerId);
  const isProven = typeof answer === 'number' && Math.abs(answer - song.year) <= bid.years;
  const results = session.players.map(({ id }) => {
    const isProver = id === bid.playerId;
    return {
      playerId: id,
      answer: isProver ? answer : null,
      correct: isProver && isProven,
      points: isProver === isProven ? 1 : 0,
    };
  });
  const songWinnerId = results.find(({ points }) => points > 0)!.playerId;
  return { ...addPoints(session, results), songWinnerId };
}

/** What each member guessed, for the awards. */
const ownGuesses = ({ answers, song }: Session): RoundResult[] =>
  answers.map(({ playerId, answer }) => ({
    playerId,
    answer,
    correct: answer === song.year,
    points: 0,
  }));

function scoreWhose(session: Session): Session {
  const ownerIds = ownersOf(session.players, session.song);
  const isRight = (id: string) => ownerIds.includes(String(answerOf(session, id)));
  const others = session.players.filter(({ id }) => !ownerIds.includes(id));
  const right = others.filter(({ id }) => isRight(id)).length;
  const ownerPoints = right > 0 && right < others.length ? 2 : 0;

  const results = session.players.map(({ id }) => ({
    playerId: id,
    answer: answerOf(session, id),
    correct: isRight(id),
    points: ownerIds.includes(id) ? ownerPoints : isRight(id) ? 2 : 0,
  }));
  return { ...addPoints(session, results), ownerIds };
}

function addPoints(session: Session, results: readonly RoundResult[]): Session {
  return {
    ...session,
    results,
    players: session.players.map((player, index) => ({
      ...player,
      points: player.points + results[index]!.points,
    })),
    discarded: [...session.discarded, session.song],
  };
}
