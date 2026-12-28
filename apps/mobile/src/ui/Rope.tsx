import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import { colours, motion, playerColours, radii, space, teamColours } from '../theme';
import { PlayerBadge } from './PlayerBadge';

type Props = {
  /** Steps that the A-side is ahead. Negative when the B-side is. */
  lead: number;
  /** Steps from the middle to either line. */
  steps: number;
  names: { readonly A: string; readonly B: string };
};

const THICK = 12;
const HEIGHT = 52;
/** From one twist in the rope to the next. */
const TWIST = 11;

const describe = ({ lead, steps, names }: Props): string => {
  if (lead === 0) return `The rope is in the middle. ${steps} steps to win.`;
  const name = lead > 0 ? names.A : names.B;
  const by = Math.abs(lead);
  if (by >= steps) return `${name} pulled the rope over the line.`;
  return `The rope is ${by} of ${steps} steps towards ${name}.`;
};

/** The rope between two teams. It slides as a whole, and the ribbon shows who is ahead. */
export function Rope(props: Props) {
  const { lead, steps, names } = props;
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  // One step beyond each line, because spot on can pull it that far.
  const step = width / (2 * steps + 2);
  const shift = -Math.max(-steps - 1, Math.min(steps + 1, lead)) * step;
  const x = useSharedValue(0);
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  useEffect(() => {
    x.set(
      still
        ? shift
        : withTiming(shift, { duration: motion.reveal, easing: Easing.out(Easing.back(1.8)) }),
    );
  }, [shift, still, x]);

  const length = Math.ceil(width * 2);
  const twists = Array.from(
    { length: Math.ceil(length / TWIST) },
    (_, index) => `M${index * TWIST} ${THICK}l7 ${-THICK}`,
  ).join('');

  return (
    <View accessible accessibilityLabel={describe(props)} role="img" style={styles.row}>
      <PlayerBadge name={names.A} colour={teamColours.A} size="s" />
      <View style={styles.field} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 && (
          <>
            {Array.from({ length: 2 * steps + 1 }, (_, index) => {
              const isLine = index === 0 || index === 2 * steps;
              const team = index === 0 ? 'A' : 'B';
              return (
                <View
                  key={index}
                  style={[
                    styles.mark,
                    { left: (index + 1) * step - 1 },
                    index === steps && styles.middle,
                    isLine && [
                      styles.line,
                      {
                        left: (index + 1) * step - 2,
                        backgroundColor: playerColours[teamColours[team]].fill,
                      },
                    ],
                  ]}
                />
              );
            })}
            <Animated.View style={[styles.rope, { left: -width / 2, width: length }, sliding]}>
              <Svg width={length} height={THICK}>
                <Rect width={length} height={THICK} fill="#CDB288" />
                <Path d={twists} stroke="#8A6F47" strokeWidth={2.5} />
              </Svg>
              <View style={[styles.ribbon, { left: length / 2 - 8 }]} />
            </Animated.View>
          </>
        )}
      </View>
      <PlayerBadge name={names.B} colour={teamColours.B} size="s" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  field: { flex: 1, height: HEIGHT, overflow: 'hidden' },
  mark: {
    position: 'absolute',
    bottom: 2,
    width: 2,
    height: 8,
    backgroundColor: colours.control,
  },
  middle: { height: 14, backgroundColor: colours.text },
  line: { top: 2, bottom: 2, width: 4, height: 'auto' },
  rope: { position: 'absolute', top: (HEIGHT - THICK) / 2, height: THICK },
  ribbon: {
    position: 'absolute',
    top: -7,
    width: 16,
    height: THICK + 14,
    borderRadius: radii.sleeve,
    backgroundColor: colours.signal,
    borderWidth: 2,
    borderColor: colours.background,
  },
});
