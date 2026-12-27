import { cleanName, MAX_NAME_LENGTH } from '@multi-hits/protocol';
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Switch, View } from 'react-native';

import { PageHeader } from '../home/PageHeader';
import { colours, space } from '../theme';
import { AppText, Button, haptics, Screen, Spinner, TextField } from '../ui';
import { useAppSettings } from './AppSettingsProvider';
import { tidyServerUrl } from './serverUrl';

export function SettingsScreen() {
  const { ready } = useAppSettings();
  return (
    <Screen header={<PageHeader title="Settings" />} style={styles.page}>
      {/* The fields start with the saved values, so they wait for them. */}
      {ready ? <Fields /> : <Spinner label="Loading" />}
    </Screen>
  );
}

function Fields() {
  const { settings, update } = useAppSettings();
  const router = useRouter();
  const phone = Platform.OS !== 'web';

  return (
    <>
      <Section title="You">
        <NameField saved={settings.name} onSave={(name) => update({ name })} />
        <Button
          variant="secondary"
          icon="record"
          label={
            settings.favourites.length === 0
              ? 'Pick your favourite songs'
              : `Your favourites (${settings.favourites.length})`
          }
          onPress={() => router.push('/favourites')}
        />
      </Section>

      {phone && (
        <Section title="This phone">
          <ServerField saved={settings.serverUrl} onSave={(serverUrl) => update({ serverUrl })} />
          <View style={styles.row}>
            <View style={styles.flex}>
              <AppText variant="strong">Vibration</AppText>
              <AppText variant="small" tone="muted">
                A small tap when you press something
              </AppText>
            </View>
            <Switch
              accessibilityLabel="Vibration"
              value={settings.haptics}
              onValueChange={(on) => {
                update({ haptics: on });
                haptics.select();
              }}
              trackColor={{ true: colours.signal, false: colours.control }}
              thumbColor={colours.paper}
              ios_backgroundColor={colours.control}
            />
          </View>
          <Button
            variant="secondary"
            icon="speaker"
            label="Test the music"
            accessibilityHint="Checks that Spotify works on this phone"
            onPress={() => router.push('/playback-test')}
          />
        </Section>
      )}

      <Section title="About">
        <AppText tone="muted">
          Multi Hits is a private prototype, made to play with friends. It is not affiliated with or
          endorsed by Spotify.
        </AppText>
        <AppText tone="muted">
          Song data comes from Wikidata and ListenBrainz, which share it freely under CC0.
        </AppText>
      </Section>
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="heading">{title}</AppText>
      {children}
    </View>
  );
}

type FieldProps = { saved: string; onSave: (value: string) => void };

function NameField({ saved, onSave }: FieldProps) {
  const [draft, setDraft] = useState(saved);
  return (
    <TextField
      label="Your name"
      hint="Filled in for you when you join a party"
      value={draft}
      maxLength={MAX_NAME_LENGTH}
      autoComplete="given-name"
      autoCapitalize="words"
      returnKeyType="done"
      onChangeText={(text) => {
        setDraft(text);
        onSave(cleanName(text) ?? '');
      }}
      onBlur={() => setDraft(saved)}
    />
  );
}

/** Saves every usable address while typing, and only complains once the player is done. */
function ServerField({ saved, onSave }: FieldProps) {
  const [draft, setDraft] = useState(saved);
  const [wrong, setWrong] = useState(false);
  return (
    <TextField
      label="Party server"
      hint="The address shown by “pnpm party” on the computer that runs the party. Use the same Wi-Fi."
      error={wrong ? 'That is not an address. It looks like 192.168.1.20:8787' : undefined}
      placeholder="192.168.1.20:8787"
      value={draft}
      keyboardType="url"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="off"
      returnKeyType="done"
      onChangeText={(text) => {
        setDraft(text);
        setWrong(false);
        const address = tidyServerUrl(text);
        if (address !== null || text.trim() === '') onSave(address ?? '');
      }}
      onBlur={() => {
        const address = tidyServerUrl(draft);
        if (address !== null || draft.trim() === '') setDraft(address ?? '');
        else setWrong(true);
      }}
    />
  );
}

const styles = StyleSheet.create({
  page: { gap: space.xl },
  section: { gap: space.m },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  flex: { flex: 1 },
});
