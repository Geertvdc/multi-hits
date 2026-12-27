import { isTimelineMode, type SessionView } from '@multi-hits/game';
import type { PlayerColour } from '@multi-hits/protocol';
import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { Announcement } from '../game/Announcement';
import { LeaveSheet } from '../game/GameMenu';
import { Nameplate } from '../game/Nameplate';
import { roundLabel } from '../game/wording';
import { colourOf, CONTENT_WIDTH, space } from '../theme';
import { AppText, Button, IconButton, Screen } from '../ui';
import { EVERYONE } from './useLocalSession';

type Props = {
  view: SessionView;
  colours: Readonly<Record<string, PlayerColour>>;
  /** The ID of a player or a team, or `EVERYONE`. */
  handTo: string;
  onTake: () => void;
  onLeave: () => void;
};

/** Between two players. Shows nothing of the game, so the phone can go round face up. */
export function HandOver({ view, colours, handTo, onTake, onLeave }: Props) {
  const window = useWindowDimensions();
  const [leaving, setLeaving] = useState(false);
  const player = view.players.find(({ id }) => id === handTo);
  const inTheMiddle = view.settings.mode === 'proveIt';
  const forAll = handTo === EVERYONE || !player;
  const width = Math.min(window.width - 2 * space.l, CONTENT_WIDTH);
  // Poster letters are about 0.7 as wide as they are high.
  const nameSize = Math.min(84, window.height * 0.1, width / ((player?.name.length ?? 1) * 0.7));
  /** `the phone` is a little over five times as wide as it is high. */
  const poster = Math.min(68, width / 5.2);
  const done = view.players.filter(({ answered }) => answered).length;
  const guessing = !isTimelineMode(view.settings.mode);
  const team = view.teams.find(({ id }) => id === handTo);
  const captain = team?.members.find(({ id }) => id === team.captainId)?.name;

  const line = inTheMiddle
    ? 'Sit across from each other, B-side at the top. Listen, and outbid each other.'
    : forAll
      ? 'Put the phone where everyone can see it.'
      : !guessing
        ? view.phase === 'answering'
          ? captain !== undefined
            ? `Talk it over together. ${captain} decides this time.`
            : 'A new song is waiting for a place among your records.'
          : 'You are in the middle of a song.'
        : done === 0
          ? team
            ? 'You guess first. Whisper, or the others will hear the year!'
            : 'You guess first. Keep the year to yourself!'
          : team
            ? 'The other team has guessed. No peeking!'
            : `${done} of ${view.players.length} have had their turn. No peeking!`;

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
            label={
              inTheMiddle
                ? 'We’re ready'
                : forAll
                  ? 'Show the answer'
                  : team
                    ? 'We’re ready'
                    : `I’m ${player.name}`
            }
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
          {inTheMiddle
            ? 'Phone\nin the\nmiddle'
            : forAll
              ? 'All\nguesses\nare in'
              : 'Pass\nthe phone\nto'}
        </AppText>
        {!forAll && (
          <Nameplate
            lines={[player.name]}
            colour={colourOf(colours, player.id)}
            fontSize={nameSize}
          />
        )}
        <AppText>{line}</AppText>
      </Screen>
      <Announcement
        text={
          inTheMiddle
            ? 'Put the phone in the middle'
            : forAll
              ? 'All guesses are in'
              : `Pass the phone to ${player.name}`
        }
      />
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
});
