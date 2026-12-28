import { useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { colours, decadeThemes, motion, THEMED_DECADES } from '../theme';
import { seededRandom } from './sleeves/random';

type Props = {
  /** Change it to throw again. */
  burst?: string | number;
  pieces?: number;
  /** Milliseconds until the last piece is gone. */
  duration?: number;
  /** Colours to use, such as the winner's. All decades by default. */
  colour?: string;
};

/** Little records thrown into the air. Covers its parent, and shows nothing with reduced motion. */
export function Confetti({ burst = 0, pieces = 20, duration = motion.cheer, colour }: Props) {
  const still = useReducedMotion();
  if (still) return null;
  return (
    <Burst key={burst} seed={String(burst)} pieces={pieces} duration={duration} colour={colour} />
  );
}

type BurstProps = { seed: string; pieces: number; duration: number; colour?: string };

function Burst({ seed, pieces, duration, colour }: BurstProps) {
  const window = useWindowDimensions();
  const progress = useSharedValue(0);
  const [done, setDone] = useState(false);
  const [items] = useState(() => throwPieces(seed, pieces));

  useEffect(() => {
    progress.set(withTiming(1, { duration, easing: Easing.linear }));
    const timer = setTimeout(() => setDone(true), duration);
    return () => clearTimeout(timer);
  }, [progress, duration]);

  if (done) return null;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.stage}>
      {items.map((item, index) => (
        <Piece
          key={index}
          {...item}
          fill={colour && index % 2 === 0 ? colour : item.fill}
          width={Math.min(window.width, 900)}
          height={window.height}
          progress={progress}
        />
      ))}
    </View>
  );
}

type Item = ReturnType<typeof throwPieces>[number];

function throwPieces(seed: string, count: number) {
  const random = seededRandom(seed);
  return Array.from({ length: count }, () => ({
    size: random.between(16, 38),
    drift: random.between(-0.62, 0.62),
    peak: random.between(0.35, 0.8),
    delay: random.between(0, 0.14),
    turns: random.between(-3, 3),
    flips: random.between(2, 5),
    fill: decadeThemes[random.pick(THEMED_DECADES)].base as string,
  }));
}

type PieceProps = Item & { width: number; height: number; progress: SharedValue<number> };

function Piece({
  size,
  drift,
  peak,
  delay,
  turns,
  flips,
  fill,
  width,
  height,
  progress,
}: PieceProps) {
  const flying = useAnimatedStyle(() => {
    const time = Math.max(0, (progress.get() - delay) / (1 - delay));
    // Up fast and down slowly: a throw that starts and ends below the lower edge.
    const rise = 4 * peak * height * (time * 1.25) * (1 - time * 0.8) * 0.92;
    return {
      opacity: time === 0 ? 0 : 1,
      transform: [
        { translateX: drift * width * time },
        { translateY: size - rise + (time > 0.8 ? (time - 0.8) * height * 2 : 0) },
        { rotate: `${turns * 360 * time}deg` },
        { scaleX: Math.cos(flips * Math.PI * time) },
      ],
    };
  });
  return (
    <Animated.View style={[styles.piece, { marginLeft: -size / 2 }, flying]}>
      <Svg width={size} height={size} viewBox="0 0 20 20">
        <Circle cx={10} cy={10} r={10} fill={fill} />
        <Circle cx={10} cy={10} r={7} stroke={colours.ink} strokeWidth={0.8} fill="none" />
        <Circle cx={10} cy={10} r={3.4} fill={colours.paper} />
        <Circle cx={10} cy={10} r={1} fill={colours.ink} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  stage: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
  },
  piece: { position: 'absolute', left: '50%', bottom: 0 },
});
