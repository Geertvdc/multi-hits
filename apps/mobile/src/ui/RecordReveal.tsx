import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colours, motion } from '../theme';
import { hasReached, type RevealStep } from './revealSteps';
import { Sleeve } from './Sleeve';
import { Vinyl } from './Vinyl';

type Props = {
  year: number;
  title: string;
  artist: string;
  /** The song's ID. */
  seed?: string;
  /** Side of the sleeve. The record sticks out on the right. */
  side?: number;
  playing?: boolean;
  /** How far the answer is. It only moves for steps that are taken while it is on screen. */
  step?: RevealStep;
};

/** How much of the record sticks out, in sleeve sides. */
export const PEEK = 0.42;

/** The answer: a hidden sleeve lands and turns over, gets its year, and lets its record out. */
export function RecordReveal({
  year,
  title,
  artist,
  seed,
  side = 240,
  playing = false,
  step = 'score',
}: Props) {
  const turned = hasReached(step, 'flip');
  const stamped = hasReached(step, 'year');
  const skipped = step === 'score';
  const landed = useSharedValue(step === 'sleeve' ? 0 : 1);
  const flip = useSharedValue(turned ? 1 : 0);
  const out = useSharedValue(stamped ? 1 : 0);

  useEffect(() => {
    landed.set(withTiming(1, { duration: motion.move, easing: Easing.out(Easing.back(1.8)) }));
  }, [landed]);
  useEffect(() => {
    if (!turned) return;
    const duration = skipped ? motion.release : motion.move;
    flip.set(withTiming(1, { duration, easing: Easing.inOut(Easing.quad) }));
  }, [turned, skipped, flip]);
  useEffect(() => {
    if (!stamped) return;
    out.set(withTiming(1, { duration: motion.reveal, easing: Easing.out(Easing.cubic) }));
  }, [stamped, out]);

  const landing = useAnimatedStyle(() => ({
    opacity: Math.min(1, landed.get() * 2),
    transform: [{ scale: 1.25 - landed.get() * 0.25 }, { rotate: `${(1 - landed.get()) * 7}deg` }],
  }));
  const sliding = useAnimatedStyle(() => ({
    opacity: out.get() === 0 ? 0 : 1,
    transform: [{ translateX: out.get() * side * PEEK }],
  }));
  // Two faces that take turns, because a real back side would come out mirrored.
  const backTurning = useAnimatedStyle(() => ({
    opacity: flip.get() < 0.5 ? 1 : 0,
    transform: [{ perspective: 900 }, { rotateY: `${Math.min(0.5, flip.get()) * 180}deg` }],
  }));
  const frontTurning = useAnimatedStyle(() => ({
    opacity: flip.get() < 0.5 ? 0 : 1,
    transform: [{ perspective: 900 }, { rotateY: `${(Math.max(0.5, flip.get()) - 1) * 180}deg` }],
  }));

  return (
    <Animated.View style={[{ width: Math.round(side * (1 + PEEK)), height: side }, landing]}>
      {/* The sleeve says everything there is to say. */}
      {stamped && (
        <Animated.View
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.record, { top: side * 0.03 }, sliding]}
        >
          <Vinyl size={side * 0.94} playing={playing} revealedYear={year} tonearm={false} />
        </Animated.View>
      )}
      {!stamped && (
        <Animated.View style={[styles.face, backTurning]}>
          <Sleeve faceDown size={side} />
        </Animated.View>
      )}
      {turned && (
        <Animated.View style={[styles.face, frontTurning]}>
          <Sleeve
            year={year}
            title={title}
            artist={artist}
            seed={seed}
            size={side}
            stamped={stamped}
          />
          {stamped && <View style={[styles.shade, { height: side }]} />}
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  record: { position: 'absolute', left: 0 },
  face: { position: 'absolute', top: 0, left: 0, flexDirection: 'row' },
  /** The sleeve's shadow on the record. */
  shade: { width: 5, backgroundColor: colours.background, opacity: 0.55 },
});
