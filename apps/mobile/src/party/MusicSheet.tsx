import type { RoomView } from '@multi-hits/protocol';
import { StyleSheet, View } from 'react-native';

import { colours, HIT, radii, space } from '../theme';
import { AppText, Icon, PlayerBadge, Sheet, Tactile } from '../ui';

type Props = {
  room: RoomView;
  visible: boolean;
  onClose: () => void;
  onChoose: (playerId: string | null) => void;
};

/** Host only: which phone plays the music. */
export function MusicSheet({ room, visible, onClose, onChoose }: Props) {
  const phones = room.players.filter(({ online, canPlayMusic }) => online && canPlayMusic);
  const choose = (playerId: string | null) => {
    if (playerId !== room.jukeboxId || playerId === null) onChoose(playerId);
    onClose();
  };

  return (
    <Sheet visible={visible} title="Who plays the music?" onClose={onClose}>
      <AppText tone="muted">
        {phones.length === 0
          ? 'Nobody is here with the Multi Hits app yet. One phone with the app and Spotify Premium can play the songs; a browser can’t.'
          : 'Pick a phone with Spotify Premium, and connect it to a loud speaker.'}
      </AppText>
      <View accessibilityRole="radiogroup" style={styles.options}>
        {phones.map(({ id, name, colour }) => (
          <Option key={id} label={name} chosen={id === room.jukeboxId} onPress={() => choose(id)}>
            <PlayerBadge name={name} colour={colour} />
          </Option>
        ))}
        <Option
          label="Play without music from the app"
          chosen={room.jukeboxId === null}
          onPress={() => choose(null)}
        >
          <View style={styles.none}>
            <Icon name="close" size={22} colour={colours.textMuted} />
          </View>
        </Option>
      </View>
    </Sheet>
  );
}

type OptionProps = {
  label: string;
  chosen: boolean;
  onPress: () => void;
  children: React.ReactNode;
};

function Option({ label, chosen, onPress, children }: OptionProps) {
  return (
    <Tactile
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={chosen}
      depth={2}
      haptic="select"
      onPress={onPress}
      faceStyle={[styles.option, chosen && styles.chosen]}
    >
      {children}
      <AppText variant="strong" style={styles.label}>
        {label}
      </AppText>
      {chosen && <Icon name="check" colour={colours.signal} />}
    </Tactile>
  );
}

const styles = StyleSheet.create({
  options: { gap: space.xs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: 64,
    paddingHorizontal: space.s,
    borderRadius: radii.control,
    borderWidth: 2,
    borderColor: colours.line,
    backgroundColor: colours.raised,
  },
  chosen: { borderColor: colours.signal },
  label: { flex: 1 },
  none: {
    width: HIT,
    height: HIT,
    borderRadius: radii.disc,
    backgroundColor: colours.high,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
