import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { adjustable } from './adjustable';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  /** Turns the number into words for screen readers, such as "7 songs". */
  describe?: (value: number) => string;
  hint?: string;
  disabled?: boolean;
};

export function Stepper({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  describe = String,
  hint,
  disabled = false,
}: Props) {
  const change = (by: number) => {
    const next = Math.min(max, Math.max(min, value + by));
    if (!disabled && next !== value) onChange(next);
  };
  return (
    <View style={styles.row}>
      <View style={styles.text}>
        <AppText variant="strong">{label}</AppText>
        {hint !== undefined && (
          <AppText variant="small" tone="muted">
            {hint}
          </AppText>
        )}
      </View>
      <IconButton
        icon="minus"
        label={`${label}: less`}
        disabled={disabled || value <= min}
        onPress={() => change(-step)}
      />
      <View
        {...adjustable({ label, value, min, max, text: describe(value), step, change, disabled })}
        style={styles.value}
      >
        <AppText variant="title" heading={false} align="center">
          {value}
        </AppText>
      </View>
      <IconButton
        icon="plus"
        label={`${label}: more`}
        disabled={disabled || value >= max}
        onPress={() => change(step)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 56 },
  text: { flex: 1 },
  value: { minWidth: 52, minHeight: 44, justifyContent: 'center' },
});
