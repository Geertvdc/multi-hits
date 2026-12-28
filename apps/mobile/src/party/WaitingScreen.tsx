import { isTimelineMode, type SessionView } from '@multi-hits/game';
import type { RoomView } from '@multi-hits/protocol';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { MODE_NAMES } from '../game';
import { lowerFirst } from '../game/game';
import { roundLabel } from '../game/wording';
import { colourOf, space } from '../theme';
import { AppText, Button, PlayerRow, RecordStage, Screen } from '../ui';
import { LeaveButton } from './HeaderButton';
import type { PartySnapshot } from './PartyClient';
import { nameOf } from './text';

type Props = {
  room: RoomView;
  session: SessionView;
  colours: PartySnapshot['colours'];
  playing: boolean;
  banner?: ReactNode;
  jukebox?: ReactNode;
  onLeave: () => void;
  /** Host only: ends this game, so everybody can play. */
  onBackToLobby?: () => void;
};

/** For someone who came in during a game: watch the scores, play in the next one. */
export function WaitingScreen({
  room,
  session,
  colours,
  playing,
  banner,
  jukebox,
  onLeave,
  onBackToLobby,
}: Props) {
  const { settings, players, endReason, winnerIds } = session;
  const over = endReason !== null;
  const ranking = [...players].sort((a, b) => b.score - a.score);
  const winners = ranking.filter(({ id }) => winnerIds.includes(id)).map(({ name }) => name);
  const hostName = nameOf(room, room.hostId) ?? 'the host';

  return (
    <Screen
      header={
        <View style={styles.header}>
          <LeaveButton onPress={onLeave} />
          <AppText variant="heading" style={styles.flex}>
            Room {room.code}
          </AppText>
        </View>
      }
      footer={
        onBackToLobby && (
          <Button
            size="large"
            label={over ? 'Play again with everyone' : 'Stop this game and start over'}
            variant={over ? 'primary' : 'secondary'}
            onPress={onBackToLobby}
          />
        )
      }
    >
      {banner}
      <RecordStage question={over ? 'Now\nit’s\nyou' : 'You’re\nup\nnext'} playing={playing} />
      <AppText>
        {over
          ? `${winners.join(' and ')} won this one. You’re in as soon as ${hostName} starts again.`
          : 'A game is on right now. You play from the next one; until then, enjoy the music and the scores.'}
      </AppText>
      {jukebox}
      <View>
        <View style={styles.title}>
          <AppText variant="title" style={styles.flex}>
            Scores
          </AppText>
          <AppText variant="label" tone="muted">
            {MODE_NAMES[settings.mode]}, {lowerFirst(roundLabel(session))}
          </AppText>
        </View>
        {ranking.map(({ id, name, score, online }) => (
          <PlayerRow
            key={id}
            name={name}
            colour={colourOf(colours, id)}
            score={score}
            scoreUnit={isTimelineMode(settings.mode) ? 'records' : 'points'}
            active={!over && id === session.activePlayerId}
            offline={!online}
            host={id === room.hostId}
            jukebox={id === room.jukeboxId}
          />
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  title: { flexDirection: 'row', alignItems: 'baseline', gap: space.s, paddingBottom: space.xs },
});
