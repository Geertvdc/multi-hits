import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppSettingsProvider } from '../settings';
import { colours } from '../theme';
import { useAppFonts } from '../theme/useAppFonts';
import { installWebStyles } from '../theme/webStyles';
import { ToastProvider } from '../ui';

// Keep the splash screen until the lettering is there, so it never jumps.
void SplashScreen.preventAutoHideAsync();
installWebStyles();

export default function RootLayout() {
  const ready = useAppFonts();

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colours.background }}>
      <SafeAreaProvider>
        <AppSettingsProvider>
          <ToastProvider>
            <StatusBar style="light" />
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colours.background },
              }}
            />
          </ToastProvider>
        </AppSettingsProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
