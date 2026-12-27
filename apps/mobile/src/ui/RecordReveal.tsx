import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { colours, motion } from '../theme';
import { Sleeve } from './Sleeve';
import { Vinyl } from './Vinyl';

type Props = {
  year: number;
  title: string;
  artist: string;
  /** The song's ID. */
  seed?: string;
  /** Width of the whole picture. The sleeve takes about two thirds of it. */
  width?: number;
  playing?: boolean;
};

const PEEK = 0.42;

/** The answer: the sleeve lands and its record slides out from behind it. */
export function RecordReveal({ year, title, artist, seed, width = 340, playing = false }: Props) {
  const side = Math.round(width / (1 + PEEK));
  const landed = useSharedValue(0);
  const out = useSharedValue(0);

  useEffect(() => {
    landed.set(withTiming(1, { duration: motion.move, easing: Easing.out(Easing.back(1.8)) }));
    out.set(
      withDelay(
        motion.move,
        withTiming(1, { duration: motion.reveal, easing: Easing.out(Easing.cubic) }),
      ),
    );
  }, [landed, out]);

  const landing = useAnimatedStyle(() => ({
    opacity: Math.min(1, landed.get() * 2),
    transform: [{ scale: 1.25 - landed.get() * 0.25 }, { rotate: `${(1 - landed.get()) * 7}deg` }],
  }));
  const sliding = useAnimatedStyle(() => ({
    transform: [{ translateX: out.get() * side * PEEK }],
  }));

  return (
    <Animated.View style={[{ width, height: side }, landing]}>
      {/* The sleeve says everything there is to say. */}
      <Animated.View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.record, { top: side * 0.03 }, sliding]}
      >
        <Vinyl size={side * 0.94} playing={playing} revealedYear={year} tonearm={false} />
      </Animated.View>
      <View style={styles.sleeve}>
        <Sleeve year={year} title={title} artist={artist} seed={seed} size={side} />
        <View style={[styles.shade, { height: side }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  record: { position: 'absolute', left: 0 },
  sleeve: { flexDirection: 'row' },
  /** The sleeve's shadow on the record. */
  shade: { width: 5, backgroundColor: colours.background, opacity: 0.55 },
});
