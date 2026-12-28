import { useRouter } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CONTENT_WIDTH, space, WIDE } from '../theme';
import { AppText, Button, Screen } from '../ui';
import { ChoiceCard } from './ChoiceCard';
import { Poster, posterHeight } from './Poster';

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

type Props = {
  /** A one-phone game that was not finished. */
  saved?: { summary: string } | null;
  /** The party in which this device still has a place. */
  party?: { code: string } | null;
};

export function HomeScreen({ saved = null, party = null }: Props) {
  const router = useRouter();
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = Math.min(window.width - insets.left - insets.right - 2 * space.m, CONTENT_WIDTH);
  const small = window.height < 640;

  const wide = window.width >= WIDE;

  // The poster gets the height that the choices leave, so everything fits without scrolling.
  const both = saved !== null && party !== null;
  const choices = (small ? 200 : 268) + (saved || party ? (small ? 68 : 89) : 0) + (both ? 34 : 0);
  const room = window.height - insets.top - insets.bottom - choices - (small ? 24 : 64);
  const letter = Math.floor(clamp(room / posterHeight(1, 0.94), 56, Math.min(width / 3.3, 150)));
  // On a tall phone the records grow into what is left.
  const largest = wide ? width / 5 : width * 0.37;
  const sleeve = Math.floor(
    clamp((room - posterHeight(letter, 0)) / 1.3, 0.8 * letter, Math.max(0.8 * letter, largest)),
  );

  return (
    <Screen style={[styles.screen, small && styles.small]}>
      <Poster width={width} letter={letter} sleeve={sleeve} bleed={!wide} />
      <View style={styles.choices}>
        {!small && (
          <AppText variant="strong" align="center" style={styles.pitch}>
            Hear a hit. Guess the year. Win the record.
          </AppText>
        )}
        {(saved || party) && (
          <View style={styles.pair}>
            {party && (
              <ChoiceCard
                look="signal"
                icon={saved ? undefined : 'play'}
                title="Back to your party"
                text={`Room ${party.code} kept your place`}
                tight={small}
                style={styles.half}
                onPress={() => router.push('/party')}
              />
            )}
            {saved && (
              <ChoiceCard
                look={party ? 'paper' : 'signal'}
                icon={party ? undefined : 'play'}
                title="Continue game"
                text={saved.summary}
                lines={party ? 2 : undefined}
                tight={small}
                style={styles.half}
                onPress={() => router.push('/local?continue=1')}
              />
            )}
          </View>
        )}
        <ChoiceCard
          look={party && saved ? 'dark' : saved || party ? 'paper' : 'signal'}
          icon="speaker"
          title="Host a party"
          text="Everyone plays on their own screen"
          tight={small}
          onPress={() => router.push('/host')}
        />
        <View style={styles.pair}>
          <ChoiceCard
            look={saved || party ? 'dark' : 'paper'}
            title="Join"
            text="I have a code"
            tight={small}
            style={styles.half}
            onPress={() => router.push('/join')}
          />
          <ChoiceCard
            look="dark"
            title="One phone"
            text="Pass it around"
            tight={small}
            style={styles.half}
            onPress={() => router.push('/local')}
          />
        </View>
        <View style={styles.links}>
          <Button
            variant="quiet"
            icon="help"
            label="How to play"
            onPress={() => router.push('/how-to-play')}
          />
          <Button
            variant="quiet"
            icon="settings"
            label="Settings"
            onPress={() => router.push('/settings')}
          />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: 'space-evenly', gap: space.m, overflow: 'hidden' },
  small: { gap: space.xs, paddingBottom: 0 },
  choices: { gap: space.s },
  pitch: { marginBottom: space.xxs },
  pair: { flexDirection: 'row', gap: space.s },
  half: { flex: 1 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: space.m },
});
