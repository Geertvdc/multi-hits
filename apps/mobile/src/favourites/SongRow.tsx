import type { Song } from '@multi-hits/catalog';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { colours, radii, space } from '../theme';
import { AppText, haptics, Icon, Sleeve } from '../ui';
import { Tactile } from '../ui/Tactile';

type RowProps = {
  song: Song;
  picked: boolean;
  /** The crate is full. */
  blocked?: boolean;
  onToggle: (id: string) => void;
};

/** A button and not a checkbox, because browsers then also react to the space bar. */
export const SongRow = memo(function SongRow({
  song,
  picked,
  blocked = false,
  onToggle,
}: RowProps) {
  const name = `${song.title} by ${song.artist}, ${song.year}`;
  return (
    <Tactile
      accessibilityRole="button"
      accessibilityLabel={picked ? `Remove ${name}` : `Add ${name}`}
      disabled={blocked}
      depth={2}
      haptic="none"
      onPress={() => {
        haptics.select();
        onToggle(song.id);
      }}
      faceStyle={[styles.row, blocked && styles.blocked]}
    >
      <View aria-hidden importantForAccessibility="no-hide-descendants">
        <Sleeve year={song.year} seed={song.id} size={56} />
      </View>
      <View style={styles.rowText}>
        <AppText variant="strong" numberOfLines={2}>
          {song.title}
        </AppText>
        <AppText variant="small" tone="muted" numberOfLines={1}>
          {song.artist}
        </AppText>
      </View>
      <View style={[styles.mark, picked && styles.marked]}>
        <Icon
          name={picked ? 'check' : 'plus'}
          size={20}
          colour={picked ? colours.ink : colours.text}
        />
      </View>
    </Tactile>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    paddingVertical: space.xs,
    borderBottomWidth: 1,
    borderBottomColor: colours.high,
  },
  blocked: { opacity: 0.45 },
  rowText: { flex: 1, minWidth: 0 },
  mark: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.control,
    backgroundColor: colours.high,
  },
  marked: { backgroundColor: colours.signal },
});
