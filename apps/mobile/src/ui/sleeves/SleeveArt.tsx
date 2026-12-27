import { memo, useId } from 'react';
import Svg, { G, Rect } from 'react-native-svg';

import { decadeThemes, type Decade } from '../../theme';
import { patterns } from './patterns';
import { seededRandom } from './random';

type Props = {
  decade: Decade;
  /** Any text, such as a song ID. The same seed gives the same picture. */
  seed: string;
  width: number;
  height: number;
};

/** Only the drawing, without text. Decorative, so screen readers skip it. */
export const SleeveArt = memo(function SleeveArt({ decade, seed, width, height }: Props) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  const theme = decadeThemes[decade];
  const random = seededRandom(`${decade}:${seed}`);
  const mirrored = random.pick([true, false]);
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 100 100"
      preserveAspectRatio="xMidYMin slice"
      aria-hidden
    >
      <Rect width={100} height={100} fill={theme.base} />
      <G transform={mirrored ? 'translate(100 0) scale(-1 1)' : undefined}>
        {patterns[decade](random, theme, `s${id}`)}
      </G>
    </Svg>
  );
});
