import type { PlayerView } from '@multi-hits/game';
import { Fragment } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CONTENT_WIDTH, fonts, playerColours, space } from '../theme';
import { AppText, Button, Confetti, PlayerRow, Screen, Timeline } from '../ui';
import { type Game, listNames, upperFirst } from './game';
import { GoldRecord } from './GoldRecord';
import { endLabel, winnerTitle } from './wording';

/** Highest score first. Equal scores share a place. */
export function ranking(players: readonly PlayerView[]): { player: PlayerView; place: number }[] {
  return [...players]
    .sort((a, b) => b.score - a.score)
    .map((player) => ({
      player,
      place: 1 + players.filter(({ score }) => score > player.score).length,
    }));
}

/** Archivo Black letters are about this wide, in letter heights. */
const LETTER = 0.68;

export function Results({ game }: { game: Game }) {
  const { view, identity, isYou, whose, sharedDevice } = game;
  const window = useWindowDimensions();
  const width = Math.min(window.width - 2 * space.m, CONTENT_WIDTH);
  const isTimeline = view.settings.mode === 'timeline';
  const winners = view.players.filter(({ id }) => view.winnerIds.includes(id));
  const isDraw = winners.length > 1;
  const title = winnerTitle(game);
  const longest = Math.max(...title.split(' ').map((word) => word.length));
  const fontSize = Math.min(68, width / (longest * LETTER));
  const shown = winners.slice(0, 4);
  const size = Math.min(window.height * 0.3, isDraw ? (width / shown.length) * 1.1 : 250, 250);
  const celebrates = sharedDevice || winners.some(({ id }) => isYou(id)) || view.you === null;
  const crates = isTimeline ? winners.slice(0, 3) : [];

  const footer = (
    <>
      {game.onPlayAgain && (
        <Button
          size="large"
          label="Play again"
          icon="replay"
          disabled={game.paused}
          onPress={game.onPlayAgain}
        />
      )}
      <Button
        variant={game.onPlayAgain ? 'quiet' : 'secondary'}
        label="Back to the start"
        onPress={game.onLeave}
      />
    </>
  );

  return (
    <View style={styles.flex}>
      <Screen footer={footer} style={styles.content}>
        {game.banner}
        <View style={styles.prizes}>
          {shown.map(({ id }, index) => (
            <View key={id} style={index > 0 && { marginLeft: -size * 0.12 }}>
              <GoldRecord {...identity(id)} size={size} />
            </View>
          ))}
        </View>
        <View style={styles.title}>
          <AppText
            variant="hero"
            tone="signal"
            align="center"
            maxFontSizeMultiplier={1}
            style={{ fontFamily: fonts.display, fontSize, lineHeight: fontSize * 1.02 }}
          >
            {title}
          </AppText>
          {isDraw && (
            <AppText variant="heading" heading={false} align="center">
              {upperFirst(listNames(winners.map(({ id, name }) => (isYou(id) ? 'you' : name))))}
            </AppText>
          )}
          <AppText tone="muted" align="center">
            {endLabel(game)}
          </AppText>
        </View>

        <View>
          {ranking(view.players).map(({ player, place }) => (
            <View key={player.id} style={styles.ranked}>
              <AppText variant="heading" heading={false} tone="muted" style={styles.place}>
                {place}
              </AppText>
              <View style={styles.flex}>
                <PlayerRow
                  {...identity(player.id)}
                  you={isYou(player.id)}
                  offline={!player.online}
                  score={player.score}
                  scoreUnit={isTimeline ? 'records' : 'points'}
                />
              </View>
            </View>
          ))}
        </View>

        {crates.map(({ id, timeline }) => (
          <Fragment key={id}>
            {timeline.length > 0 && (
              <Timeline label={`${whose(id)} winning records`} songs={timeline} />
            )}
          </Fragment>
        ))}
        {/* The music may still be on. */}
        {game.jukebox}
      </Screen>
      {celebrates && winners[0] && (
        <Confetti pieces={60} colour={playerColours[identity(winners[0].id).colour].fill} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { gap: space.l },
  prizes: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  title: { gap: space.xs },
  ranked: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  place: { width: 24 },
});
