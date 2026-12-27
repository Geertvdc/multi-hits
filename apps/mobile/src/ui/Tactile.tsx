import type { ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motion, radii } from '../theme';
import { haptics } from './haptics';
import { onSpace } from './spaceKey';

type Props = Omit<PressableProps, 'style' | 'children' | 'onPressIn' | 'onPressOut'> & {
  children: ReactNode;
  /** Colour of the side that shows below the face. Without it, the face only moves. */
  edge?: string;
  /** How far the face travels when pressed. */
  depth?: number;
  haptic?: keyof typeof haptics | 'none';
  /** Outer layout. */
  style?: StyleProp<ViewStyle>;
  /** The part that moves. */
  faceStyle?: StyleProp<ViewStyle>;
};

/** A key on a jukebox: the face sits on a solid edge and clicks down into it. */
export function Tactile({
  children,
  edge,
  depth = 4,
  haptic = 'press',
  style,
  faceStyle,
  onPress,
  disabled,
  ...rest
}: Props) {
  const down = useSharedValue(0);
  const moving = useAnimatedStyle(() => ({ transform: [{ translateY: down.get() * depth }] }));
  const press = (event?: GestureResponderEvent) => {
    if (haptic !== 'none') haptics[haptic]();
    // Only the space bar has no event to pass on, and nobody here reads it.
    onPress?.(event as GestureResponderEvent);
  };
  const isChoice = rest.accessibilityRole === 'checkbox' || rest.accessibilityRole === 'radio';
  const radius = StyleSheet.flatten(faceStyle)?.borderRadius ?? radii.control;

  return (
    <Pressable
      {...rest}
      disabled={disabled}
      aria-disabled={disabled ?? undefined}
      onPressIn={() => down.set(withTiming(1, { duration: motion.press }))}
      onPressOut={() => down.set(withTiming(0, { duration: motion.release }))}
      onPress={press}
      onKeyDown={isChoice && !disabled ? onSpace(() => press()) : undefined}
      style={[{ paddingBottom: depth }, style]}
    >
      {edge !== undefined && (
        <Animated.View
          style={[styles.edge, { top: depth, backgroundColor: edge, borderRadius: radius }]}
        />
      )}
      <Animated.View style={[faceStyle, moving]}>{children}</Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
