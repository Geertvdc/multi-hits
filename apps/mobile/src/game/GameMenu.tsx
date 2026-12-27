import { isTimelineMode, ROPE_STEPS } from '@multi-hits/game';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { AppText, Button, PlayerRow, Sheet, Timeline } from '../ui';
import { type Game, listNames } from './game';
import { scoreUnit } from './mix';
import { ranking } from './Results';

const LEAVE_TITLE = 'Leave the game?';

type Props = { game: Game; visible: boolean; onClose: () => void };

/** Scores, everyone's records, and the ways out. */
export function GameMenu({ game, visible, onClose }: Props) {
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setLeaving(false);
    onClose();
  };
  return (
    // One sheet for both: iOS cannot open a second one while the first is still closing.
    <Sheet visible={visible} title={leaving ? LEAVE_TITLE : 'Scores'} onClose={close}>
      {leaving ? (
        <LeaveChoice sharedDevice={game.sharedDevice} onLeave={game.onLeave} onStay={close} />
      ) : (
        <Scores game={game} onLeave={() => setLeaving(true)} onClose={close} />
      )}
    </Sheet>
  );
}

type LeaveProps = {
  visible: boolean;
  sharedDevice: boolean;
  onLeave: () => void;
  onStay: () => void;
};

export function LeaveSheet({ visible, sharedDevice, onLeave, onStay }: LeaveProps) {
  return (
    <Sheet visible={visible} title={LEAVE_TITLE} onClose={onStay}>
      <LeaveChoice {...{ sharedDevice, onLeave, onStay }} />
    </Sheet>
  );
}

function LeaveChoice({ sharedDevice, onLeave, onStay }: Omit<LeaveProps, 'visible'>) {
  return (
    <>
      <AppText>
        {sharedDevice
          ? 'The game is saved on this phone. You can continue it later.'
          : 'The others play on without you.'}
      </AppText>
      <Button
        variant="danger"
        label="Leave"
        icon="leave"
        onPress={() => {
          onStay();
          onLeave();
        }}
      />
      <Button variant="quiet" label="Keep playing" onPress={onStay} />
    </>
  );
}

function Scores({
  game,
  onLeave,
  onClose,
}: {
  game: Game;
  onLeave: () => void;
  onClose: () => void;
}) {
  const { view, identity, isYou, whose, can, send, paused } = game;
  const isTimeline = isTimelineMode(view.settings.mode);
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <>
      <AppText tone="muted">
        {isTimeline
          ? `First to ${view.settings.songsToWin} records wins. Tap a ${view.teams.length > 0 ? 'team' : 'player'} to see their records.`
          : view.settings.mode === 'tugOfWar'
            ? `These are the steps each team has pulled. ${ROPE_STEPS} ahead wins, or the lead after ${view.settings.rounds} rounds.`
            : `The most points after ${view.settings.rounds} rounds wins. If it’s level, an encore decides.`}
      </AppText>
      <View>
        {ranking(view.players).map(({ player }) => {
          const { id, score, tokens, online, timeline } = player;
          const isOpen = openId === id;
          const members = view.teams.find((team) => team.id === id)?.members;
          return (
            <View key={id}>
              <PlayerRow
                {...identity(id)}
                you={isYou(id)}
                offline={!online}
                active={id === view.activePlayerId}
                score={score}
                scoreUnit={scoreUnit(view.settings.mode)}
                tokens={isTimeline ? tokens : undefined}
                onPress={isTimeline ? () => setOpenId(isOpen ? null : id) : undefined}
                accessibilityHint={isOpen ? 'Hides the records' : 'Shows the records'}
              />
              {members && members.length > 0 && (
                <AppText variant="small" tone="muted" style={styles.members}>
                  {listNames(members.map(({ name }) => name))}
                </AppText>
              )}
              {isOpen && (
                <View style={styles.crate}>
                  <Timeline bleed={false} label={`${whose(id)} records`} songs={timeline} />
                </View>
              )}
            </View>
          );
        })}
      </View>
      {can('skipSong') && (
        <Button
          variant="secondary"
          icon="skip"
          label="Replace this song"
          accessibilityHint="For a song that will not play. It costs nobody anything"
          disabled={paused}
          onPress={() => {
            send({ type: 'skipSong' });
            onClose();
          }}
        />
      )}
      <Button variant="quiet" label="Leave the game" onPress={onLeave} />
    </>
  );
}

const styles = StyleSheet.create({
  crate: { paddingVertical: space.s },
  members: { paddingTop: space.xs },
});
