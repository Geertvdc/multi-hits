import { StyleSheet, View } from 'react-native';

import { colours, fonts, radii, space } from '../theme';
import { AppText, TextField } from '../ui';

type Props = {
  value: string;
  onChange: (value: string) => void;
  error?: string;
  /** Explains how to start the server, for the person who does that. */
  explain?: boolean;
  onSubmit: () => void;
};

/** Phone app only: a browser already knows where it got the page from. */
export function ServerField({ value, onChange, error, explain = false, onSubmit }: Props) {
  return (
    <View style={styles.server}>
      {explain && (
        <View style={styles.steps}>
          <AppText variant="heading">First, wake up the Mac</AppText>
          <AppText tone="muted">
            The party runs on your computer, so friends can join from any browser. In the Multi Hits
            folder, run:
          </AppText>
          <View style={styles.command}>
            <AppText style={styles.code} selectable>
              pnpm party
            </AppText>
          </View>
          <AppText tone="muted">It shows an address. Type that one here.</AppText>
        </View>
      )}
      <TextField
        label="Server address"
        placeholder="192.168.1.20"
        value={value}
        onChangeText={onChange}
        error={error}
        hint="Your phone and the computer must be on the same Wi-Fi"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={onSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  server: { gap: space.m },
  steps: { gap: space.xs },
  command: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.m,
    paddingVertical: space.xs,
    backgroundColor: colours.paper,
    borderRadius: radii.sleeve,
  },
  code: { fontFamily: fonts.bold, color: colours.ink },
});
