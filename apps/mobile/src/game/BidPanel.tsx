import { MAX_BID } from '@multi-hits/game';
import { StyleSheet, View } from 'react-native';

import { colours, playerColours, radii, space } from '../theme';
import { AppText, Button, IconButton } from '../ui';
import { type Game, useStatePer } from './game';
import { bidLabel } from './wording';

/** A fair first bid. Lower is bolder. */
const FIRST_BID = 5;

type Props = {
  game: Game;
  teamId: string;
  /** For the team at the other side of the phone. */
  upsideDown?: boolean;
  /** For a teammate of the one who decides: the buttons only give advice. */
  advising?: boolean;
  onBid: (years: number) => void;
  onDoubt: () => void;
};

/** What a team does with a bid: go lower, or ask the others to prove it. */
export function BidPanel({ game, teamId, upsideDown, advising = false, onBid, onDoubt }: Props) {
  const { view, identity, isYou, paused, player } = game;
  const most = view.bid === null ? MAX_BID : view.bid.years - 1;
  const [chosen, setChosen] = useStatePer(
    `${view.round}-${view.bid?.years}-${teamId}`,
    view.bid === null ? FIRST_BID : most,
  );
  const isUp = teamId === view.activePlayerId;
  const { name, colour } = identity(teamId);
  const { fill, ink } = playerColours[colour];
  const score = player(teamId)?.score ?? 0;

  return (
    <View
      aria-hidden={!isUp}
      importantForAccessibility={isUp ? 'auto' : 'no-hide-descendants'}
      style={[styles.panel, !isUp && styles.waits, upsideDown && styles.upsideDown]}
    >
      <View style={[styles.strip, { backgroundColor: fill }]}>
        <AppText variant="heading" numberOfLines={1} style={[styles.name, { color: ink }]}>
          {isYou(teamId) ? 'Your bid' : name}
        </AppText>
        {game.sharedDevice && (
          <AppText
            variant="heading"
            heading={false}
            accessibilityLabel={`${score} points`}
            style={{ color: ink }}
          >
            {score}
          </AppText>
        )}
      </View>
      <View style={styles.bid}>
        <IconButton
          icon="minus"
          label="Bolder: one year less"
          size={52}
          disabled={!isUp || paused || chosen <= 0}
          onPress={() => setChosen(chosen - 1)}
        />
        <AppText
          variant="title"
          heading={false}
          align="center"
          accessibilityLiveRegion="polite"
          style={styles.years}
        >
          {bidLabel(chosen)}
        </AppText>
        <IconButton
          icon="plus"
          label="Safer: one year more"
          size={52}
          disabled={!isUp || paused || chosen >= most}
          onPress={() => setChosen(chosen + 1)}
        />
      </View>
      <View style={styles.buttons}>
        {view.bid !== null && (
          <Button
            style={styles.flex}
            size="large"
            variant="danger"
            label="Prove it!"
            accessibilityHint={advising ? 'Tells your team' : 'The other team has to name the year'}
            disabled={!isUp || paused}
            onPress={onDoubt}
          />
        )}
        <Button
          style={styles.flex}
          size="large"
          variant={advising ? 'secondary' : 'primary'}
          label={advising ? 'Suggest it' : view.bid === null ? 'Open the bidding' : 'Outbid'}
          accessibilityHint={bidLabel(chosen)}
          disabled={!isUp || paused}
          onPress={() => onBid(chosen)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { borderRadius: radii.sleeve, overflow: 'hidden', backgroundColor: colours.raised },
  waits: { opacity: 0.35 },
  upsideDown: { transform: [{ rotate: '180deg' }] },
  strip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.m,
    paddingVertical: space.xs,
  },
  name: { flex: 1 },
  bid: { flexDirection: 'row', alignItems: 'center', gap: space.xs, padding: space.s },
  years: { flex: 1 },
  buttons: {
    flexDirection: 'row',
    gap: space.s,
    paddingHorizontal: space.s,
    paddingBottom: space.s,
  },
  flex: { flex: 1 },
});
