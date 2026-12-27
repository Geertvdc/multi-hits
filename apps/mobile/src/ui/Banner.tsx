import { Pressable, StyleSheet, View } from 'react-native';

import { colours, fonts, HIT, radii, space } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

const tones = {
  info: { fill: colours.paper, icon: 'info' },
  warning: { fill: colours.warning, icon: 'warning' },
  error: { fill: colours.bad, icon: 'warning' },
} as const satisfies Record<string, { fill: string; icon: IconName }>;

type Props = {
  tone?: keyof typeof tones;
  title: string;
  message?: string;
  action?: { label: string; onPress: () => void };
};

/** Something about the game that stays until it is solved, with the way forward. */
export function Banner({ tone = 'info', title, message, action }: Props) {
  const { fill, icon } = tones[tone];
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={tone === 'error' ? 'assertive' : 'polite'}
      style={[styles.banner, { backgroundColor: fill }]}
    >
      <Icon name={icon} size={26} colour={colours.ink} />
      <View style={styles.text}>
        <AppText variant="strong" tone="ink">
          {title}
        </AppText>
        {message !== undefined && (
          <AppText variant="label" tone="ink" style={styles.message}>
            {message}
          </AppText>
        )}
        {action && (
          <Pressable
            accessibilityRole="button"
            onPress={action.onPress}
            style={({ pressed }) => [styles.action, pressed && styles.pressed]}
          >
            <AppText variant="strong" tone="ink" style={styles.actionText}>
              {action.label}
            </AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    gap: space.s,
    padding: space.m,
    borderRadius: radii.sleeve,
  },
  text: { flex: 1 },
  message: { fontFamily: fonts.semibold },
  action: { alignSelf: 'flex-start', minHeight: HIT, justifyContent: 'center' },
  actionText: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.6 },
});
