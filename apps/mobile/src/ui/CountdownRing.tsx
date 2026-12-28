import { useEffect, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Svg, { Line } from 'react-native-svg';

import { colours, fonts } from '../theme';
import { AppText } from './AppText';
import { secondsLeft, SPOKEN_SECONDS } from './countdown';

type Props = {
  /** Both on the server's clock, as in `SessionView`. The phone's own clock may be wrong. */
  deadlineAt: number;
  serverNow: number;
  /** Length of the whole round, for a full ring. */
  totalSeconds: number;
  size?: number;
  onEnd?: () => void;
};

const TICKS = 30;
const URGENT = 5;

/** Marks around a platter that go out one by one. */
export function CountdownRing({ deadlineAt, serverNow, totalSeconds, size = 64, onEnd }: Props) {
  const [seconds, setSeconds] = useState(() => secondsLeft(deadlineAt - serverNow));

  useEffect(() => {
    const endsAt = Date.now() + deadlineAt - serverNow;
    const update = () => setSeconds(secondsLeft(endsAt - Date.now()));
    const soon = setTimeout(update, 0);
    const timer = setInterval(update, 200);
    return () => {
      clearTimeout(soon);
      clearInterval(timer);
    };
  }, [deadlineAt, serverNow]);

  useEffect(() => {
    if (SPOKEN_SECONDS.includes(seconds)) {
      AccessibilityInfo.announceForAccessibility(`${seconds} seconds left`);
    }
  }, [seconds]);

  const over = seconds === 0;
  useEffect(() => {
    if (over) onEnd?.();
    // Only when the time runs out, not when the parent passes a new function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);

  const urgent = seconds <= URGENT;
  const colour = urgent ? colours.bad : colours.signal;
  const lit = Math.ceil((Math.min(seconds, totalSeconds) / totalSeconds) * TICKS);

  return (
    <View
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${seconds} ${seconds === 1 ? 'second' : 'seconds'} left`}
      style={[styles.ring, { width: size, height: size }]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100" style={styles.ticks} aria-hidden>
        {Array.from({ length: TICKS }, (_, index) => (
          <Line
            key={index}
            x1={50}
            y1={2}
            x2={50}
            y2={14}
            stroke={index < lit ? colour : colours.line}
            strokeWidth={5.5}
            transform={`rotate(${(index * 360) / TICKS} 50 50)`}
          />
        ))}
      </Svg>
      <AppText
        allowFontScaling={false}
        style={{
          fontFamily: fonts.display,
          fontSize: size * 0.36,
          lineHeight: size * 0.44,
          letterSpacing: -0.5,
          color: urgent ? colours.bad : colours.text,
        }}
      >
        {seconds}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: 'center', justifyContent: 'center' },
  ticks: { position: 'absolute', top: 0, left: 0 },
});
