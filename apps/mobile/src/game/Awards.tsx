import type { Award, AwardId } from '@multi-hits/game';
import { StyleSheet, View } from 'react-native';

import { colours, playerColours, radii, space } from '../theme';
import { AppText, Entrance, PlayerBadge } from '../ui';
import type { Game } from './game';

const count = (value: number, one: string) => `${value} ${value === 1 ? one : `${one}s`}`;
const times = (value: number) => (value === 1 ? 'once' : value === 2 ? 'twice' : `${value} times`);

/** What it says on the label. */
export const awardTexts: Record<AwardId, { title: string; line: (value: number) => string }> = {
  pickpocket: {
    title: 'Pickpocket',
    line: (value) => `Stole ${count(value, 'record')}. Check your pockets.`,
  },
  onARoll: { title: 'On a roll', line: (value) => `${value} in a row.` },
  highRoller: {
    title: 'High roller',
    line: (value) => `Lost ${count(value, 'token')}. Regrets nothing.`,
  },
  bullseye: { title: 'Bullseye', line: (value) => `Exactly right ${times(value)}.` },
  timeTraveller: {
    title: 'Time traveller',
    line: (value) => `Once off by ${count(value, 'year')}.`,
  },
  stuckInThePast: {
    title: 'Stuck in the past',
    line: (value) => `Guesses ${count(value, 'year')} too early.`,
  },
  mindReader: { title: 'Mind reader', line: (value) => `Knew ${count(value, 'song')}.` },
  lieDetector: { title: 'Lie detector', line: (value) => `Called ${count(value, 'bluff')}.` },
  pokerFace: { title: 'Poker face', line: (value) => `Fooled the room ${times(value)}.` },
};

const TILTS = [-2.5, 1.5, -1.5] as const;
/** The winner gets the first moment; then the labels are stuck on one by one. */
const FIRST_MS = 700;
const EACH_MS = 350;
/** Below this, the longest title does not fit next to two others. */
const NARROWEST = 108;

/** Small prizes, as printed labels in the colour of whoever won them. */
export function Awards({
  game,
  awards,
  width,
}: {
  game: Game;
  awards: readonly Award[];
  width: number;
}) {
  const { identity, isYou, nameOf } = game;
  if (awards.length === 0) return null;
  const each = Math.floor((width - (awards.length - 1) * space.xs) / awards.length);
  const stacked = each < NARROWEST;

  return (
    <View style={[styles.awards, stacked && styles.stack]}>
      {awards.slice(0, 3).map(({ id, playerId, value }, index) => {
        const { title, line } = awardTexts[id];
        const player = identity(playerId);
        const text = line(value);
        const name = isYou(playerId) ? 'You' : nameOf(playerId);
        return (
          <Entrance
            key={id}
            way="stamp"
            after={FIRST_MS + index * EACH_MS}
            style={!stacked && { width: Math.min(each, 172) }}
          >
            <View
              accessible
              accessibilityLabel={`${title}: ${name}. ${text}`}
              role="group"
              style={[
                styles.label,
                stacked && styles.row,
                { transform: [{ rotate: `${TILTS[index]! * (stacked ? 0.4 : 1)}deg` }] },
              ]}
            >
              <View
                style={[
                  styles.band,
                  stacked && styles.side,
                  { backgroundColor: playerColours[player.colour].fill },
                ]}
              >
                <View style={styles.badge}>
                  <PlayerBadge {...player} size="s" />
                </View>
                {!stacked && (
                  <AppText
                    variant="label"
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.1}
                    style={[styles.name, { color: playerColours[player.colour].ink }]}
                  >
                    {name}
                  </AppText>
                )}
              </View>
              <View style={[styles.text, stacked && styles.beside]}>
                <AppText
                  variant="heading"
                  heading={false}
                  tone="ink"
                  maxFontSizeMultiplier={1.1}
                  style={styles.title}
                >
                  {title}
                </AppText>
                <AppText variant="small" tone="ink" maxFontSizeMultiplier={1.3}>
                  {text}
                </AppText>
              </View>
            </View>
          </Entrance>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  awards: { flexDirection: 'row', justifyContent: 'center', gap: space.xs },
  stack: { flexDirection: 'column' },
  label: {
    flexGrow: 1,
    backgroundColor: colours.paper,
    borderRadius: radii.sleeve,
    overflow: 'hidden',
  },
  row: { flexDirection: 'row' },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xxs,
    paddingHorizontal: space.xs,
    paddingVertical: space.xxs,
  },
  side: { justifyContent: 'center' },
  /** Keeps the badge visible on a band of its own colour. */
  badge: { borderRadius: radii.disc, borderWidth: 2, borderColor: colours.ink },
  name: { flexShrink: 1 },
  text: { gap: space.xxs, padding: space.xs },
  beside: { flex: 1, gap: 0, paddingHorizontal: space.s },
  title: { fontSize: 16, lineHeight: 18 },
});
