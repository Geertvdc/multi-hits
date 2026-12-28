import { StyleSheet, View } from 'react-native';

import { decadeThemes, fonts, radii, space, type Decade } from '../theme';
import { AppText } from './AppText';

type Props = { code: string; size?: number };

const DECADES: readonly Decade[] = [1950, 1960, 1990, 2010, 1970, 2020];
const TILT = [-3, 2, -1.5, 3];

/** The code to join, big enough to read across a room. Spelled out by screen readers. */
export function RoomCode({ code, size = 72 }: Props) {
  const letters = Array.from(code.toUpperCase());
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Room code: ${letters.join(', ')}`}
      style={styles.code}
    >
      {letters.map((letter, index) => {
        const theme = decadeThemes[DECADES[index % DECADES.length]!];
        return (
          <View
            key={index}
            style={[
              styles.letter,
              {
                width: size,
                height: size * 1.18,
                backgroundColor: theme.base,
                transform: [{ rotate: `${TILT[index % TILT.length]}deg` }],
              },
            ]}
          >
            <AppText
              allowFontScaling={false}
              style={{
                fontFamily: fonts.display,
                fontSize: size * 0.82,
                lineHeight: size,
                color: theme.ink,
              }}
            >
              {letter}
            </AppText>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  code: { flexDirection: 'row', justifyContent: 'center', gap: space.xxs },
  letter: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.sleeve },
});
