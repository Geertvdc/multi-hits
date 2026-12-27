/**
 * Import this first in every test that renders shared components. Jest has no native code, so
 * gestures do nothing and animations jump straight to their end.
 */
import 'react-native-gesture-handler/jestSetup';

jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual('react-native-gesture-handler'),
  GestureDetector: ({ children }: { children: unknown }) => children,
  usePanGesture: () => null,
}));

jest.mock('react-native-worklets', () => jest.requireActual('react-native-worklets/src/mock'));

jest.mock('react-native-reanimated', () => {
  const { useState } = jest.requireActual('react');
  const { Text, View } = jest.requireActual('react-native');
  const { Easing } = jest.requireActual('react-native-reanimated/src/Easing');

  const sharedValue = (initial: unknown) => {
    let value = initial;
    return {
      get: () => value,
      set: (next: unknown) => {
        value = next;
      },
    };
  };
  const toEnd = (end: unknown, _options?: unknown, callback?: (finished: boolean) => void) => {
    callback?.(true);
    return end;
  };

  return {
    __esModule: true,
    default: { View, Text, createAnimatedComponent: (component: unknown) => component },
    Easing,
    cancelAnimation: () => undefined,
    useAnimatedReaction: () => undefined,
    useAnimatedStyle: (style: () => object) => style(),
    useReducedMotion: () => false,
    useSharedValue: (initial: unknown) => useState(() => sharedValue(initial))[0],
    withDelay: (_delay: number, animation: unknown) => animation,
    withRepeat: (animation: unknown) => animation,
    withTiming: toEnd,
  };
});
