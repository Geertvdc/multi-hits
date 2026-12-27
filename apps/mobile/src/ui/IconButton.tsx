import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { colours, HIT, radii } from '../theme';
import { Icon, type IconName } from './Icon';
import { Tactile } from './Tactile';

type Props = {
  icon: IconName;
  /** Read aloud, because the icon has no text. */
  label: string;
  onPress: () => void;
  /** `solid` for game controls, `plain` for navigation. */
  variant?: 'solid' | 'plain';
  size?: number;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({
  icon,
  label,
  onPress,
  variant = 'solid',
  size = HIT,
  disabled = false,
  style,
}: Props) {
  const side = Math.max(HIT, size);
  const solid = variant === 'solid';
  return (
    <Tactile
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      depth={solid ? 3 : 1}
      edge={solid && !disabled ? '#0A0807' : undefined}
      style={style}
      faceStyle={[
        styles.face,
        { width: side, height: side },
        solid && { backgroundColor: disabled ? colours.raised : colours.high },
      ]}
    >
      <Icon
        name={icon}
        size={Math.round(side * 0.48)}
        colour={disabled ? colours.control : colours.text}
      />
    </Tactile>
  );
}

const styles = StyleSheet.create({
  face: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.control },
});
