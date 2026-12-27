import { StyleSheet } from 'react-native';

import { colours, HIT, radii, space } from '../theme';
import { AppText } from './AppText';
import { Tactile } from './Tactile';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  /** Read aloud instead of the label, such as "1980s" for "80s". */
  accessibilityLabel?: string;
  /** Colours when selected, such as a decade's `base` and `ink`. */
  fill?: string;
  ink?: string;
  disabled?: boolean;
};

/** An on or off choice. Selected chips are filled and stand up; others lie flat. */
export function Chip({
  label,
  selected,
  onPress,
  accessibilityLabel = label,
  fill = colours.paper,
  ink = colours.ink,
  disabled = false,
}: Props) {
  return (
    <Tactile
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      aria-checked={selected}
      disabled={disabled}
      onPress={onPress}
      haptic="select"
      depth={3}
      edge={selected ? colours.high : undefined}
      faceStyle={[
        styles.face,
        selected
          ? { backgroundColor: fill, borderColor: fill }
          : { borderColor: disabled ? colours.line : colours.control },
      ]}
    >
      <AppText
        variant="label"
        style={[
          styles.text,
          { color: selected ? ink : disabled ? colours.textMuted : colours.text },
        ]}
      >
        {label}
      </AppText>
    </Tactile>
  );
}

const styles = StyleSheet.create({
  face: {
    minWidth: 56,
    minHeight: HIT,
    paddingHorizontal: space.m,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.control,
    borderWidth: 2,
  },
  text: { fontSize: 16 },
});
