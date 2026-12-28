import type { Mode } from '@multi-hits/game';
import { useLocalSearchParams } from 'expo-router';

import { MODE_NAMES } from '../game';
import { HowToPlayScreen } from '../help';

/** `/how-to-play?mode=whose` opens the explanation of that mode. */
export default function HowToPlay() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  return (
    <HowToPlayScreen
      mode={mode !== undefined && mode in MODE_NAMES ? (mode as Mode) : 'timeline'}
    />
  );
}
