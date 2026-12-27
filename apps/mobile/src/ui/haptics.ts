import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

let enabled = true;

/** For the settings screen. */
export function setHapticsEnabled(value: boolean): void {
  enabled = value;
}

function run(effect: () => Promise<void>): void {
  // Not every phone can vibrate, and a missing buzz is never worth an error.
  if (enabled && Platform.OS !== 'web') effect().catch(() => undefined);
}

export const haptics = {
  press: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  thud: () => run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy)),
  select: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  error: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
