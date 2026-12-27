import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { colours, motion } from '../theme';
import { Icon } from './Icon';

type Props = {
  size?: number;
  colour?: string;
  /** Leave out when text next to it already says what is loading. */
  label?: string;
};

/** A small turning record. Stands still with reduced motion. */
export function Spinner({ size = 28, colour = colours.text, label }: Props) {
  const angle = useSharedValue(0);
  const turning = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));

  useEffect(() => {
    angle.set(
      withRepeat(withTiming(360, { duration: motion.turn / 2, easing: Easing.linear }), -1),
    );
  }, [angle]);

  return (
    <Animated.View style={[{ width: size, height: size }, turning]}>
      <Icon name="record" size={size} colour={colour} label={label} />
    </Animated.View>
  );
}
