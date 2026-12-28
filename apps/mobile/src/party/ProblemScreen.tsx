import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colours, radii, space } from '../theme';
import { AppText, RecordStage, Screen } from '../ui';
import { BackButton } from './HeaderButton';

type Props = {
  headline: string;
  message: string;
  tips?: readonly string[];
  /** Whether something is still going on, which turns the record. */
  busy?: boolean;
  onBack?: () => void;
  /** Buttons, the most likely one first. */
  children?: ReactNode;
};

/** One clear message with a way forward, for when there is no room to show. */
export function ProblemScreen({
  headline,
  message,
  tips = [],
  busy = false,
  onBack,
  children,
}: Props) {
  return (
    <Screen
      header={onBack && <BackButton onPress={onBack} />}
      footer={children}
      style={styles.content}
    >
      <RecordStage question={headline} playing={busy} />
      <View accessibilityLiveRegion="polite" style={styles.text}>
        <AppText>{message}</AppText>
        {tips.length > 0 && (
          <View style={styles.tips}>
            <AppText variant="heading">Things to check</AppText>
            {tips.map((tip, index) => (
              <View key={tip} style={styles.tip}>
                <View style={styles.number}>
                  <AppText variant="label" tone="ink">
                    {index + 1}
                  </AppText>
                </View>
                <AppText style={styles.tipText}>{tip}</AppText>
              </View>
            ))}
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center' },
  text: { gap: space.l },
  tips: { gap: space.s },
  tip: { flexDirection: 'row', gap: space.s },
  tipText: { flex: 1 },
  number: {
    width: 26,
    height: 26,
    borderRadius: radii.disc,
    backgroundColor: colours.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
