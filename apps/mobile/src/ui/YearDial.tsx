import { memo, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { G, Line, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { colours, decadeTheme, HIT, motion, radii, space, typeScale } from '../theme';
import { adjustable } from './adjustable';
import { AppText } from './AppText';
import { haptics } from './haptics';
import { Tactile } from './Tactile';
import { clampYear, offsetOfYear, parseYear, yearAtOffset, YEAR_WIDTH } from './yearDialMath';

type Props = {
  value: number;
  onChange: (year: number) => void;
  min?: number;
  max?: number;
  label?: string;
  disabled?: boolean;
  /** Shows the year in grey: it is only where the dial starts, not a choice. */
  untouched?: boolean;
  /** Less high, for short phones. */
  low?: boolean;
};

const TAPE_HEIGHT = 100;
const LOW_TAPE_HEIGHT = 68;
const STEPS = [-10, -1, 1, 10] as const;

/** A radio tuner for years: drag the tape, use the keys, or tap the year to type it. */
export function YearDial({
  value,
  onChange,
  min = 1950,
  max = new Date().getFullYear(),
  label = 'Year',
  disabled = false,
  untouched = false,
  low = false,
}: Props) {
  const [draft, setDraft] = useState<string | null>(null);
  const change = (by: number) => {
    const next = clampYear(value + by, min, max);
    if (!disabled && next !== value) onChange(next);
  };

  return (
    <View style={[styles.dial, low && styles.lowDial, disabled && styles.disabled]}>
      <TextInput
        accessibilityLabel={`${label}, type a year from ${min} to ${max}`}
        value={draft ?? String(value)}
        editable={!disabled}
        inputMode="numeric"
        maxLength={4}
        selectTextOnFocus
        returnKeyType="done"
        maxFontSizeMultiplier={1.1}
        selectionColor={colours.high}
        onFocus={() => setDraft(String(value))}
        onBlur={() => setDraft(null)}
        onChangeText={(text) => {
          const digits = text.replace(/\D/g, '');
          setDraft(digits);
          const year = parseYear(digits, min, max);
          // Also the year it already shows: typing it makes it a choice.
          if (year !== null && (untouched || year !== value)) onChange(year);
        }}
        style={[
          styles.year,
          low && styles.lowYear,
          { color: untouched ? colours.control : decadeTheme(value).onDark },
        ]}
      />

      <Tape
        value={value}
        min={min}
        max={max}
        height={low ? LOW_TAPE_HEIGHT : TAPE_HEIGHT}
        disabled={disabled}
        onChange={onChange}
        slider={adjustable({
          label,
          value,
          min,
          max,
          text: untouched ? 'Not set yet' : String(value),
          step: 1,
          bigStep: 10,
          change,
          disabled,
        })}
      />

      <View style={styles.keys}>
        {STEPS.map((by) => (
          <Tactile
            key={by}
            accessibilityRole="button"
            accessibilityLabel={`${Math.abs(by)} ${Math.abs(by) === 1 ? 'year' : 'years'} ${by < 0 ? 'earlier' : 'later'}`}
            disabled={disabled || (by < 0 ? value <= min : value >= max)}
            haptic="select"
            onPress={() => change(by)}
            edge="#0A0807"
            style={styles.key}
            faceStyle={styles.keyFace}
          >
            <AppText variant="heading" heading={false}>
              {by < 0 ? '−' : '+'}
              {Math.abs(by)}
            </AppText>
          </Tactile>
        ))}
      </View>
    </View>
  );
}

type TapeProps = Required<Omit<Props, 'label' | 'untouched' | 'low'>> & {
  height: number;
  slider: ReturnType<typeof adjustable>;
};

function Tape({ value, min, max, height, disabled, onChange, slider }: TapeProps) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(offsetOfYear(value, min));
  const start = useSharedValue(0);
  /** The finger, or the tape rolling out after it, decides the year instead of `value`. */
  const held = useSharedValue(false);

  const dragged = useSharedValue(false);

  const report = (year: number) => {
    if (year === value) return;
    haptics.select();
    onChange(year);
  };

  useAnimatedReaction(
    () => yearAtOffset(x.get(), min, max),
    (year, previous) => {
      if (held.get() && previous !== null && year !== previous) scheduleOnRN(report, year);
    },
  );

  useEffect(() => {
    if (held.get()) return;
    x.set(withTiming(offsetOfYear(value, min), { duration: motion.quick }));
  }, [value, min, x, held]);

  const settle = (velocity: number) => {
    'worklet';
    const target = offsetOfYear(yearAtOffset(x.get() + velocity * 0.28, min, max), min);
    const duration = Math.min(900, 180 + Math.abs(target - x.get()) * 1.6);
    x.set(
      withTiming(target, { duration, easing: Easing.out(Easing.cubic) }, (finished) => {
        if (finished) held.set(false);
      }),
    );
  };

  const pan = usePanGesture({
    enabled: !disabled,
    activeOffsetX: [-6, 6],
    failOffsetY: [-14, 14],
    onBegin: () => {
      'worklet';
      cancelAnimation(x);
      held.set(true);
      dragged.set(false);
    },
    onActivate: () => {
      'worklet';
      start.set(x.get());
      dragged.set(true);
    },
    onUpdate: (event) => {
      'worklet';
      const next = start.get() + event.translationX;
      const end = offsetOfYear(max, min);
      // Past the ends the tape gives a little, like a tape at the end of its reel.
      x.set(next > 0 ? next * 0.2 : next < end ? end + (next - end) * 0.2 : next);
    },
    onDeactivate: (event) => {
      'worklet';
      settle(event.velocityX);
    },
    onFinalize: () => {
      'worklet';
      // A touch that never became a drag, such as a tap or a vertical scroll.
      if (!dragged.get()) settle(0);
    },
  });

  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  return (
    <GestureDetector gesture={pan}>
      <View
        {...slider}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.window, { height }]}
      >
        <Animated.View style={[styles.tape, { left: width / 2 }, sliding]}>
          <TapePrint min={min} max={max} height={height} />
        </Animated.View>
        <Svg width={24} height={52} style={[styles.needle, { left: width / 2 - 12 }]}>
          <Path
            d="M12 2L22 20H15V54H9V20H2Z"
            fill={colours.paper}
            stroke={colours.ink}
            strokeWidth={2.5}
          />
        </Svg>
      </View>
    </GestureDetector>
  );
}

/** Every decade in its own colour, with a mark for every year. */
const TapePrint = memo(function TapePrint({
  min,
  max,
  height,
}: {
  min: number;
  max: number;
  height: number;
}) {
  const blocks = [];
  for (let from = min; from <= max; from = (Math.floor(from / 10) + 1) * 10) {
    const to = Math.min(max, Math.floor(from / 10) * 10 + 9);
    blocks.push({ from, years: to - from + 1 });
  }
  return (
    // Half a year to the left, so the needle points at the middle of a year.
    <View style={[styles.print, { height, marginLeft: -YEAR_WIDTH / 2 }]}>
      {blocks.map(({ from, years }) => {
        const theme = decadeTheme(from);
        const width = years * YEAR_WIDTH;
        return (
          <View key={from} style={[styles.block, { width, height, backgroundColor: theme.base }]}>
            <AppText
              heading={false}
              allowFontScaling={false}
              numberOfLines={1}
              style={[typeScale.title, styles.decade, { color: theme.ink }]}
            >
              {years > 5 ? from : ''}
            </AppText>
            <Svg width={width} height={34} style={styles.marks}>
              <G stroke={theme.ink}>
                {Array.from({ length: years }, (_, index) => {
                  const last = (from + index) % 10;
                  const at = (index + 0.5) * YEAR_WIDTH;
                  return (
                    <Line
                      key={index}
                      x1={at}
                      x2={at}
                      y1={last === 0 ? 4 : last === 5 ? 12 : 20}
                      y2={34}
                      strokeWidth={last === 0 ? 4 : 2}
                    />
                  );
                })}
              </G>
            </Svg>
          </View>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  dial: { gap: space.s },
  disabled: { opacity: 0.5 },
  year: {
    ...typeScale.hero,
    fontSize: 96,
    lineHeight: 104,
    letterSpacing: -4,
    height: 104,
    padding: 0,
    textAlign: 'center',
    width: '100%',
  },
  lowDial: { gap: space.xs },
  lowYear: { fontSize: 60, lineHeight: 62, height: 62, letterSpacing: -2.5 },
  window: {
    overflow: 'hidden',
    backgroundColor: colours.raised,
    borderRadius: radii.sleeve,
    cursor: 'pointer',
  },
  tape: { position: 'absolute', top: 0, bottom: 0 },
  print: { flexDirection: 'row' },
  block: { overflow: 'hidden' },
  decade: { paddingLeft: space.xs, paddingTop: space.xxs },
  marks: { position: 'absolute', left: 0, bottom: 0 },
  needle: { position: 'absolute', bottom: 0 },
  keys: { flexDirection: 'row', gap: space.xs },
  key: { flex: 1 },
  keyFace: {
    minHeight: HIT + 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colours.high,
    borderRadius: radii.control,
  },
});
