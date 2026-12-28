import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

/** Browsers only offer their share menu on secure pages, so usually not on the home network.
 * On a computer, copying is what people want. */
export const canShare = (): boolean =>
  Platform.OS !== 'web' || ('share' in navigator && navigator.maxTouchPoints > 0);

/** Opens the share menu. Closing it without sharing is fine. */
export async function shareLink(link: string): Promise<void> {
  try {
    await Share.share(Platform.OS === 'ios' ? { url: link } : { message: link });
  } catch {
    // Closed again, or not possible here; the link can still be copied.
  }
}

/** Returns false when the browser does not allow it. */
export async function copyLink(link: string): Promise<boolean> {
  try {
    return await Clipboard.setStringAsync(link);
  } catch {
    return false;
  }
}
