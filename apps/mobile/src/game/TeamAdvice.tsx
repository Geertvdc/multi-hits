import { PlayerBadge, AppText } from '../ui';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { type Game, listNames } from './game';

/** Teammates who would rather not bet. Advice about a gap is shown at the gap itself. */
export function NoBetAdvice({ game }: { game: Game }) {
  const { advice, identity, isYou, nameOf } = game;
  const against = advice.filter(({ answer }) => answer === null).map(({ playerId }) => playerId);
  if (against.length === 0) return null;
  const names = listNames(against.map((id) => (isYou(id) ? 'you' : nameOf(id))));
  return (
    <View style={styles.advice}>
      {against.map((id) => (
        <PlayerBadge key={id} {...identity(id)} size="s" />
      ))}
      <AppText variant="small" tone="muted" style={styles.text}>
        No bet, if it’s up to {names}.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  advice: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  text: { flexShrink: 1 },
});
