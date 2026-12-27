import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { typeScale } from '../theme';
import { AppText } from './AppText';
import { Vinyl } from './Vinyl';

type Props = {
  /** Two or three short lines, such as `'Where\ndoes\nit go?'`. */
  question: string;
  /** Replaces the question once the player has chosen, such as "Between 1984 and 1991". */
  claim?: string | null;
  playing: boolean;
  /** Smaller when there is more to do below the record. */
  maxSize?: number;
};

/** Width of the longest word we print, "Between", in letter heights. */
const LONGEST_WORD = 4.95;

/** The question in poster lettering over the turning record, which runs off the screen. */
export function RecordStage({ question, claim = null, playing, maxSize = 300 }: Props) {
  const window = useWindowDimensions();
  const [width, setWidth] = useState(0);
  // Gives way on small phones, so the crate below stays in view.
  const size = Math.round(Math.min(maxSize, width * 0.84, window.height * 0.36));
  const scale = size / 300;
  /** Up to the label of the record. */
  const room = width - 0.49 * size - 12;
  const claimSize = Math.min(46, room / LONGEST_WORD, size / 3.15);
  /** From our edge to that of the screen, where the record is cut off. */
  const margin = Math.max(0, (window.width - width) / 2);

  return (
    <View
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.stage, { height: size }]}
    >
      {width > 0 && (
        <>
          {/* Cut off here, or browsers scroll sideways to whatever gets the focus. */}
          <View pointerEvents="none" style={[styles.clip, { right: -margin }]}>
            <Vinyl
              size={size}
              playing={playing}
              tonearm={false}
              style={[styles.record, { right: margin - 0.21 * size }]}
            />
          </View>
          <View accessibilityLiveRegion="polite" style={{ maxWidth: room + 12 + size * 0.1 }}>
            {claim === null ? (
              <AppText
                variant="hero"
                maxFontSizeMultiplier={1}
                accessibilityLabel={question.replaceAll('\n', ' ')}
                style={{
                  fontSize: typeScale.hero.fontSize! * scale,
                  lineHeight: typeScale.hero.lineHeight! * scale,
                }}
              >
                {question}
              </AppText>
            ) : (
              <AppText
                variant="display"
                maxFontSizeMultiplier={1}
                tone="signal"
                style={{
                  fontSize: claimSize,
                  lineHeight: claimSize * 1.05,
                  // Breaks before the first year, also where there is room for more.
                  maxWidth: Math.min(room, claimSize * 6),
                }}
              >
                {claim}
              </AppText>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { justifyContent: 'center' },
  clip: { position: 'absolute', top: 0, bottom: 0, left: 0, overflow: 'hidden' },
  record: { position: 'absolute', top: 0 },
});
