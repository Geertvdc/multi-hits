import { useEffect, type ReactNode } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { motion } from '../theme';

type Props = {
  children: ReactNode;
  /** Until then it takes up its place, unseen and unheard. */
  shown?: boolean;
  /** `rise` for lists, `stamp` for something that lands, `side` for a strip that is pulled in. */
  way?: 'rise' | 'stamp' | 'side';
  /** Also comes in when it is there from the start, after this many milliseconds. */
  after?: number;
  style?: StyleProp<ViewStyle>;
};

/** Lets something come in at its moment, without moving what is around it. */
export function Entrance({ children, shown = true, way = 'rise', after, style }: Props) {
  const here = useSharedValue(shown && after === undefined ? 1 : 0);
  const entering = useAnimatedStyle(() => {
    const away = 1 - here.get();
    return {
      opacity: Math.min(1, here.get() * 2),
      transform:
        way === 'rise'
          ? [{ translateY: away * 14 }]
          : way === 'stamp'
            ? [{ scale: 1 + away * 0.35 }, { rotate: `${away * -5}deg` }]
            : [{ translateX: away * -260 }],
    };
  });

  useEffect(() => {
    if (!shown) return;
    here.set(
      withDelay(
        after ?? 0,
        withTiming(1, {
          duration: way === 'rise' ? motion.quick : motion.move,
          easing: way === 'rise' ? Easing.out(Easing.cubic) : Easing.out(Easing.back(1.5)),
        }),
      ),
    );
  }, [shown, after, way, here]);

  return (
    <Animated.View
      aria-hidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={[style, entering]}
    >
      {children}
    </Animated.View>
  );
}
