/** Only for tests. */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};

/** What the root layout puts around every screen. */
export const Phone = ({ children }: { children: ReactNode }) => (
  <GestureHandlerRootView>
    <SafeAreaProvider initialMetrics={METRICS}>{children}</SafeAreaProvider>
  </GestureHandlerRootView>
);

/** Taps the screen while the answer is coming, and waits until its buttons work. */
export async function skipReveal(): Promise<void> {
  const cover = () => screen.queryByTestId('skip-reveal', { includeHiddenElements: true });
  await fireEvent.press(cover()!);
  await waitFor(() => expect(cover()).toBeNull());
}
