import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colours, HIT, radii, space } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';
import { Spinner } from './Spinner';
import { Tactile } from './Tactile';

const looks = {
  primary: { face: colours.signal, edge: colours.signalEdge, text: colours.ink },
  secondary: { face: colours.high, edge: '#0A0807', text: colours.text },
  quiet: { face: 'transparent', edge: undefined, text: colours.text },
  danger: { face: colours.bad, edge: colours.badEdge, text: colours.ink },
} as const;

export type ButtonProps = {
  label: string;
  onPress: () => void;
  variant?: keyof typeof looks;
  icon?: IconName;
  /** `large` is for the one thing to do on a screen. */
  size?: 'medium' | 'large';
  loading?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  size = 'medium',
  loading = false,
  disabled = false,
  accessibilityHint,
  style,
}: ButtonProps) {
  const look = looks[variant];
  const off = disabled && !loading;
  const text = off ? colours.textMuted : look.text;
  const quiet = variant === 'quiet';

  return (
    <Tactile
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      aria-busy={loading}
      disabled={disabled || loading}
      onPress={onPress}
      depth={quiet ? 2 : size === 'large' ? 6 : 4}
      edge={off ? undefined : look.edge}
      haptic={variant === 'primary' ? 'thud' : 'press'}
      style={style}
      faceStyle={[
        styles.face,
        size === 'large' && styles.large,
        quiet && styles.quiet,
        { backgroundColor: off && !quiet ? colours.raised : look.face },
        off && !quiet && styles.off,
      ]}
    >
      {loading ? (
        <Spinner size={22} colour={text} />
      ) : (
        icon && <Icon name={icon} size={size === 'large' ? 24 : 20} colour={text} />
      )}
      <View style={styles.label}>
        <AppText
          variant="heading"
          heading={false}
          align="center"
          style={[
            size === 'medium' && styles.mediumText,
            quiet && styles.quietText,
            { color: text },
          ]}
        >
          {label}
        </AppText>
      </View>
    </Tactile>
  );
}

const styles = StyleSheet.create({
  face: {
    minHeight: HIT + 4,
    borderRadius: radii.control,
    paddingHorizontal: space.m,
    paddingVertical: space.xs,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  large: { minHeight: 62, paddingHorizontal: space.l },
  quiet: { minHeight: HIT },
  off: { borderWidth: 1, borderColor: colours.line },
  label: { flexShrink: 1 },
  mediumText: { fontSize: 17, lineHeight: 22 },
  quietText: { fontSize: 16, lineHeight: 22, textDecorationLine: 'underline' },
});
