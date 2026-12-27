import { StyleSheet, View } from 'react-native';

import { colours, fonts, playerColours, radii, space, type PlayerColourName } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { initials } from './initials';

const sizes = { s: 32, m: 44, l: 68 } as const;

export type PlayerIdentity = { name: string; colour: PlayerColourName };

type Props = PlayerIdentity & {
  size?: keyof typeof sizes;
  /** Without a name, the name is still read aloud. */
  showName?: boolean;
  host?: boolean;
  jukebox?: boolean;
  offline?: boolean;
  you?: boolean;
  /** Games won tonight, on a small crown. Zero shows nothing. */
  wins?: number;
};

export function describePlayer({
  name,
  you,
  host,
  jukebox,
  offline,
  wins = 0,
}: Pick<Props, 'name' | 'you' | 'host' | 'jukebox' | 'offline' | 'wins'>): string {
  return [
    name,
    you && 'you',
    host && 'host',
    jukebox && 'plays the music',
    offline && 'offline',
    wins > 0 && `won ${wins} ${wins === 1 ? 'game' : 'games'}`,
  ]
    .filter(Boolean)
    .join(', ');
}

/** A player as the label of a single: always a colour together with initials. */
export function PlayerBadge({
  name,
  colour,
  size = 'm',
  showName = false,
  host = false,
  jukebox = false,
  offline = false,
  you = false,
  wins = 0,
}: Props) {
  const side = sizes[size];
  const { fill, ink } = playerColours[colour];
  const roles: IconName[] = [];
  if (host) roles.push('crown');
  if (jukebox) roles.push('speaker');
  const roleSide = Math.round(side * 0.4);
  const overhang = -Math.round(side * 0.16) * Math.max(1, roles.length);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={describePlayer({ name, you, host, jukebox, offline, wins })}
      style={styles.badge}
    >
      <View style={{ width: side, height: side }}>
        <View
          style={[
            styles.disc,
            { width: side, height: side },
            offline ? styles.offline : { backgroundColor: fill },
          ]}
        >
          <AppText
            allowFontScaling={false}
            style={{
              fontFamily: fonts.display,
              fontSize: side * 0.37,
              lineHeight: side * 0.5,
              letterSpacing: -0.3,
              color: offline ? colours.textMuted : ink,
            }}
          >
            {initials(name)}
          </AppText>
        </View>
        {!showName && size !== 's' && wins > 0 && (
          <View style={styles.wins}>
            <Icon name="crown" size={13} colour={colours.ink} />
            <AppText allowFontScaling={false} style={styles.winCount}>
              {wins}
            </AppText>
          </View>
        )}
        {!showName && size !== 's' && (
          <View style={[styles.corner, { right: overhang }]}>
            {roles.map((role) => (
              <View key={role} style={[styles.role, { width: roleSide, height: roleSide }]}>
                <Icon name={role} size={roleSide * 0.68} colour={colours.ink} />
              </View>
            ))}
          </View>
        )}
      </View>
      {showName && (
        <View style={styles.name}>
          <View style={styles.line}>
            <AppText variant="strong" numberOfLines={1} style={styles.shrink}>
              {name}
            </AppText>
            {roles.map((role) => (
              <Icon key={role} name={role} size={18} colour={colours.signal} />
            ))}
          </View>
          {(offline || you) && (
            <AppText variant="small" tone="muted">
              {offline ? 'Offline' : 'You'}
            </AppText>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { flexDirection: 'row', alignItems: 'center', gap: space.s, flexShrink: 1 },
  disc: { borderRadius: radii.disc, alignItems: 'center', justifyContent: 'center' },
  offline: { borderWidth: 2, borderStyle: 'dashed', borderColor: colours.control },
  corner: { position: 'absolute', bottom: -6, flexDirection: 'row', gap: 1 },
  role: {
    borderRadius: radii.disc,
    backgroundColor: colours.paper,
    borderWidth: 1.5,
    borderColor: colours.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wins: {
    position: 'absolute',
    top: -6,
    right: -14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 24,
    paddingHorizontal: 6,
    borderRadius: radii.control,
    backgroundColor: colours.signal,
    borderWidth: 1.5,
    borderColor: colours.background,
  },
  winCount: { fontFamily: fonts.display, fontSize: 13, lineHeight: 18, color: colours.ink },
  name: { flexShrink: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs - 2 },
  shrink: { flexShrink: 1 },
});
