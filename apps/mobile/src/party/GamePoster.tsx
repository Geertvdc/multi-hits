import type { RoomView } from '@multi-hits/protocol';
import { StyleSheet, View } from 'react-native';

import { colours, decadeTheme, radii, space, THEMED_DECADES } from '../theme';
import { AppText, Button } from '../ui';
import { settingsText } from './text';

type Props = {
  room: RoomView;
  /** Host only. */
  onChange?: () => void;
};

/** The next game as a printed gig poster, with a stripe for every decade that is in it. */
export function GamePoster({ room, onChange }: Props) {
  const { title, length, time, songs } = settingsText(room);
  const { decades, mode } = room.settings;
  const stripes = mode === 'whose' || decades.length === 0 ? THEMED_DECADES : decades;

  return (
    <View style={styles.poster}>
      <View style={styles.stripes} aria-hidden>
        {stripes.map((decade) => (
          <View
            key={decade}
            style={[styles.stripe, { backgroundColor: decadeTheme(decade).base }]}
          />
        ))}
      </View>
      <View style={styles.text}>
        <AppText variant="small" tone="ink">
          Tonight’s game
        </AppText>
        <AppText variant="display" tone="ink">
          {title}
        </AppText>
        <AppText variant="strong" tone="ink">
          {length}. {time}.
        </AppText>
        <AppText variant="label" tone="ink">
          {songs}
        </AppText>
      </View>
      {onChange && (
        <View style={styles.change}>
          <Button variant="secondary" icon="settings" label="Change the game" onPress={onChange} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  poster: {
    backgroundColor: colours.paper,
    borderRadius: radii.sleeve,
    overflow: 'hidden',
  },
  stripes: { flexDirection: 'row', height: 18 },
  stripe: { flex: 1 },
  text: { padding: space.m, gap: space.xxs },
  change: { paddingHorizontal: space.m, paddingBottom: space.m },
});
