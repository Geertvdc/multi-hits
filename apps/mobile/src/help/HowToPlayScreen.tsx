import type { Mode } from '@multi-hits/game';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PageHeader } from '../home/PageHeader';
import { colours, radii, space } from '../theme';
import { ModePicker } from '../game/ModePicker';
import { AppText, Icon, Screen } from '../ui';
import { guides } from './guides';

const MODES = Object.keys(guides) as Mode[];

/** Each mode in two or three cards. `mode` is the one that is open first. */
export function HowToPlayScreen({ mode: first = 'timeline' }: { mode?: Mode }) {
  const [mode, setMode] = useState<Mode>(first);
  const { players, steps, winning } = guides[mode];
  return (
    <Screen
      header={
        <View style={styles.header}>
          <PageHeader title="How to play" />
          <ModePicker modes={MODES} value={mode} onChange={setMode} />
        </View>
      }
    >
      <AppText variant="label" tone="muted">
        {players}
      </AppText>
      {steps.map(({ title, text, picture }, index) => (
        <View key={`${mode}${index}`} style={styles.card}>
          {picture}
          <View style={styles.text}>
            <AppText variant="heading">
              {index + 1}. {title}
            </AppText>
            <AppText>{text}</AppText>
          </View>
        </View>
      ))}
      <View style={styles.winning}>
        <Icon name="crown" size={26} colour={colours.signal} />
        <AppText variant="strong" style={styles.flex}>
          {winning}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { gap: space.xs, paddingBottom: space.xs },
  card: { borderRadius: radii.control, backgroundColor: colours.raised },
  text: { gap: space.xs, padding: space.m },
  winning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingVertical: space.s,
  },
});
