import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colours, HIT, motion, playerColours, radii, space, type PlayerColourName } from '../theme';
import { AppText } from './AppText';
import { haptics } from './haptics';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { PlayerBadge, type PlayerIdentity } from './PlayerBadge';
import { Sleeve } from './Sleeve';
import { onSpace } from './spaceKey';
import { gapLabel, sleeveSizeFor, stepsAside } from './timelineSlots';

export type TimelineSong = {
  readonly id: string;
  readonly year: number;
  readonly title: string;
  readonly artist: string;
};

export type TimelineMarker = PlayerIdentity & {
  readonly slot: number;
  /**
   * `placement` opens the gap and puts the hidden record in it; `challenge` is a bet on a gap;
   * `suggestion` is what a teammate would do.
   */
  readonly kind: 'placement' | 'challenge' | 'suggestion';
};

type Props = {
  /** Oldest first. */
  songs: readonly TimelineSong[];
  /** Gaps that can be chosen now. */
  openSlots?: readonly number[];
  selectedSlot?: number | null;
  /** Puts this player's badge and colour on the record in the selected gap. */
  selectedBy?: PlayerIdentity;
  markers?: readonly TimelineMarker[];
  onSelectSlot?: (slot: number) => void;
  /** The song that was just revealed. It gets a bright edge and scrolls into view. */
  highlightId?: string;
  /** Whose records these are, such as "Anna's records". */
  label?: string;
  /** Lets the crate run to the edges of a `Screen`. Turn off inside a sheet or a narrower box. */
  bleed?: boolean;
};

const NONE: readonly never[] = [];
/** How far records move aside on each side of an opened gap. */
const ASIDE = 32;
/** Room at both ends, so records can move aside for two opened gaps. */
const END = 2 * ASIDE;

/** A crate of records in order of year. Tap a gap to put the hidden record there. */
export function Timeline({
  songs,
  openSlots = NONE,
  selectedSlot = null,
  selectedBy,
  markers = NONE,
  onSelectSlot,
  highlightId,
  label = 'Records',
  bleed = true,
}: Props) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const placed = useRef(false);
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [scrollX, setScrollX] = useState(0);

  const side = sleeveSizeFor(width);
  const step = side + HIT;
  const contentWidth = 2 * END + HIT + songs.length * step;
  const furthest = Math.max(0, contentWidth - width);

  const years = useMemo(() => songs.map(({ year }) => year), [songs]);
  const placements = markers.filter(({ kind }) => kind === 'placement').map(({ slot }) => slot);
  const opened = [...new Set(selectedSlot === null ? placements : [...placements, selectedSlot])];

  const highlighted = songs.findIndex(({ id }) => id === highlightId);
  const focus =
    highlighted >= 0 ? highlighted + 0.5 : (selectedSlot ?? placements[0] ?? songs.length / 2);

  useEffect(() => {
    if (width === 0) return;
    const x = END + HIT / 2 + focus * step - width / 2;
    scroller.current?.scrollTo({
      x: Math.min(furthest, Math.max(0, x)),
      animated: placed.current && !still,
    });
    placed.current = true;
  }, [focus, step, width, furthest, still]);

  const browse = (direction: 1 | -1) =>
    scroller.current?.scrollTo({
      x: Math.min(furthest, Math.max(0, scrollX + direction * Math.max(step, width * 0.7))),
      animated: !still,
    });

  return (
    <View
      accessibilityRole={openSlots.length > 0 ? 'radiogroup' : 'list'}
      accessibilityLabel={label}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={bleed && styles.bleed}
    >
      <View style={[styles.header, bleed && styles.indent]}>
        <AppText variant="strong" style={styles.title} numberOfLines={1}>
          {label}
        </AppText>
        {furthest > 0 && (
          <View style={styles.arrows}>
            <IconButton
              icon="back"
              label="Older records"
              variant="plain"
              disabled={scrollX <= 1}
              onPress={() => browse(-1)}
            />
            <IconButton
              icon="forward"
              label="Newer records"
              variant="plain"
              disabled={scrollX >= furthest - 1}
              onPress={() => browse(1)}
            />
          </View>
        )}
      </View>

      <View>
        <View style={[styles.shelf, { top: SHELF_TOP + side }]} />
        {width > 0 && (
          <ScrollView
            ref={scroller}
            horizontal
            showsHorizontalScrollIndicator={false}
            scrollEventThrottle={32}
            onScroll={(event) => setScrollX(event.nativeEvent.contentOffset.x)}
            contentContainerStyle={styles.crate}
          >
            {Array.from({ length: songs.length + 1 }, (_, slot) => {
              const song = songs[slot];
              return [
                <Aside key={`gap-${slot}`} steps={stepsAside(slot, opened)} front>
                  <Gap
                    label={gapLabel(years, slot)}
                    side={side}
                    open={openSlots.includes(slot)}
                    selected={selectedSlot === slot}
                    selectedBy={selectedBy}
                    markers={markers.filter((marker) => marker.slot === slot)}
                    onPress={() => onSelectSlot?.(slot)}
                  />
                </Aside>,
                song && (
                  <Aside key={song.id} steps={stepsAside(slot + 0.5, opened)}>
                    <Record song={song} side={side} highlighted={song.id === highlightId} />
                  </Aside>
                ),
              ];
            })}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

/** Slides its children away from opened gaps. */
function Aside({
  steps,
  front = false,
  children,
}: {
  steps: number;
  front?: boolean;
  children: ReactNode;
}) {
  const x = useSharedValue(steps * ASIDE);
  const sliding = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }] }));
  useEffect(() => {
    x.set(
      withTiming(steps * ASIDE, { duration: motion.move, easing: Easing.out(Easing.back(1.4)) }),
    );
  }, [steps, x]);
  return <Animated.View style={[front && styles.front, sliding]}>{children}</Animated.View>;
}

function Record({
  song,
  side,
  highlighted,
}: {
  song: TimelineSong;
  side: number;
  highlighted: boolean;
}) {
  return (
    <View style={{ width: side, paddingTop: SHELF_TOP }}>
      {highlighted && (
        <View
          style={[styles.highlight, { top: SHELF_TOP - 5, width: side + 10, height: side + 10 }]}
        />
      )}
      <Sleeve year={song.year} title={song.title} artist={song.artist} seed={song.id} size={side} />
      {/* The sleeve already reads these out. */}
      <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.caption}>
        <AppText variant="small" numberOfLines={2} maxFontSizeMultiplier={1.4}>
          {song.title}
        </AppText>
        <AppText variant="small" tone="muted" numberOfLines={1} maxFontSizeMultiplier={1.4}>
          {song.artist}
        </AppText>
      </View>
    </View>
  );
}

type GapProps = {
  label: string;
  side: number;
  open: boolean;
  selected: boolean;
  selectedBy: PlayerIdentity | undefined;
  markers: readonly TimelineMarker[];
  onPress: () => void;
};

function Gap({ label, side, open, selected, selectedBy, markers, onPress }: GapProps) {
  const placement = markers.find(({ kind }) => kind === 'placement');
  const challenges = markers.filter(({ kind }) => kind === 'challenge');
  const suggestions = markers.filter(({ kind }) => kind === 'suggestion');
  const holdsRecord = selected || placement !== undefined;
  const holder = placement ?? (selected ? selectedBy : undefined);
  const recordSide = Math.round(Math.min(HIT + 2 * ASIDE - 14, side));
  const spoken = [
    label,
    placement && `placed by ${placement.name}`,
    ...challenges.map(({ name }) => `${name} bets on this`),
    ...suggestions.map(({ name }) => `${name} would say this`),
  ]
    .filter(Boolean)
    .join(', ');

  const content = (
    <>
      {holdsRecord ? (
        <DroppedRecord side={recordSide} fromBottom={side - recordSide} colour={holder?.colour} />
      ) : (
        <>
          <View
            style={[styles.slit, { height: side - 8 }, open ? styles.slitOpen : styles.slitClosed]}
          />
          {open && (
            <View style={styles.plus}>
              <Icon name="plus" size={18} colour={colours.ink} />
            </View>
          )}
        </>
      )}
      <View style={styles.markers}>
        {holder && <PlayerBadge name={holder.name} colour={holder.colour} size="s" />}
        {challenges.map((marker) => (
          <View key={marker.name} style={styles.challenge}>
            <PlayerBadge name={marker.name} colour={marker.colour} size="s" />
            {/* A stake pointing at the exact gap. */}
            <View style={[styles.stake, { borderTopColor: playerColours[marker.colour].fill }]} />
          </View>
        ))}
        {suggestions.map((marker, index) => (
          <View
            key={marker.name}
            style={[styles.suggestion, (index > 0 || holder !== undefined) && styles.overlapping]}
          >
            <PlayerBadge name={marker.name} colour={marker.colour} size="s" />
          </View>
        ))}
      </View>
    </>
  );
  const shape = [styles.gap, { height: SHELF_TOP + side }];

  if (!open && !selected) {
    // An empty gap that cannot be chosen says nothing new to a screen reader.
    if (markers.length === 0) return <View style={shape}>{content}</View>;
    return (
      <View accessible accessibilityRole="image" accessibilityLabel={spoken} style={shape}>
        {content}
      </View>
    );
  }
  const choose = () => {
    haptics.select();
    onPress();
  };
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={spoken}
      aria-checked={selected}
      onPress={choose}
      onKeyDown={onSpace(choose)}
      style={({ pressed }) => [shape, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

/** The hidden record falling into the crate. Wider than the gap, which has moved open by then. */
function DroppedRecord({
  side,
  fromBottom,
  colour,
}: {
  side: number;
  fromBottom: number;
  colour?: PlayerColourName;
}) {
  const height = useSharedValue(1);
  const falling = useAnimatedStyle(() => ({
    opacity: 1 - height.get() * 0.8,
    transform: [{ translateY: height.get() * -44 }, { rotate: `${height.get() * -8}deg` }],
  }));
  useEffect(() => {
    height.set(withTiming(0, { duration: motion.move, easing: Easing.out(Easing.back(1.6)) }));
  }, [height]);
  return (
    <Animated.View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.dropped,
        { width: side, height: side, left: (HIT - side) / 2, top: SHELF_TOP + fromBottom },
        falling,
      ]}
    >
      <Sleeve faceDown size={side} colour={colour} />
    </Animated.View>
  );
}

/** Space above the records for player markers. */
const SHELF_TOP = 24;

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -space.m },
  indent: { paddingHorizontal: space.m },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: HIT },
  title: { flex: 1 },
  arrows: { flexDirection: 'row' },
  crate: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: END,
    paddingBottom: space.xs,
  },
  shelf: { position: 'absolute', left: 0, right: 0, height: 5, backgroundColor: '#5C4633' },
  front: { zIndex: 1 },
  highlight: {
    position: 'absolute',
    left: -5,
    backgroundColor: colours.signal,
    borderRadius: radii.sleeve + 2,
  },
  caption: { paddingTop: space.s, gap: 1 },
  gap: { width: HIT, alignItems: 'center', justifyContent: 'center', paddingTop: SHELF_TOP },
  pressed: { transform: [{ scale: 0.92 }] },
  slit: { position: 'absolute', bottom: 0, width: 0, borderLeftWidth: 2 },
  slitOpen: { borderColor: colours.signal, borderStyle: 'dashed' },
  slitClosed: { borderColor: colours.line, borderStyle: 'solid', opacity: 0 },
  plus: {
    width: 32,
    height: 32,
    borderRadius: radii.disc,
    backgroundColor: colours.signal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dropped: { position: 'absolute' },
  markers: { position: 'absolute', top: 0, alignItems: 'center', gap: 2 },
  challenge: { alignItems: 'center' },
  suggestion: { borderRadius: radii.disc, borderWidth: 2, borderColor: colours.paper },
  /** Up to eleven teammates can agree on one gap. */
  overlapping: { marginTop: -20 },
  stake: {
    width: 0,
    height: 0,
    marginTop: -2,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
