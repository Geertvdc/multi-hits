import { StyleSheet, View } from 'react-native';

import { playerColours, space, typeScale, type PlayerColourName } from '../theme';
import { AppText } from '../ui';

type Props = {
  /** One or two short lines in poster lettering. */
  lines: readonly string[];
  colour: PlayerColourName;
  fontSize: number;
  /** Less cardboard around the letters. */
  slim?: boolean;
};

/** A strip in a player's colour, from one edge of the screen to the other. */
export function Nameplate({ lines, colour, fontSize, slim = false }: Props) {
  const { fill, ink } = playerColours[colour];
  return (
    <View style={styles.strip}>
      <View style={[styles.plate, slim && styles.slim, { backgroundColor: fill }]}>
        <AppText
          variant="hero"
          numberOfLines={lines.length}
          maxFontSizeMultiplier={1}
          accessibilityLabel={lines.join(' ')}
          style={[
            typeScale.hero,
            {
              fontSize,
              lineHeight: fontSize * (lines.length > 1 ? 1.02 : 1.15),
              letterSpacing: fontSize * -0.035,
              color: ink,
            },
          ]}
        >
          {lines.join('\n')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  /** Room for the tilt. */
  strip: { marginHorizontal: -space.m, paddingVertical: space.s, overflow: 'hidden' },
  plate: {
    paddingHorizontal: space.l,
    paddingVertical: space.m,
    transform: [{ rotate: '-2deg' }, { scaleX: 1.04 }],
  },
  slim: { paddingVertical: space.s },
});
