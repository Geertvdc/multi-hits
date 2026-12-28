import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colours, radii, space } from '../theme';
import { AppText, Icon, type IconName } from '../ui';
import { Tactile } from '../ui/Tactile';

const looks = {
  signal: { face: colours.signal, edge: colours.signalEdge, ink: colours.ink, soft: colours.ink },
  paper: { face: colours.paper, edge: colours.paperEdge, ink: colours.ink, soft: colours.ink },
  dark: { face: colours.high, edge: '#0A0807', ink: colours.text, soft: colours.text },
} as const;

type Props = {
  title: string;
  /** One short line about what happens. */
  text: string;
  icon?: IconName;
  look: keyof typeof looks;
  onPress: () => void;
  /** Less room around the text, for small phones. */
  tight?: boolean;
  /** Cuts off a longer text. */
  lines?: number;
  style?: StyleProp<ViewStyle>;
};

/** A large key on the jukebox: what you can do, and for whom it is. */
export function ChoiceCard({
  title,
  text,
  icon,
  look,
  onPress,
  tight = false,
  lines,
  style,
}: Props) {
  const { face, edge, ink, soft } = looks[look];
  return (
    <Tactile
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={text}
      depth={5}
      edge={edge}
      haptic="thud"
      onPress={onPress}
      style={style}
      faceStyle={[styles.face, tight && styles.tight, { backgroundColor: face }]}
    >
      <View style={styles.text}>
        <AppText
          variant="heading"
          heading={false}
          style={[tight && styles.tightTitle, { color: ink }]}
        >
          {title}
        </AppText>
        <AppText variant="small" numberOfLines={lines} style={{ color: soft }}>
          {text}
        </AppText>
      </View>
      {icon && <Icon name={icon} size={24} colour={ink} />}
    </Tactile>
  );
}

const styles = StyleSheet.create({
  face: {
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    minHeight: 72,
    paddingHorizontal: space.m,
    paddingVertical: space.s,
    borderRadius: radii.control,
  },
  tight: { minHeight: 60, paddingHorizontal: space.s, paddingVertical: space.xs },
  tightTitle: { fontSize: 19, lineHeight: 23 },
  text: { flex: 1, minWidth: 0 },
});
