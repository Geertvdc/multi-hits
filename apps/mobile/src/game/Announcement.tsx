import { useEffect } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, Text } from 'react-native';

/** Reads a text aloud to people who use a screen reader, each time it changes. Shows nothing. */
export function Announcement({ text }: { text: string }) {
  useEffect(() => {
    if (Platform.OS !== 'web' && text !== '') AccessibilityInfo.announceForAccessibility(text);
  }, [text]);

  // Browsers only announce changes inside a live region.
  if (Platform.OS !== 'web') return null;
  return (
    <Text accessibilityLiveRegion="polite" style={styles.hidden}>
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  hidden: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 },
});
