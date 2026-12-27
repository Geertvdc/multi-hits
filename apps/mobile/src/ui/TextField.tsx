import { useState, type ComponentRef, type Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colours, fonts, radii, space } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './Icon';

type Props = Omit<TextInputProps, 'style' | 'placeholderTextColor' | 'accessibilityLabel'> & {
  label: string;
  hint?: string;
  /** Shown instead of the hint, and read aloud when it appears. */
  error?: string;
  icon?: IconName;
  /** `code` is for room codes: large, spaced capitals. */
  look?: 'text' | 'code';
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function TextField({
  label,
  hint,
  error,
  icon,
  look = 'text',
  onFocus,
  onBlur,
  ...input
}: Props) {
  const [focused, setFocused] = useState(false);
  const border = error ? colours.bad : focused ? colours.signal : colours.control;
  const help = error ?? hint;

  return (
    <View style={styles.field}>
      <AppText variant="label" aria-hidden>
        {label}
      </AppText>
      <View style={[styles.well, { borderBottomColor: border }]}>
        {icon && <Icon name={icon} colour={colours.textMuted} />}
        <TextInput
          {...input}
          accessibilityLabel={help ? `${label}, ${help}` : label}
          placeholderTextColor={colours.textMuted}
          selectionColor={colours.signal}
          maxFontSizeMultiplier={look === 'code' ? 1.2 : 1.6}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[styles.input, look === 'code' && styles.code]}
        />
      </View>
      <View accessibilityLiveRegion="polite">
        {help !== undefined && (
          <AppText variant="small" tone={error ? 'bad' : 'muted'}>
            {help}
          </AppText>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  well: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 56,
    paddingHorizontal: space.m,
    backgroundColor: colours.raised,
    borderBottomWidth: 4,
    borderTopLeftRadius: radii.control,
    borderTopRightRadius: radii.control,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    color: colours.text,
    fontFamily: fonts.semibold,
    fontSize: 18,
  },
  code: {
    fontFamily: fonts.display,
    fontSize: 40,
    letterSpacing: 10,
    minHeight: 72,
    textAlign: 'center',
  },
});
