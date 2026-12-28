import { useEffect, useEffectEvent, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { hasReached, REVEAL_AT, REVEAL_STEPS, type RevealStep } from '../ui';
import { useStatePer } from './game';

/** Buttons wait this long after the answer, for thumbs that were still tapping. */
export const SETTLE_MS = 300;

export interface Suspense {
  readonly step: RevealStep;
  /** Whether this answer came in while we were watching. Others are not celebrated again. */
  readonly isNew: boolean;
  /** Buttons work again. */
  readonly settled: boolean;
  readonly skip: () => void;
}

type Moment = {
  readonly round: number;
  readonly revealed: boolean;
  readonly paused: boolean;
  /** The answer is new, although the screen opens on it: the phone was just handed over. */
  readonly fresh: boolean;
};

/**
 * Plays the steps of an answer, once. Only for someone who saw its question: after a reload, or when
 * the answer came while the connection was down, everything is there at once.
 */
export function useSuspense({ round, revealed, paused, fresh }: Moment): Suspense {
  const still = useReducedMotion();
  const [seen, setSeen] = useState({ round, revealed, paused, isNew: revealed && fresh });
  let { isNew } = seen;
  if (seen.round !== round || seen.revealed !== revealed || seen.paused !== paused) {
    const sawQuestion = seen.round === round && !seen.revealed && !seen.paused;
    const isSame = seen.round === round && seen.revealed;
    isNew = revealed && (isSame ? seen.isNew : sawQuestion);
    setSeen({ round, revealed, paused, isNew });
  }

  const key = isNew ? `new-${round}` : 'old';
  const [step, setStep] = useStatePer<RevealStep>(key, isNew && !still ? 'sleeve' : 'score');
  const [settled, setSettled] = useStatePer(key, !isNew);

  // After a skip, the steps that were still to come change nothing.
  const reach = useEffectEvent((to: RevealStep) => {
    if (!hasReached(step, to)) setStep(to);
  });
  useEffect(() => {
    if (!isNew) return;
    const timers = REVEAL_STEPS.map((to) => setTimeout(() => reach(to), REVEAL_AT[to]));
    return () => timers.forEach(clearTimeout);
  }, [key, isNew]);

  const settle = useEffectEvent(() => setSettled(true));
  const isWaiting = step === 'score' && !settled;
  useEffect(() => {
    if (!isWaiting) return;
    const timer = setTimeout(() => settle(), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key, isWaiting]);

  return { step, isNew, settled, skip: () => setStep('score') };
}
