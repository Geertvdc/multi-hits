import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { haptics, hasReached } from '../ui';
import { Announcement } from './Announcement';
import { describeGame, useStatePer } from './game';
import { GameMenu } from './GameMenu';
import { useMoment } from './Frame';
import { ProveRound } from './ProveRound';
import { Results } from './Results';
import { TimelineRound } from './TimelineRound';
import type { GameScreenProps } from './types';
import { useSuspense } from './useSuspense';
import { WhoseRound } from './WhoseRound';
import { announcement, verdictOf } from './wording';
import { YearRound } from './YearRound';

const rounds = {
  timeline: TimelineRound,
  year: YearRound,
  whose: WhoseRound,
  teamTimeline: TimelineRound,
  tugOfWar: YearRound,
  proveIt: ProveRound,
};

/** Every moment of a game that has started, in every mode and for every player. */
export function GameScreen(props: GameScreenProps) {
  const { view } = props;
  const [menu, setMenu] = useState(false);

  const isOver = view.winnerIds.length > 0 || view.endReason !== null;
  const isRevealed = view.phase === 'revealed' && view.song !== null;
  const suspense = useSuspense({
    round: view.round,
    revealed: isRevealed,
    paused: props.paused ?? false,
    fresh: props.freshAnswer ?? false,
  });
  const game = describeGame(props, () => setMenu(true), suspense);
  // The last song gets its reveal first, unless the game stopped for another reason.
  const [hasSeenLast, setHasSeenLast] = useStatePer(`${view.round}-${isOver}`, false);
  const showsResults = isOver && (!isRevealed || view.endReason === 'tooFewPlayers' || hasSeenLast);
  const holdsBreath = isRevealed && !showsResults && !hasReached(suspense.step, 'verdict');

  useMoment(
    `${view.round}-${view.phase}-${view.bid?.years}-${view.proving}-${showsResults}-${holdsBreath}`,
    () => {
      if (showsResults) haptics.success();
      else if (isRevealed) {
        if (suspense.isNew && !holdsBreath) {
          haptics[verdictOf(game).celebrate ? 'success' : 'thud']();
        }
      } else if (view.can.some((type) => ['place', 'challenge', 'suggest', 'bid'].includes(type)))
        haptics.thud();
    },
  );

  const Round = rounds[view.settings.mode];
  return (
    <View style={styles.fill}>
      {showsResults ? (
        <Results game={game} />
      ) : (
        <Round game={game} onShowResults={isOver ? () => setHasSeenLast(true) : undefined} />
      )}
      {isRevealed && !showsResults && !suspense.settled && (
        // Catches every tap, so nobody presses "Next song" with a tap that was meant to skip.
        <Pressable
          testID="skip-reveal"
          aria-hidden
          importantForAccessibility="no-hide-descendants"
          focusable={false}
          tabIndex={-1}
          onPress={suspense.skip}
          style={styles.cover}
        />
      )}
      <Announcement text={holdsBreath ? '' : announcement(game, showsResults)} />
      <GameMenu game={game} visible={menu} onClose={() => setMenu(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  cover: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, cursor: 'auto' },
});
