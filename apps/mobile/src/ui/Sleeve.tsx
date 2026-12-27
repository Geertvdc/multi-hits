import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import {
  colours,
  decadeTheme,
  motion,
  playerColours,
  radii,
  themedDecade,
  typeScale,
  type PlayerColourName,
} from '../theme';
import { AppText } from './AppText';
import { SleeveArt } from './sleeves/SleeveArt';

const sizes = { s: 84, m: 112, l: 200, xl: 280 } as const;
export type SleeveSize = keyof typeof sizes | number;

/** Smaller sleeves have no room for the title and artist, so show those next to it. */
export const PRINTED_FROM = 180;

type FaceUp = {
  faceDown?: false;
  year: number;
  title?: string;
  artist?: string;
  /** Changes the picture within the decade. Use the song's ID. */
  seed?: string;
  /** False keeps the year blank for now. It is stamped on when this turns true. */
  stamped?: boolean;
};
/** The type has no room for a song, so a hidden sleeve cannot leak one. */
type FaceDown = {
  faceDown: true;
  /** Whose guess it is, when several hidden records are on the table. */
  colour?: PlayerColourName;
};

export type SleeveProps = (FaceUp | FaceDown) & {
  size?: SleeveSize;
  style?: StyleProp<ViewStyle>;
};

export const sleeveSide = (size: SleeveSize): number =>
  typeof size === 'number' ? size : sizes[size];

/** A record sleeve drawn in code. Title and artist are printed on it from `PRINTED_FROM`. */
export function Sleeve({ size = 'm', style, ...props }: SleeveProps) {
  const side = sleeveSide(size);
  const box = [styles.sleeve, { width: side, height: side }, style];

  if (props.faceDown) {
    const owner = props.colour && playerColours[props.colour];
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel="Hidden record"
        style={[box, styles.back, owner && { backgroundColor: owner.fill }]}
      >
        <Svg width={side} height={side} viewBox="0 0 100 100" style={styles.fill} aria-hidden>
          {[47, 41, 35, 29].map((radius) => (
            <Circle
              key={radius}
              cx={50}
              cy={50}
              r={radius}
              stroke={owner ? owner.ink : colours.signalEdge}
              strokeOpacity={owner ? 0.35 : 1}
              strokeWidth={1.2}
              fill="none"
            />
          ))}
        </Svg>
        <AppText
          heading={false}
          allowFontScaling={false}
          style={[
            typeScale.hero,
            { fontSize: side * 0.6, lineHeight: side * 0.72, color: owner?.ink ?? colours.ink },
          ]}
        >
          ?
        </AppText>
      </View>
    );
  }

  const { year, title, artist, seed = `${title}${artist}`, stamped } = props;
  const theme = decadeTheme(year);
  const printed = side >= PRINTED_FROM && title !== undefined;
  const yearSize = printed ? side * 0.29 : side * 0.36;
  const ink = { color: theme.accentInk };
  const printedYear = (
    <AppText
      heading={false}
      allowFontScaling={false}
      numberOfLines={1}
      style={[
        typeScale.hero,
        ink,
        // The digits have no tails, so the line can be as low as the letters.
        { fontSize: yearSize, lineHeight: yearSize * 0.86, letterSpacing: -yearSize * 0.045 },
      ]}
    >
      {year}
    </AppText>
  );

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={[year, title, artist].filter(Boolean).join(', ')}
      style={[box, { backgroundColor: theme.base }]}
    >
      <View style={styles.fill}>
        <SleeveArt decade={themedDecade(year)} seed={seed} width={side} height={side} />
      </View>
      <View style={[styles.band, { backgroundColor: theme.accent, padding: side * 0.04 }]}>
        {stamped === undefined ? printedYear : <Stamp down={stamped}>{printedYear}</Stamp>}
        {printed && (
          <View style={{ marginTop: side * 0.015 }}>
            <AppText variant="strong" numberOfLines={3} maxFontSizeMultiplier={1.2} style={ink}>
              {title}
            </AppText>
            <AppText variant="small" numberOfLines={1} maxFontSizeMultiplier={1.2} style={ink}>
              {artist}
            </AppText>
          </View>
        )}
      </View>
      <View style={styles.sheen} />
    </View>
  );
}

/** Comes down on the sleeve like a rubber stamp. */
function Stamp({ down, children }: { down: boolean; children: ReactNode }) {
  const pressed = useSharedValue(down ? 1 : 0);
  const stamping = useAnimatedStyle(() => ({
    opacity: Math.min(1, pressed.get() * 3),
    transform: [{ scale: 1.7 - pressed.get() * 0.7 }],
  }));
  useEffect(() => {
    if (down)
      pressed.set(withTiming(1, { duration: motion.quick, easing: Easing.in(Easing.quad) }));
  }, [down, pressed]);
  return <Animated.View style={[styles.stamp, stamping]}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  stamp: { alignSelf: 'flex-start', transformOrigin: 'left center' },
  sleeve: { borderRadius: radii.sleeve, overflow: 'hidden', justifyContent: 'flex-end' },
  fill: { position: 'absolute', top: 0, left: 0 },
  back: { backgroundColor: colours.signal, alignItems: 'center', justifyContent: 'center' },
  band: { justifyContent: 'center' },
  /** Light on the folded edges of the cardboard. */
  sheen: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    borderRadius: radii.sleeve,
    borderTopWidth: 1,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderLeftColor: 'rgba(255,255,255,0.25)',
    borderRightColor: 'rgba(0,0,0,0.3)',
  },
});
