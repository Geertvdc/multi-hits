import { isTimelineMode } from '@multi-hits/game';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CONTENT_WIDTH, decadeTheme, space } from '../theme';
import {
  AppText,
  Button,
  Confetti,
  Entrance,
  hasReached,
  PEEK,
  PRINTED_FROM,
  RecordReveal,
} from '../ui';
import type { Game } from './game';
import { Frame, Headline, Note } from './Frame';
import { encoreNote, verdictOf } from './wording';

type Props = {
  game: Game;
  /** Set when the game ended with this song. */
  onShowResults: (() => void) | undefined;
  /** Takes the place of the standard headline. */
  headline?: ReactNode;
  /** Extra buttons above "Next song". */
  extra?: ReactNode;
  children: ReactNode;
};

/** The answer, the same way in every mode. */
export function Reveal({ game, onShowResults, headline, extra, children }: Props) {
  const { view, can, send, paused, suspense } = game;
  const { step, isNew, settled } = suspense;
  const window = useWindowDimensions();
  const room = Math.min(window.width - 2 * space.m, CONTENT_WIDTH);
  const width = Math.min(room, 380, window.height * 0.4);
  const fullSide = Math.round(width / (1 + PEEK));
  // On a short screen the sleeve is too small to print on, and the song is written beside it.
  const beside = fullSide < PRINTED_FROM;
  const side = beside ? Math.min(fullSide, 116) : fullSide;
  const verdict = verdictOf(game);
  const song = view.song!;
  const knows = hasReached(step, 'verdict');
  const done = hasReached(step, 'score');
  const level = encoreNote(game);

  const waitsFor = isTimelineMode(view.settings.mode) ? game.active?.name : undefined;
  /** For whoever was still tapping when the answer came. */
  const whenSettled = (act: () => void) => () => {
    if (settled) act();
  };
  const footer = (
    <Entrance shown={done} style={styles.footer}>
      {extra}
      {level !== null && <Note>{level}</Note>}
      {onShowResults ? (
        <Button
          size="large"
          label="See who won"
          icon="crown"
          onPress={whenSettled(onShowResults)}
        />
      ) : can('next') ? (
        <Button
          size="large"
          label={level === null ? 'Next song' : 'Play the encore'}
          icon="skip"
          disabled={paused}
          onPress={whenSettled(() => send({ type: 'next' }))}
        />
      ) : (
        <Note>
          {waitsFor
            ? `Waiting for ${waitsFor} to go on`
            : `Waiting for the ${level === null ? 'next song' : 'encore'}`}
        </Note>
      )}
    </Entrance>
  );

  return (
    <Frame
      game={game}
      footer={footer}
      behind={
        isNew && done && verdict.celebrate ? (
          <Confetti burst={view.round} colour={decadeTheme(song.year).base} />
        ) : undefined
      }
    >
      <View style={styles.answer}>
        <View>
          {!knows && (
            <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.before}>
              <AppText variant="display" tone="muted">
                And it’s…
              </AppText>
            </View>
          )}
          <Entrance shown={knows} way={headline === undefined ? 'stamp' : 'rise'}>
            {headline ?? <Headline {...verdict} />}
          </Entrance>
        </View>
        <View
          aria-hidden={!knows}
          importantForAccessibility={knows ? 'auto' : 'no-hide-descendants'}
          style={beside && styles.beside}
        >
          <RecordReveal
            year={song.year}
            title={song.title}
            artist={song.artist}
            seed={song.id}
            side={side}
            playing={game.playing}
            step={step}
          />
          {beside && (
            <Entrance shown={hasReached(step, 'year')} style={styles.song}>
              {/* The sleeve already reads these out. */}
              <View aria-hidden importantForAccessibility="no-hide-descendants">
                <AppText variant="strong" numberOfLines={5} maxFontSizeMultiplier={1.2}>
                  {song.title}
                </AppText>
                <AppText variant="small" tone="muted" numberOfLines={2} maxFontSizeMultiplier={1.2}>
                  {song.artist}
                </AppText>
              </View>
            </Entrance>
          )}
        </View>
      </View>
      <Entrance shown={done} style={styles.rest}>
        {children}
      </Entrance>
    </Frame>
  );
}

const styles = StyleSheet.create({
  answer: { gap: space.m },
  before: { position: 'absolute', top: 0, left: 0 },
  beside: { flexDirection: 'row', alignItems: 'center', gap: space.s },
  song: { flex: 1 },
  rest: { gap: space.l },
  footer: { gap: space.xs },
});
