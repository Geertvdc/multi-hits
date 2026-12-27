import { memo } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Rect, Stop } from 'react-native-svg';

import { colours, CONTENT_WIDTH, decadeThemes, space, THEMED_DECADES, WIDE } from '../theme';
import { seededRandom } from './sleeves/random';

const SHELF = 250;
const BOARD = 14;
const cardboard = ['#2B2420', '#39302A', '#463A31', '#241E1B', '#574A3E', '#1F1A17'];

/** Grooves in the dark on phones; shelves full of records next to the content on wide screens. */
export function Backdrop() {
  const { width, height } = useWindowDimensions();
  const side = Math.floor((width - CONTENT_WIDTH - 2 * space.l) / 2);
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={styles.backdrop}>
      {width >= WIDE ? (
        <>
          <Shelves width={side} height={height} seed="left" />
          <View style={{ width: width - 2 * side }} />
          <Shelves width={side} height={height} seed="right" mirrored />
        </>
      ) : (
        <Svg width={width} height={360} viewBox="0 0 390 360" preserveAspectRatio="xMaxYMin slice">
          {Array.from({ length: 12 }, (_, index) => (
            <Circle
              key={index}
              cx={352}
              cy={14}
              r={52 + index * 22 + (index % 3) * 5}
              stroke={colours.raised}
              strokeWidth={index % 3 === 0 ? 3 : 1.5}
              fill="none"
            />
          ))}
        </Svg>
      )}
    </View>
  );
}

type ShelvesProps = { width: number; height: number; seed: string; mirrored?: boolean };

const Shelves = memo(function Shelves({ width, height, seed, mirrored = false }: ShelvesProps) {
  const random = seededRandom(seed);
  const shelves = Math.ceil(height / SHELF);
  const spines = Array.from({ length: shelves }, (_, shelf) => {
    const row = [];
    for (let x = 0; x < width;) {
      const thickness = random.between(7, 17);
      const theme = decadeThemes[random.pick(THEMED_DECADES)];
      const bright = random.between(0, 1) < 0.42;
      row.push({
        x,
        thickness,
        top: random.between(16, 38),
        fill: bright ? random.pick([theme.base, theme.base, theme.accent]) : random.pick(cardboard),
        mark: bright ? theme.ink : '#8B7B6B',
        markAt: random.between(0.12, 0.6),
        markLength: random.between(24, 70),
      });
      x += thickness + 1;
    }
    return { y: shelf * SHELF, row };
  });

  return (
    <Svg width={width} height={height}>
      <Defs>
        <LinearGradient
          id={`fade${seed}`}
          x1={mirrored ? '1' : '0'}
          y1="0"
          x2={mirrored ? '0' : '1'}
          y2="0"
        >
          <Stop offset="0" stopColor={colours.background} stopOpacity={0.25} />
          <Stop offset="0.55" stopColor={colours.background} stopOpacity={0.45} />
          <Stop offset="1" stopColor={colours.background} stopOpacity={1} />
        </LinearGradient>
      </Defs>
      <Rect width={width} height={height} fill="#0C0A09" />
      {spines.map(({ y, row }) => (
        <G key={y}>
          {row.map(({ x, thickness, top, fill, mark, markAt, markLength }) => {
            const tall = SHELF - BOARD - top;
            return (
              <G key={x}>
                <Rect x={x} y={y + top} width={thickness} height={tall} fill={fill} />
                <Rect
                  x={x + thickness / 2 - 1.2}
                  y={y + top + tall * markAt}
                  width={2.4}
                  height={markLength}
                  fill={mark}
                  opacity={0.6}
                />
              </G>
            );
          })}
          <Rect y={y + SHELF - BOARD} width={width} height={BOARD} fill="#3A2B20" />
          <Rect y={y + SHELF - BOARD} width={width} height={2} fill="#5C4633" />
        </G>
      ))}
      <Rect width={width} height={height} fill={`url(#fade${seed})`} />
    </Svg>
  );
});

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    overflow: 'hidden',
    pointerEvents: 'none',
  },
});
