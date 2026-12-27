import type { ReactElement } from 'react';
import Svg, { Circle, G, Path } from 'react-native-svg';

import { colours } from '../theme';

/** Drawn on a 24 by 24 grid: chunky strokes, or solid shapes for controls and roles. */
const drawings = {
  back: <Path d="M14.5 4.5L7 12l7.5 7.5" />,
  forward: <Path d="M9.5 4.5L17 12l-7.5 7.5" />,
  up: <Path d="M4.5 15L12 7.5l7.5 7.5" />,
  down: <Path d="M4.5 9l7.5 7.5L19.5 9" />,
  close: <Path d="M5.5 5.5l13 13m0-13l-13 13" />,
  plus: <Path d="M12 4v16M4 12h16" />,
  minus: <Path d="M4 12h16" />,
  check: <Path d="M4 12.5l5.5 5.5L20 6.5" />,
  play: <Path d="M7 4.5v15l12.5-7.5z" {...solid()} />,
  pause: <Path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z" {...solid()} />,
  skip: <Path d="M4.5 5v14l10-7zM16 5h3.5v14H16z" {...solid()} />,
  replay: <Path d="M5 5v5h5M5.6 10A7.6 7.6 0 1 1 4.5 14" />,
  crown: <Path d="M3 7.5l4.8 3.6L12 4.5l4.2 6.6L21 7.5 19.2 19H4.8z" {...solid()} />,
  speaker: (
    <G>
      <Path d="M3 9h4.5l5.5-4.5v15L7.5 15H3z" {...solid()} />
      <Path d="M16.5 9a4.5 4.5 0 0 1 0 6M19 6.2a8.4 8.4 0 0 1 0 11.6" />
    </G>
  ),
  offline: (
    <G>
      <Path d="M2.5 9.2A14 14 0 0 1 8 6m5.5-.6a14 14 0 0 1 8 3.8M6 13a9 9 0 0 1 3.5-2.2m5.5.4A9 9 0 0 1 18 13M4 3l16 18" />
      <Circle cx={12} cy={18.5} r={1.6} {...solid()} />
    </G>
  ),
  search: (
    <G>
      <Circle cx={10.5} cy={10.5} r={6.2} />
      <Path d="M15.2 15.2L20.5 20.5" />
    </G>
  ),
  copy: <Path d="M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4" />,
  share: <Path d="M12 15V3.5M7.5 7.5L12 3.5l4.5 4M5 12.5v8h14v-8" />,
  qr: (
    <G>
      <Path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" />
      <Path d="M13 13h3v3h-3zM18 13h3v3h-3zM15.5 18h3v3h-3z" {...solid()} />
    </G>
  ),
  settings: (
    <G>
      <Path d="M4 7h7m6 0h3M4 17h3m6 0h7" />
      <Circle cx={14} cy={7} r={2.6} />
      <Circle cx={10} cy={17} r={2.6} />
    </G>
  ),
  help: (
    <G>
      <Path d="M7.5 8.5a4.5 4.5 0 1 1 6.5 4c-1.4.8-2 1.5-2 3" />
      <Circle cx={12} cy={20} r={1.5} {...solid()} />
    </G>
  ),
  info: (
    <G>
      <Path d="M12 10.5v9M9.5 10.5H12" />
      <Circle cx={12} cy={5.2} r={1.7} {...solid()} />
    </G>
  ),
  warning: (
    <G>
      <Path d="M12 3.5l9.5 16.5h-19z" />
      <Path d="M12 9.5v4.5M12 16.6v.5" />
    </G>
  ),
  record: (
    <G>
      <Circle cx={12} cy={12} r={9} />
      <Circle cx={12} cy={12} r={2.8} {...solid()} />
      <Path d="M12 6.3A5.7 5.7 0 0 1 17.7 12" strokeWidth={1.6} />
    </G>
  ),
  edit: <Path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5z" />,
  trash: <Path d="M4 6.5h16M9 6.5V4h6v2.5M6 6.5l1 13.5h10l1-13.5M10 10.5v6M14 10.5v6" />,
  leave: <Path d="M10.5 4H4.5v16h6M9.5 12h11M16 7.5l4.5 4.5-4.5 4.5" />,
} as const satisfies Record<string, ReactElement>;

function solid() {
  return { fill: 'currentColor', strokeWidth: 0 } as const;
}

export type IconName = keyof typeof drawings;
export const ICON_NAMES = Object.keys(drawings) as readonly IconName[];

type Props = {
  name: IconName;
  size?: number;
  colour?: string;
  /** Only when the icon stands alone. Next to text it is decoration and stays silent. */
  label?: string;
};

export function Icon({ name, size = 22, colour = colours.text, label }: Props) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      color={colour}
      fill="none"
      stroke={colour}
      strokeWidth={2.6}
      strokeLinecap="square"
      strokeLinejoin="miter"
      {...(label === undefined
        ? { 'aria-hidden': true }
        : { accessible: true, accessibilityRole: 'image', accessibilityLabel: label })}
    >
      {drawings[name]}
    </Svg>
  );
}
