import { TEAM_IDS, TEAM_NAMES, type TeamId } from '@multi-hits/game';
import type { PlayerColour } from '@multi-hits/protocol';
import { StyleSheet, View } from 'react-native';

import { colours, playerColours, radii, space, teamColours } from '../theme';
import { AppText, Button, IconButton, PlayerBadge, Tactile } from '../ui';

export interface TeamPickerPlayer {
  readonly id: string;
  readonly name: string;
  readonly colour: PlayerColour;
  readonly team: TeamId;
  readonly offline?: boolean;
}

type Props = {
  players: readonly TeamPickerPlayer[];
  /** Whether this player may be moved from here. */
  canMove: (id: string) => boolean;
  onMove: (id: string, team: TeamId) => void;
  onRemove?: (id: string) => void;
  /** Left out for whoever may not decide about the others. */
  onShuffle?: () => void;
};

const other = (team: TeamId): TeamId => (team === 'A' ? 'B' : 'A');

/** Both teams next to each other, like the two sides of a record. A tap moves someone across. */
export function TeamPicker({ players, canMove, onMove, onRemove, onShuffle }: Props) {
  return (
    <View style={styles.picker}>
      <View style={styles.sides}>
        {TEAM_IDS.map((team) => {
          const { fill, ink } = playerColours[teamColours[team]];
          const members = players.filter((player) => player.team === team);
          return (
            <View key={team} style={styles.side}>
              <View style={[styles.label, { backgroundColor: fill }]}>
                <AppText variant="heading" numberOfLines={1} style={{ color: ink }}>
                  {TEAM_NAMES[team]}
                </AppText>
              </View>
              {members.map(({ id, name, colour, offline }) => {
                const face = (
                  <>
                    <PlayerBadge name={name} colour={colour} size="s" offline={offline} />
                    <AppText variant="strong" numberOfLines={1} style={styles.name}>
                      {name}
                    </AppText>
                  </>
                );
                return (
                  <View key={id} style={styles.member}>
                    {canMove(id) ? (
                      <Tactile
                        accessibilityRole="button"
                        accessibilityLabel={`Move ${name} to ${TEAM_NAMES[other(team)]}`}
                        haptic="select"
                        depth={3}
                        edge="#0A0807"
                        style={styles.name}
                        onPress={() => onMove(id, other(team))}
                        faceStyle={[styles.face, styles.movable]}
                      >
                        {face}
                      </Tactile>
                    ) : (
                      <View style={[styles.face, styles.name]}>{face}</View>
                    )}
                    {onRemove && (
                      <IconButton
                        icon="close"
                        label={`Remove ${name}`}
                        variant="plain"
                        onPress={() => onRemove(id)}
                      />
                    )}
                  </View>
                );
              })}
              {members.length === 0 && (
                <AppText variant="small" tone="muted" style={styles.empty}>
                  Nobody yet
                </AppText>
              )}
            </View>
          );
        })}
      </View>
      {onShuffle && (
        <Button
          variant="secondary"
          icon="replay"
          label="Shuffle the teams"
          disabled={players.length < 2}
          onPress={onShuffle}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: space.s },
  sides: { flexDirection: 'row', gap: space.s },
  side: {
    flex: 1,
    minWidth: 0,
    gap: space.xs,
    paddingBottom: space.xs,
    borderRadius: radii.sleeve,
    overflow: 'hidden',
    backgroundColor: colours.raised,
  },
  label: { paddingHorizontal: space.s, paddingVertical: space.xs },
  member: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xs },
  face: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 48,
    paddingHorizontal: space.xs,
  },
  movable: { borderRadius: radii.control, backgroundColor: colours.high },
  name: { flex: 1, minWidth: 0 },
  empty: { padding: space.s },
});
