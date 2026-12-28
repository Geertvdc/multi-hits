import { useEffect, useId } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

import { colours, decadeTheme, motion, typeScale } from '../theme';
import { AppText } from './AppText';

type Props = {
  size?: number;
  playing: boolean;
  /** Leave out until the reveal. The label then shows a question mark. */
  revealedYear?: number;
  tonearm?: boolean;
  style?: StyleProp<ViewStyle>;
};

const GROOVES = [
  47.6, 46.4, 44.9, 43.7, 42.2, 41, 38.2, 37, 35.6, 34.4, 33.1, 30.2, 29, 27.7, 26.4,
];
const LABEL = 20;

/** The record on the turntable. It keeps its angle when paused, and stands still with reduced motion. */
export function Vinyl({ size = 260, playing, revealedYear, tonearm = true, style }: Props) {
  const light = `light${useId().replace(/[^a-z0-9]/gi, '')}`;
  const still = useReducedMotion();
  const angle = useSharedValue(0);
  const arm = useSharedValue(playing ? 1 : 0);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (still) return;
    const from = angle.get() % 360;
    if (playing) {
      angle.set(from);
      angle.set(
        withRepeat(withTiming(from + 360, { duration: motion.turn, easing: Easing.linear }), -1),
      );
    } else {
      // A real platter needs a moment to stop.
      angle.set(withTiming(from + 50, { duration: 900, easing: Easing.out(Easing.quad) }));
    }
  }, [playing, still, angle]);

  useEffect(() => {
    arm.set(withTiming(playing ? 1 : 0, { duration: motion.reveal }));
  }, [playing, arm]);

  useEffect(() => {
    if (revealedYear === undefined || still) return;
    pop.set(0.6);
    pop.set(withTiming(1, { duration: motion.reveal, easing: Easing.out(Easing.back(2.5)) }));
  }, [revealedYear, still, pop]);

  const spinning = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));
  const popping = useAnimatedStyle(() => ({ transform: [{ scale: pop.get() }] }));
  const swinging = useAnimatedStyle(() => ({
    transform: [{ rotate: `${(1 - arm.get()) * -24}deg` }],
  }));

  const hidden = revealedYear === undefined;
  const theme = hidden ? null : decadeTheme(revealedYear);
  const labelSide = (size * LABEL * 2) / 100;
  const box = { width: size, height: size };

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        (playing ? 'Record playing' : 'Record paused') + (hidden ? '' : `, from ${revealedYear}`)
      }
      style={[box, style]}
    >
      <Animated.View style={[styles.layer, box, spinning]}>
        <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
          <Circle cx={50} cy={50} r={50} fill="#050404" />
          <Circle cx={50} cy={50} r={49.2} stroke="#4B433D" strokeWidth={0.5} fill="none" />
          {GROOVES.map((radius, index) => (
            <Circle
              key={radius}
              cx={50}
              cy={50}
              r={radius}
              stroke={index % 3 === 0 ? '#3A332E' : '#221D1A'}
              strokeWidth={0.45}
              fill="none"
            />
          ))}
          {/* Small scratches, so the turning is visible on the black part too. */}
          <Path
            d="M50 9.5A40.5 40.5 0 0 1 69 14M88 57A39 39 0 0 1 84 69M24 74.5A35.6 35.6 0 0 1 17 63"
            stroke="#8B7F74"
            strokeWidth={0.6}
            fill="none"
          />
        </Svg>
        <Animated.View style={[styles.layer, styles.centre, box, popping]}>
          <Svg width={size} height={size} viewBox="0 0 100 100" style={styles.layer} aria-hidden>
            <Circle cx={50} cy={50} r={LABEL} fill={theme?.base ?? colours.signal} />
            {theme ? (
              <Path d="M30 50a20 20 0 0 0 40 0z" fill={theme.accent} />
            ) : (
              <G stroke={colours.signalEdge} strokeWidth={0.6} fill="none">
                <Circle cx={50} cy={50} r={LABEL - 1.4} />
                <Path d="M33.5 50h4M62.5 50h4" strokeWidth={1.4} />
              </G>
            )}
          </Svg>
          <View style={[styles.label, { width: labelSide, height: labelSide }]}>
            <AppText
              heading={false}
              allowFontScaling={false}
              style={[
                typeScale.hero,
                hidden
                  ? { fontSize: labelSide * 0.66, lineHeight: labelSide * 0.78 }
                  : { fontSize: labelSide * 0.26, lineHeight: labelSide * 0.44, letterSpacing: 0 },
                { color: theme?.ink ?? colours.ink },
                !hidden && { marginBottom: labelSide * 0.46 },
              ]}
            >
              {hidden ? '?' : revealedYear}
            </AppText>
          </View>
          {!hidden && (
            <Svg width={size} height={size} viewBox="0 0 100 100" style={styles.layer} aria-hidden>
              <Circle cx={50} cy={50} r={1.7} fill="#050404" />
            </Svg>
          )}
        </Animated.View>
      </Animated.View>

      {/* The light stays where it is while the record turns below it. */}
      <Svg width={size} height={size} viewBox="0 0 100 100" style={styles.layer} aria-hidden>
        <Defs>
          <LinearGradient id={light} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#FFF3DF" stopOpacity={0} />
            <Stop offset="0.5" stopColor="#FFF3DF" stopOpacity={0.26} />
            <Stop offset="1" stopColor="#FFF3DF" stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {[-38, 142].map((rotation) => (
          <G key={rotation} transform={`rotate(${rotation} 50 50)`}>
            <Path
              d="M43.5 31.1L35 3.4A49 49 0 0 1 65 3.4L56.5 31.1A20 20 0 0 0 43.5 31.1Z"
              fill={`url(#${light})`}
            />
          </G>
        ))}
      </Svg>

      {tonearm && (
        <Animated.View
          style={[styles.layer, box, { transformOrigin: [size * 0.94, size * 0.08, 0] }, swinging]}
        >
          <Svg width={size} height={size} viewBox="0 0 100 100" aria-hidden>
            <Circle cx={94} cy={8} r={6} fill="#352D27" />
            <Path
              d="M94 8L92.5 47L82 63.5"
              stroke="#0A0807"
              strokeOpacity={0.45}
              strokeWidth={2.6}
              fill="none"
              transform="translate(1.2 1.6)"
            />
            <Path d="M94 8L92.5 47L82 63.5" stroke="#E9DFD0" strokeWidth={1.7} fill="none" />
            <Circle cx={94} cy={8} r={3} fill="#BDAE9D" />
            <G transform="rotate(32.5 82 63.5)">
              <Rect x={79.6} y={61} width={4.8} height={9} rx={0.8} fill={colours.signal} />
              <Line
                x1={80.6}
                x2={83.4}
                y1={67.5}
                y2={67.5}
                stroke={colours.ink}
                strokeWidth={0.7}
              />
            </G>
          </Svg>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  label: { alignItems: 'center', justifyContent: 'center' },
});
