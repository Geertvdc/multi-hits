import type { SessionView } from '@multi-hits/game';
import type { PlayerColour } from '@multi-hits/protocol';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Announcement } from '../game/Announcement';
import { LeaveSheet } from '../game/GameMenu';
import { roundLabel } from '../game/wording';
import { CONTENT_WIDTH, playerColours, space, typeScale } from '../theme';
import { AppText, Button, IconButton, Screen } from '../ui';
import { EVERYONE } from './useLocalSession';

type Props = {
  view: SessionView;
  colours: Readonly<Record<string, PlayerColour>>;
  /** A player's ID, or `EVERYONE`. */
  handTo: string;
  onTake: () => void;
  onLeave: () => void;
};

/** Between two players. Shows nothing of the game, so the phone can go round face up. */
export function HandOver({ view, colours, handTo, onTake, onLeave }: Props) {
  const window = useWindowDimensions();
  const [leaving, setLeaving] = useState(false);
  const player = view.players.find(({ id }) => id === handTo);
  const forAll = handTo === EVERYONE || !player;
  const width = Math.min(window.width - 2 * space.l, CONTENT_WIDTH);
  // Poster letters are about 0.7 as wide as they are high.
  const nameSize = Math.min(84, window.height * 0.1, width / ((player?.name.length ?? 1) * 0.7));
  /** `the phone` is a little over five times as wide as it is high. */
  const poster = Math.min(68, width / 5.2);
  const done = view.players.filter(({ answered }) => answered).length;
  const guessing = view.settings.mode === 'year';

  const line = forAll
    ? 'Put the phone where everyone can see it.'
    : !guessing
      ? view.phase === 'answering'
        ? 'A new song is waiting for a place among your records.'
        : 'You are in the middle of a song.'
      : done === 0
        ? 'You guess first. Keep the year to yourself!'
        : `${done} of ${view.players.length} have guessed. No peeking!`;

  return (
    <View style={styles.fill}>
      <Screen
        header={
          <View style={styles.header}>
            <AppText variant="strong" tone="muted" style={styles.fill}>
              {roundLabel(view)}
            </AppText>
            <IconButton
              icon="close"
              label="Leave the game"
              variant="plain"
              onPress={() => setLeaving(true)}
            />
          </View>
        }
        footer={
          <Button
            size="large"
            label={forAll ? 'Show the answer' : `I’m ${player.name}`}
            onPress={onTake}
          />
        }
        style={styles.content}
      >
        <AppText
          variant="hero"
          maxFontSizeMultiplier={1}
          accessibilityLabel={forAll ? undefined : 'Pass the phone to'}
          style={{ fontSize: poster, lineHeight: poster * 0.97 }}
        >
          {forAll ? 'All\nguesses\nare in' : 'Pass\nthe phone\nto'}
        </AppText>
        {!forAll && (
          <View style={styles.strip}>
            <View
              style={[
                styles.nameplate,
                { backgroundColor: playerColours[colours[player.id] ?? 'sand'].fill },
              ]}
            >
              <AppText
                variant="hero"
                numberOfLines={1}
                maxFontSizeMultiplier={1}
                style={[
                  typeScale.hero,
                  {
                    fontSize: nameSize,
                    lineHeight: nameSize * 1.15,
                    color: playerColours[colours[player.id] ?? 'sand'].ink,
                  },
                ]}
              >
                {player.name}
              </AppText>
            </View>
          </View>
        )}
        <AppText>{line}</AppText>
      </Screen>
      <Announcement text={forAll ? 'All guesses are in' : `Pass the phone to ${player.name}`} />
      <LeaveSheet
        visible={leaving}
        sharedDevice
        onStay={() => setLeaving(false)}
        onLeave={onLeave}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 60 },
  content: { justifyContent: 'center', gap: space.l },
  /** From edge to edge, with room for the tilt. */
  strip: { marginHorizontal: -space.m, paddingVertical: space.s, overflow: 'hidden' },
  nameplate: {
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    transform: [{ rotate: '-2deg' }, { scaleX: 1.04 }],
  },
});
