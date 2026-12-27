import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { CONTENT_WIDTH, space } from '../theme';
import { Button, RecordReveal } from '../ui';
import type { Game } from './game';
import { Frame, Headline, Note } from './Frame';
import { verdictOf } from './wording';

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
  const { view, can, send, paused } = game;
  const window = useWindowDimensions();
  const width = Math.min(window.width - 2 * space.m, CONTENT_WIDTH, 380, window.height * 0.4);
  const verdict = verdictOf(game);
  const song = view.song!;

  const waitsFor = view.settings.mode === 'timeline' ? game.active?.name : undefined;
  const footer = (
    <>
      {extra}
      {onShowResults ? (
        <Button size="large" label="See who won" icon="crown" onPress={onShowResults} />
      ) : can('next') ? (
        <Button
          size="large"
          label="Next song"
          icon="skip"
          disabled={paused}
          onPress={() => send({ type: 'next' })}
        />
      ) : (
        <Note>{waitsFor ? `Waiting for ${waitsFor} to go on` : 'Waiting for the next song'}</Note>
      )}
    </>
  );

  return (
    <Frame game={game} footer={footer}>
      <View style={styles.answer}>
        {headline ?? <Headline {...verdict} />}
        <RecordReveal
          year={song.year}
          title={song.title}
          artist={song.artist}
          seed={song.id}
          width={width}
          playing={game.playing}
        />
      </View>
      {children}
    </Frame>
  );
}

const styles = StyleSheet.create({ answer: { gap: space.m } });
