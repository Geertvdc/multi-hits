import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { colours, decadeTheme, radii, themedDecade, typeScale } from '../theme';
import { AppText } from './AppText';
import { SleeveArt } from './sleeves/SleeveArt';

const sizes = { s: 84, m: 112, l: 200, xl: 280 } as const;
export type SleeveSize = keyof typeof sizes | number;

type FaceUp = {
  faceDown?: false;
  year: number;
  title?: string;
  artist?: string;
  /** Changes the picture within the decade. Use the song's ID. */
  seed?: string;
};
/** The type has no room for a song, so a hidden sleeve cannot leak one. */
type FaceDown = { faceDown: true };

export type SleeveProps = (FaceUp | FaceDown) & {
  size?: SleeveSize;
  style?: StyleProp<ViewStyle>;
};

export const sleeveSide = (size: SleeveSize): number =>
  typeof size === 'number' ? size : sizes[size];

/** A record sleeve drawn in code. Title and artist are printed on it from 180 points wide. */
export function Sleeve({ size = 'm', style, ...props }: SleeveProps) {
  const side = sleeveSide(size);
  const box = [styles.sleeve, { width: side, height: side }, style];

  if (props.faceDown) {
    return (
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel="Hidden record"
        style={[box, styles.back]}
      >
        <Svg width={side} height={side} viewBox="0 0 100 100" style={styles.fill} aria-hidden>
          {[47, 41, 35, 29].map((radius) => (
            <Circle
              key={radius}
              cx={50}
              cy={50}
              r={radius}
              stroke={colours.signalEdge}
              strokeWidth={1.2}
              fill="none"
            />
          ))}
        </Svg>
        <AppText
          heading={false}
          allowFontScaling={false}
          tone="ink"
          style={[typeScale.hero, { fontSize: side * 0.6, lineHeight: side * 0.72 }]}
        >
          ?
        </AppText>
      </View>
    );
  }

  const { year, title, artist, seed = `${title}${artist}` } = props;
  const theme = decadeTheme(year);
  const printed = side >= 180 && title !== undefined;
  const yearSize = printed ? side * 0.29 : side * 0.36;
  const ink = { color: theme.accentInk };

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
        {printed && (
          <View style={{ marginTop: side * 0.015 }}>
            <AppText variant="strong" numberOfLines={2} maxFontSizeMultiplier={1.2} style={ink}>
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

const styles = StyleSheet.create({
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
