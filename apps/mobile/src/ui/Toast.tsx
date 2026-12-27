import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colours, CONTENT_WIDTH, motion, radii, space } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

const tones = {
  info: { icon: 'record', fill: colours.paper },
  good: { icon: 'check', fill: colours.good },
  bad: { icon: 'warning', fill: colours.bad },
} as const satisfies Record<string, { icon: IconName; fill: string }>;

export type ToastMessage = { message: string; tone?: keyof typeof tones };

/** The strip itself. Screens normally use `useToast`. */
export function Toast({ message, tone = 'info' }: ToastMessage) {
  const shown = useSharedValue(0);
  const rising = useAnimatedStyle(() => ({
    opacity: shown.get(),
    transform: [{ translateY: (1 - shown.get()) * -24 }],
  }));
  useEffect(() => {
    shown.set(withTiming(1, { duration: motion.quick }));
  }, [shown]);

  const { icon, fill } = tones[tone];
  return (
    <Animated.View style={[styles.toast, { backgroundColor: fill }, rising]}>
      <Icon name={icon} colour={colours.ink} />
      <AppText variant="strong" tone="ink" style={styles.text}>
        {message}
      </AppText>
    </Animated.View>
  );
}

const ToastContext = createContext<(toast: ToastMessage) => void>(() => undefined);

/** Returns a function that shows a short message for a few seconds. */
export const useToast = () => useContext(ToastContext);

/** Sits in the root layout. A new message replaces the previous one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [current, setCurrent] = useState<(ToastMessage & { id: number }) | null>(null);

  const show = useCallback((toast: ToastMessage) => {
    setCurrent((previous) => ({ ...toast, id: (previous?.id ?? 0) + 1 }));
  }, []);

  useEffect(() => {
    if (!current) return;
    // Longer messages stay longer.
    const timer = setTimeout(() => setCurrent(null), 2500 + current.message.length * 50);
    return () => clearTimeout(timer);
  }, [current]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <View accessibilityLiveRegion="polite" style={[styles.place, { top: insets.top + space.s }]}>
        {current && <Toast key={current.id} message={current.message} tone={current.tone} />}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    left: space.m,
    right: space.m,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    maxWidth: CONTENT_WIDTH,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radii.sleeve,
  },
  text: { flexShrink: 1 },
});
