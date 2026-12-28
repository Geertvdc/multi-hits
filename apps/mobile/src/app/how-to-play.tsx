import type { Mode } from '@multi-hits/game';
import { useLocalSearchParams } from 'expo-router';

import { HowToPlayScreen } from '../help';

/** `/how-to-play?mode=whose` opens the explanation of that mode. */
export default function HowToPlay() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  return (
    <HowToPlayScreen mode={mode === 'year' || mode === 'whose' ? (mode as Mode) : 'timeline'} />
  );
}
