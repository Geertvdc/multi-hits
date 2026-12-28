import type { RoomPlayer } from '@multi-hits/protocol';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { colours, motion, radii, space, WIDE } from '../theme';
import { AppText, Icon, PlayerBadge, Tactile } from '../ui';

type Props = {
  players: readonly RoomPlayer[];
  you: string;
  hostId: string;
  jukeboxId: string | null;
  /** Empty places to show, so it is clear that more people are wanted. */
  openPlaces: number;
  /** Shows how many favourites everyone has. */
  showFavourites: boolean;
  /** Host only. */
  onChoose?: (player: RoomPlayer) => void;
};

/** Everybody in the room as the label of a single. Newcomers roll in. */
export function PlayerCrowd({
  players,
  you,
  hostId,
  jukeboxId,
  openPlaces,
  showFavourites,
  onChoose,
}: Props) {
  const wide = useWindowDimensions().width >= WIDE;
  const place = { width: wide ? '16.66%' : '25%' } as const;

  return (
    <View style={styles.crowd}>
      {players.map((player) => {
        const { id, name, colour, online, favouriteCount, wins } = player;
        const isYou = id === you;
        const note = !online
          ? 'Offline'
          : showFavourites
            ? `${favouriteCount} ${favouriteCount === 1 ? 'pick' : 'picks'}`
            : isYou
              ? 'You'
              : null;
        const face = (
          <>
            <PlayerBadge
              name={name}
              colour={colour}
              size="l"
              host={id === hostId}
              jukebox={id === jukeboxId}
              offline={!online}
              you={isYou}
              wins={wins}
            />
            <View style={styles.text}>
              <AppText variant="label" align="center" numberOfLines={1}>
                {name}
              </AppText>
              {note !== null && (
                <AppText variant="small" tone="muted" align="center">
                  {note}
                </AppText>
              )}
            </View>
          </>
        );
        return (
          <View key={id} style={place}>
            <RollIn>
              {onChoose && !isYou ? (
                <Tactile
                  accessibilityRole="button"
                  accessibilityLabel={[
                    name,
                    note,
                    wins > 0 && `won ${wins} ${wins === 1 ? 'game' : 'games'}`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  accessibilityHint="Remove them or give them the music"
                  depth={3}
                  onPress={() => onChoose(player)}
                  faceStyle={styles.player}
                >
                  {face}
                </Tactile>
              ) : (
                <View style={styles.player}>{face}</View>
              )}
            </RollIn>
          </View>
        );
      })}
      {Array.from({ length: openPlaces }, (_, index) => (
        <View key={index} style={place}>
          <View accessible accessibilityLabel="Open place" style={styles.player}>
            <View style={styles.open}>
              <Icon name="plus" size={26} colour={colours.control} />
            </View>
            <AppText variant="small" tone="muted" align="center">
              Who’s next?
            </AppText>
          </View>
        </View>
      ))}
    </View>
  );
}

/** A disc that rolls to its place and settles. */
function RollIn({ children }: { children: ReactNode }) {
  const still = useReducedMotion();
  const away = useSharedValue(still ? 0 : 1);
  const rolling = useAnimatedStyle(() => ({
    opacity: 1 - away.get() * 0.9,
    transform: [
      { translateX: away.get() * 160 },
      { rotate: `${away.get() * 300}deg` },
      { scale: 1 - away.get() * 0.35 },
    ],
  }));

  useEffect(() => {
    away.set(withTiming(0, { duration: motion.reveal, easing: Easing.out(Easing.back(1.4)) }));
  }, [away]);

  return <Animated.View style={rolling}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  crowd: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.m },
  player: { alignItems: 'center', gap: space.xs, paddingHorizontal: 2 },
  text: { alignSelf: 'stretch' },
  open: {
    width: 68,
    height: 68,
    borderRadius: radii.disc,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colours.control,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
