import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { decadeTheme } from '../theme';
import { Confetti, haptics } from '../ui';
import { Announcement } from './Announcement';
import { describeGame, useStatePer } from './game';
import { GameMenu } from './GameMenu';
import { useMoment } from './Frame';
import { Results } from './Results';
import { TimelineRound } from './TimelineRound';
import type { GameScreenProps } from './types';
import { WhoseRound } from './WhoseRound';
import { announcement, verdictOf } from './wording';
import { YearRound } from './YearRound';

const rounds = { timeline: TimelineRound, year: YearRound, whose: WhoseRound };

/** Every moment of a game that has started, in every mode and for every player. */
export function GameScreen(props: GameScreenProps) {
  const { view } = props;
  const [menu, setMenu] = useState(false);
  const game = describeGame(props, () => setMenu(true));

  const isOver = view.winnerIds.length > 0 || view.endReason !== null;
  const isRevealed = view.phase === 'revealed' && view.song !== null;
  // The last song gets its reveal first, unless the game stopped for another reason.
  const [hasSeenLast, setHasSeenLast] = useStatePer(`${view.round}-${isOver}`, false);
  const showsResults = isOver && (!isRevealed || view.endReason === 'tooFewPlayers' || hasSeenLast);
  const verdict = isRevealed && !showsResults ? verdictOf(game) : null;

  useMoment(`${view.round}-${view.phase}-${showsResults}`, () => {
    if (showsResults) haptics.success();
    else if (verdict) haptics[verdict.celebrate ? 'success' : 'thud']();
    else if (view.can.includes('place') || view.can.includes('challenge')) haptics.thud();
  });

  const Round = rounds[view.settings.mode];
  return (
    <View style={styles.fill}>
      {showsResults ? (
        <Results game={game} />
      ) : (
        <Round game={game} onShowResults={isOver ? () => setHasSeenLast(true) : undefined} />
      )}
      {verdict?.celebrate && (
        <Confetti burst={view.round} colour={decadeTheme(view.song!.year).base} />
      )}
      <Announcement text={announcement(game, showsResults)} />
      <GameMenu game={game} visible={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
