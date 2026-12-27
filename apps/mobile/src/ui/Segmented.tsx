import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { colours, HIT, motion, radii, space } from '../theme';
import { AppText } from './AppText';
import { haptics } from './haptics';
import { onSpace } from './spaceKey';

type Props<Value extends string | number> = {
  /** What is being chosen, for screen readers. */
  label: string;
  options: readonly { readonly value: Value; readonly label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  disabled?: boolean;
};

/** Two to four short options, of which one is always chosen. */
export function Segmented<Value extends string | number>({
  label,
  options,
  value,
  onChange,
  disabled = false,
}: Props<Value>) {
  const [width, setWidth] = useState(0);
  const segment = (width - 2 * PAD) / options.length;
  const index = options.findIndex((option) => option.value === value);
  const x = useSharedValue(0);
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));

  useEffect(() => {
    if (width > 0) x.set(withTiming(index * segment, { duration: motion.quick }));
  }, [index, segment, width, x]);

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.track}
    >
      {width > 0 && index >= 0 && (
        <Animated.View
          style={[
            styles.thumb,
            { width: segment },
            disabled && { backgroundColor: colours.high },
            sliding,
          ]}
        />
      )}
      {options.map((option) => {
        const selected = option.value === value;
        const choose = () => {
          if (selected || disabled) return;
          haptics.select();
          onChange(option.value);
        };
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            aria-checked={selected}
            aria-disabled={disabled}
            disabled={disabled}
            onPress={choose}
            onKeyDown={onSpace(choose)}
            style={({ pressed }) => [styles.segment, pressed && !selected && styles.pressed]}
          >
            <AppText
              variant="label"
              align="center"
              tone={disabled ? 'muted' : selected ? 'ink' : 'default'}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const PAD = 4;

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: PAD,
    backgroundColor: colours.raised,
    borderRadius: radii.control,
  },
  thumb: {
    position: 'absolute',
    left: PAD,
    top: PAD,
    bottom: PAD,
    backgroundColor: colours.paper,
    borderRadius: radii.control - 2,
  },
  segment: {
    flex: 1,
    minHeight: HIT,
    paddingHorizontal: space.xxs,
    paddingVertical: space.xs,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.6 },
});
