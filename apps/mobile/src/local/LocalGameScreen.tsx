import { useEffect, useEffectEvent, useState } from 'react';
import { View } from 'react-native';

import { GameScreen } from '../game/GameScreen';
import { JukeboxBar } from '../game/JukeboxBar';
import type { Playback } from '../playback/playback';
import { colours } from '../theme';
import { HandOver } from './HandOver';
import { useSavedLocalGame } from './savedGame';
import { loadSetup, type LocalSetup, saveSetup } from './setup';
import { SetupScreen } from './SetupScreen';
import { useLocalSession } from './useLocalSession';

type Props = {
  playback: Playback;
  /** Goes straight to the saved game, for a button on the home screen. */
  continueSaved?: boolean;
  onExit: () => void;
};

/** The whole one-phone game, from the names to the winner. */
export function LocalGameScreen({ playback, continueSaved = false, onExit }: Props) {
  const local = useLocalSession(playback);
  const saved = useSavedLocalGame();
  const [setup, setSetup] = useState<LocalSetup | null>(null);

  const prepare = useEffectEvent(async () => {
    if (continueSaved) await local.resume();
    return loadSetup();
  });
  useEffect(() => {
    void prepare().then(setSetup);
  }, []);

  const { game, jukebox } = local;
  // Reading what was remembered takes a moment. Better nothing than names that jump in.
  if (!setup) return <View style={{ flex: 1, backgroundColor: colours.background }} />;

  if (!game) {
    return (
      <SetupScreen
        setup={setup}
        onChange={(next) => {
          setSetup(next);
          void saveSetup(next);
        }}
        saved={saved}
        onContinue={() => void local.resume()}
        onStart={({ players, settings }) => local.start(players, settings)}
        onExit={onExit}
      />
    );
  }

  const leave = () => {
    local.leave();
    onExit();
  };
  const { view, colours: playerColours, handTo, playing, wins, isFresh } = game;
  if (handTo !== null) {
    return (
      <HandOver
        view={view}
        colours={playerColours}
        handTo={handTo}
        onTake={local.take}
        onLeave={leave}
      />
    );
  }
  return (
    <GameScreen
      view={view}
      colours={playerColours}
      sharedDevice
      send={local.send}
      sendAs={local.sendAs}
      playing={playing}
      wins={wins}
      freshAnswer={isFresh}
      jukebox={
        <JukeboxBar
          jukebox={jukebox}
          onSkip={
            view.can.includes('skipSong') ? () => local.send({ type: 'skipSong' }) : undefined
          }
        />
      }
      onLeave={leave}
      onPlayAgain={local.playAgain}
    />
  );
}
