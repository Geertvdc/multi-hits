import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { colours } from '../theme';

type Props = { count: number; /** Empty places to show as well. */ max?: number; size?: number };

/** Tokens drawn as the adapters that go into the middle of a single. */
export function TokenPips({ count, max = count, size = 18 }: Props) {
  const label = `${count} ${count === 1 ? 'token' : 'tokens'}`;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', gap: 3 }}
    >
      {Array.from({ length: Math.max(count, max) }, (_, index) => (
        <Svg key={index} width={size} height={size} viewBox="0 0 20 20" aria-hidden>
          {index < count ? (
            <>
              <Circle cx={10} cy={10} r={9.5} fill={colours.signal} />
              <Path
                d="M10 3.5a6.5 6.5 0 0 1 5.6 3.3M15.6 13.3a6.5 6.5 0 0 1-11.2 0M4.4 6.8A6.5 6.5 0 0 1 10 3.5"
                stroke={colours.ink}
                strokeWidth={1.6}
                fill="none"
              />
              <Circle cx={10} cy={10} r={2.2} fill={colours.ink} />
            </>
          ) : (
            <Circle
              cx={10}
              cy={10}
              r={8.7}
              stroke={colours.control}
              strokeWidth={1.5}
              fill="none"
            />
          )}
        </Svg>
      ))}
    </View>
  );
}
