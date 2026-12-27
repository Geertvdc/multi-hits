import { StyleSheet, View } from 'react-native';

import { colours, playerColours, radii, space } from '../theme';
import { AppText } from './AppText';
import { Icon } from './Icon';
import { describePlayer, PlayerBadge, type PlayerIdentity } from './PlayerBadge';
import { Tactile } from './Tactile';
import { TokenPips } from './TokenPips';

type Props = PlayerIdentity & {
  score?: number;
  /** What the score counts, such as "songs" or "points". */
  scoreUnit?: string;
  /** Won this round. */
  gained?: number;
  tokens?: number;
  /** Leave out when nobody has to answer now. */
  answered?: boolean;
  /** It is this player's turn. */
  active?: boolean;
  host?: boolean;
  jukebox?: boolean;
  offline?: boolean;
  you?: boolean;
  /** Less high, to fit more players on a screen. */
  dense?: boolean;
  onPress?: () => void;
  accessibilityHint?: string;
};

/** One player in a lobby, score list or answer list. */
export function PlayerRow({
  score,
  scoreUnit = 'points',
  gained,
  tokens,
  answered,
  active = false,
  dense = false,
  onPress,
  accessibilityHint,
  ...player
}: Props) {
  const label = [
    describePlayer(player),
    active && 'plays now',
    score !== undefined && `${score} ${scoreUnit}`,
    gained !== undefined && gained > 0 && `${gained} more`,
    tokens !== undefined && `${tokens} ${tokens === 1 ? 'token' : 'tokens'}`,
    answered !== undefined && (answered ? 'has answered' : 'still thinking'),
  ]
    .filter((part) => part !== false)
    .join(', ');

  const content = (
    <>
      {active && (
        <View style={[styles.turn, { backgroundColor: playerColours[player.colour].fill }]} />
      )}
      <View style={styles.badge}>
        <PlayerBadge {...player} showName />
      </View>
      {tokens !== undefined && <TokenPips count={tokens} />}
      {answered !== undefined &&
        (answered ? (
          <Icon name="check" colour={colours.good} />
        ) : (
          <AppText variant="small" tone="muted">
            Thinking
          </AppText>
        ))}
      {gained !== undefined && gained > 0 && (
        <AppText variant="heading" heading={false} tone="good">
          +{gained}
        </AppText>
      )}
      {score !== undefined && (
        <AppText variant="title" heading={false} align="right" style={styles.score}>
          {score}
        </AppText>
      )}
    </>
  );
  const row = [styles.row, dense && styles.dense, active && styles.active];

  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} role="group" style={row}>
        {content}
      </View>
    );
  }
  return (
    <Tactile
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      depth={2}
      faceStyle={row}
    >
      {content}
    </Tactile>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 64,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colours.line,
  },
  dense: { minHeight: 48, paddingVertical: 1 },
  active: {
    backgroundColor: colours.raised,
    paddingHorizontal: space.m,
    borderRadius: radii.sleeve,
    borderBottomWidth: 0,
  },
  turn: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  badge: { flex: 1, minWidth: 0 },
  score: { minWidth: 34 },
});
