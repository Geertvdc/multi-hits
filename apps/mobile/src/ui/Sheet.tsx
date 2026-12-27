import { useEffect, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colours, CONTENT_WIDTH, motion, radii, space, WIDE } from '../theme';
import { AppText } from './AppText';
import { IconButton } from './IconButton';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

/** A modal that rises from the bottom, or sits in the middle of a wide screen. */
export function Sheet({ visible, title, onClose, children }: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Panel title={title} onClose={onClose}>
        {children}
      </Panel>
    </Modal>
  );
}

function Panel({ title, onClose, children }: Omit<Props, 'visible'>) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  const lift = useSharedValue(1);
  const rising = useAnimatedStyle(() => ({ transform: [{ translateY: lift.get() * 80 }] }));

  useEffect(() => {
    lift.set(withTiming(0, { duration: motion.move, easing: Easing.out(Easing.cubic) }));
  }, [lift]);

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.place, wide && styles.middle]}
    >
      {/* Screen readers use the close button and the back gesture instead. */}
      <Pressable aria-hidden tabIndex={-1} onPress={onClose} style={styles.scrim} />
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.panel,
          wide && styles.widePanel,
          {
            maxHeight: height - insets.top - space.l,
            paddingBottom: wide ? space.l : Math.max(insets.bottom, space.l),
          },
          rising,
        ]}
      >
        <View style={styles.header}>
          <AppText variant="title" style={styles.title}>
            {title}
          </AppText>
          <IconButton icon="close" label="Close" variant="plain" onPress={onClose} />
        </View>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  place: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  middle: { justifyContent: 'center' },
  scrim: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: colours.scrim,
  },
  panel: {
    width: '100%',
    maxWidth: CONTENT_WIDTH,
    paddingTop: space.m,
    backgroundColor: colours.raised,
    borderTopWidth: 6,
    borderTopColor: colours.signal,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
  },
  widePanel: { borderRadius: radii.sheet },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: space.l,
    paddingRight: space.s,
    paddingBottom: space.xs,
  },
  title: { flex: 1 },
  scroll: { flexGrow: 0 },
  content: { paddingHorizontal: space.l, paddingVertical: space.xs, gap: space.m },
});
