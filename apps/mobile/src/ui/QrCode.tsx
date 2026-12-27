import { StyleSheet, View } from 'react-native';
import { QRCode } from 'react-qr-code';

import { colours, radii } from '../theme';

type Props = {
  value: string;
  /** What scanning it does. */
  label: string;
  size?: number;
};

export function QrCode({ value, label, size = 200 }: Props) {
  // Scanners need an empty edge of four blocks; a short link has about 29 blocks.
  const edge = Math.ceil((size * 4) / 37);
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.paper, { width: size, height: size, padding: edge }]}
    >
      <QRCode
        value={value}
        size={size - 2 * edge}
        bgColor={colours.paper}
        fgColor={colours.ink}
        level="M"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { backgroundColor: colours.paper, borderRadius: radii.sleeve },
});
