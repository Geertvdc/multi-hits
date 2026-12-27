import { isTimelineMode, type PlayerView } from '@multi-hits/game';
import { Fragment, useEffect, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CONTENT_WIDTH, fonts, motion, playerColours, space } from '../theme';
import { AppText, Button, Confetti, PlayerRow, Screen, Timeline } from '../ui';
import { Awards } from './Awards';
import { type Game, listNames, upperFirst } from './game';
import { GoldRecord } from './GoldRecord';
import { scoreUnit } from './mix';
import { endLabel, tonightLabel, winnerTitle } from './wording';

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
/** Winners come first: this long, a tap that was meant for the last song does nothing. */
const HOLD_MS = 800;

export function Results({ game }: { game: Game }) {
  const { view, identity, isYou, whose, sharedDevice } = game;
  const window = useWindowDimensions();
  const width = Math.min(window.width - 2 * space.m, CONTENT_WIDTH);
  const isTimeline = isTimelineMode(view.settings.mode);
  const winners = view.players.filter(({ id }) => view.winnerIds.includes(id));
  const isDraw = winners.length > 1;
  const membersOf = (id: string) =>
    view.teams.find((team) => team.id === id)?.members.map(({ name }) => name) ?? [];
  const title = winnerTitle(game);
  const longest = Math.max(...title.split(' ').map((word) => word.length));
  // On one line when that still looks like a poster, which leaves room for everybody else.
  const inOneLine = width / (title.length * 0.62);
  const fontSize = Math.min(68, inOneLine >= 38 ? inOneLine : width / (longest * LETTER));
  const tonight = tonightLabel(game);
  const held = useHold(HOLD_MS);
  const shown = winners.slice(0, 4);
  // The ranking has to fit below it.
  const most = Math.max(100, 170 - Math.max(0, view.players.length - 3) * 25);
  const size = Math.min(window.height * 0.2, isDraw ? (width / shown.length) * 1.1 : most, most);
  const celebrates = sharedDevice || winners.some(({ id }) => isYou(id)) || view.you === null;
  const crates = isTimeline ? winners.slice(0, 3) : [];

  const footer = (
    <>
      {game.onPlayAgain && (
        <Button
          size="large"
          label="Play again"
          icon="replay"
          disabled={game.paused || held}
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
      <Screen
        footer={footer}
        style={styles.content}
        behind={
          celebrates && winners[0] ? (
            <Confetti
              pieces={60}
              duration={motion.celebrate}
              colour={playerColours[identity(winners[0].id).colour].fill}
            />
          ) : undefined
        }
      >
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
          {!isDraw && winners[0] && membersOf(winners[0].id).length > 0 && (
            <AppText variant="heading" heading={false} align="center">
              {listNames(membersOf(winners[0].id))}
            </AppText>
          )}
          <AppText tone="muted" align="center">
            {endLabel(game)}
          </AppText>
          {tonight !== null && (
            <AppText variant="strong" align="center">
              {tonight}
            </AppText>
          )}
        </View>

        <Awards game={game} awards={view.awards} width={width} />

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
                  dense
                  score={player.score}
                  scoreUnit={scoreUnit(view.settings.mode)}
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
    </View>
  );
}

/** True for a while after the screen came up. */
function useHold(ms: number): boolean {
  const [holds, setHolds] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setHolds(false), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return holds;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  content: { gap: space.m },
  prizes: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  title: { gap: space.xxs },
  ranked: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  place: { width: 24 },
});
