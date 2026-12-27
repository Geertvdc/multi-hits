import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { space, typeScale } from '../theme';
import { AppText, Sleeve, Vinyl } from '../ui';

const RECORDS = [
  { year: 1964, seed: 'a', tilt: -5, drop: 0.1 },
  { year: 1977, seed: 'd', tilt: 3, drop: 0 },
  { year: 1985, seed: 'k', tilt: -2, drop: 0.07 },
  { year: 1996, seed: 'd', tilt: 4, drop: 0.01 },
  { year: 2019, seed: 'a', tilt: -4, drop: 0.09 },
] as const;
/** Time for one record to be lifted out and put back. */
const LIFT_MS = 1500;

/** Heights compared to the letter size. */
const LINE = 0.86;
const RECORD_SIZE = 1.92;

/** Height of the poster for a letter size and a sleeve size. */
export const posterHeight = (letter: number, sleeve: number) =>
  letter * (2 * LINE + 0.1) + sleeve * 1.14;

type Props = {
  /** Width of the screen's content. */
  width: number;
  /** Letter size of the name. The record follows from it. */
  letter: number;
  /** Side of the sleeves. */
  sleeve: number;
  /** Runs past the content on both sides, off the edges of a phone. */
  bleed: boolean;
};

/** The name over a turning record, with a row of records from all decades in front. */
export function Poster({ width, letter, sleeve: side, bleed }: Props) {
  const still = useReducedMotion();
  const beat = useSharedValue(0);

  useEffect(() => {
    if (still) return;
    beat.set(
      withRepeat(
        withTiming(RECORDS.length, {
          duration: RECORDS.length * LIFT_MS,
          easing: Easing.linear,
        }),
        -1,
      ),
    );
  }, [still, beat]);

  const margin = bleed ? space.m : 0;
  const scene = { left: -margin, width: width + 2 * margin };
  const gaps = RECORDS.length - 1;
  // On a phone the outer records are cut off by the edges of the screen; elsewhere all are whole.
  const step = bleed
    ? Math.max(side * 0.97, (scene.width - side * 0.7) / gaps)
    : (width - side) / gaps;
  const start = (scene.width - step * gaps - side) / 2;
  const record = letter * RECORD_SIZE;

  return (
    <View style={{ height: posterHeight(letter, side) }}>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.scene, scene]}
      >
        <Vinyl
          playing
          tonearm={false}
          size={record}
          style={[styles.record, { right: bleed ? -record * 0.17 : 0, top: letter * 0.32 }]}
        />
      </View>
      <AppText
        variant="hero"
        accessibilityLabel="Multi Hits"
        maxFontSizeMultiplier={1}
        style={{
          fontSize: letter,
          lineHeight: letter * LINE,
          letterSpacing: typeScale.hero.letterSpacing! * (letter / typeScale.hero.fontSize!) * 1.3,
        }}
      >
        {'Multi\nHits'}
      </AppText>
      <View
        aria-hidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.scene, styles.sleeves, scene]}
      >
        {RECORDS.map(({ year, seed, tilt, drop }, index) => (
          <Lifted
            key={year}
            index={index}
            beat={beat}
            height={side * 0.13}
            left={start + index * step}
            top={letter * (2 * LINE + 0.12) + side * drop}
            tilt={tilt}
          >
            <Sleeve year={year} seed={seed} size={side} />
          </Lifted>
        ))}
      </View>
    </View>
  );
}

type LiftedProps = {
  children: ReactNode;
  index: number;
  beat: SharedValue<number>;
  height: number;
  left: number;
  top: number;
  tilt: number;
};

/** One after the other the records come up a little, as if someone looks through them. */
function Lifted({ children, index, beat, height, left, top, tilt }: LiftedProps) {
  const lifting = useAnimatedStyle(() => {
    const time = beat.get() - index;
    const lift = time > 0 && time < 1 ? Math.sin(time * Math.PI) : 0;
    return {
      transform: [{ translateY: -lift * height }, { rotate: `${tilt * (1 - lift)}deg` }],
    };
  });
  return <Animated.View style={[styles.sleeve, { left, top }, lifting]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  scene: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    overflow: 'visible',
    pointerEvents: 'none',
  },
  sleeves: { zIndex: 1 },
  record: { position: 'absolute' },
  sleeve: { position: 'absolute' },
});
