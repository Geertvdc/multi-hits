import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';

import { colours, fonts, motion, playerColours, radii, type PlayerColourName } from '../theme';
import { AppText, initials } from '../ui';

type Props = { name: string; colour: PlayerColourName; size: number };

const GROOVES = [46, 43.5, 41.5, 38, 36, 33.5, 31, 28.5];

/** The prize: a golden record with the winner on the label. */
export function GoldRecord({ name, colour, size }: Props) {
  const still = useReducedMotion();
  const angle = useSharedValue(0);
  const landed = useSharedValue(0);
  const { fill, ink } = playerColours[colour];
  const label = size * 0.44;

  useEffect(() => {
    landed.set(withTiming(1, { duration: motion.reveal, easing: Easing.out(Easing.back(1.8)) }));
    if (still) return;
    angle.set(
      withRepeat(withTiming(360, { duration: 3 * motion.turn, easing: Easing.linear }), -1),
    );
  }, [angle, landed, still]);

  const landing = useAnimatedStyle(() => ({
    opacity: Math.min(1, landed.get() * 2),
    transform: [{ scale: 0.6 + landed.get() * 0.4 }],
  }));
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));

  return (
    <Animated.View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Golden record for ${name}`}
      style={[styles.record, { width: size, height: size }, landing]}
    >
      <Animated.View style={[styles.fill, turning]}>
        <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
          <Circle cx={50} cy={50} r={49.5} fill={colours.signal} />
          {/* Light falling on the grooves from two sides. */}
          <Path d="M50 50L22 9A49.5 49.5 0 0 1 45 0.8Z" fill="#FFF3C4" opacity={0.75} />
          <Path d="M50 50L78 91A49.5 49.5 0 0 1 55 99.2Z" fill="#FFF3C4" opacity={0.75} />
          {GROOVES.map((radius) => (
            <Circle
              key={radius}
              cx={50}
              cy={50}
              r={radius}
              stroke={colours.signalEdge}
              strokeWidth={0.5}
              opacity={0.75}
              fill="none"
            />
          ))}
        </Svg>
      </Animated.View>
      <View style={[styles.label, { width: label, height: label, backgroundColor: fill }]}>
        <AppText
          allowFontScaling={false}
          style={{
            fontFamily: fonts.display,
            fontSize: label * 0.42,
            lineHeight: label * 0.56,
            letterSpacing: -1,
            color: ink,
          }}
        >
          {initials(name)}
        </AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  record: { alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', top: 0, left: 0 },
  label: {
    borderRadius: radii.disc,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colours.ink,
  },
});
