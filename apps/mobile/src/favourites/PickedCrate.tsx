import type { Song } from '@multi-hits/catalog';
import { useEffect, useRef, type ComponentRef } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';

import { colours, radii, space, WIDE } from '../theme';
import { AppText, haptics, Icon, Sleeve } from '../ui';
import { Tactile } from '../ui/Tactile';

const SIDE = 84;

type Props = {
  songs: readonly Song[];
  min: number;
  max: number;
  onRemove: (id: string) => void;
};

/** The picked songs as small sleeves; tap one to take it out. Empty places show how many fit. */
export function PickedCrate({ songs, min, max, onRemove }: Props) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const before = useRef(songs.length);
  const count = songs.length;
  // A mouse cannot swipe, and there is room for two rows.
  const wide = useWindowDimensions().width >= WIDE;

  useEffect(() => {
    // Keep the newest record and the next free place in view.
    if (count > before.current) {
      scroller.current?.scrollTo({
        x: Math.max(0, (count - 2) * (SIDE + space.s)),
        animated: true,
      });
    }
    before.current = count;
  }, [count]);

  return (
    <ScrollView
      ref={scroller}
      horizontal={!wide}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.crate, wide && styles.wrap]}
      style={styles.bleed}
    >
      {songs.map((song) => (
        <Tactile
          key={song.id}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${song.title} by ${song.artist} from your favourites`}
          depth={3}
          haptic="none"
          onPress={() => {
            haptics.select();
            onRemove(song.id);
          }}
          faceStyle={styles.place}
        >
          <View aria-hidden importantForAccessibility="no-hide-descendants">
            <Sleeve year={song.year} seed={song.id} size={SIDE} />
            <View style={styles.remove}>
              <Icon name="close" size={14} />
            </View>
          </View>
          <AppText variant="small" numberOfLines={1} style={styles.title}>
            {song.title}
          </AppText>
        </Tactile>
      ))}
      {Array.from({ length: Math.max(0, max - count) }, (_, index) => {
        const needed = count + index < min;
        return (
          <View
            key={index}
            aria-hidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.empty, needed && styles.needed]}
          >
            <Icon name="record" size={28} colour={needed ? colours.signal : colours.line} />
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -space.m, flexGrow: 0 },
  crate: { gap: space.s, paddingHorizontal: space.m, paddingVertical: space.xxs, minHeight: 116 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  place: { width: SIDE, gap: space.xxs },
  title: { fontSize: 12, lineHeight: 15 },
  remove: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colours.background,
    borderBottomLeftRadius: radii.control,
  },
  empty: {
    width: SIDE,
    height: SIDE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colours.line,
    borderRadius: radii.sleeve,
  },
  needed: { borderColor: colours.signal },
});
