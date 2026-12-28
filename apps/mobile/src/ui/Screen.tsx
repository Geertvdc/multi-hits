import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colours, CONTENT_WIDTH, space } from '../theme';
import { Backdrop } from './Backdrop';

type Props = {
  children: ReactNode;
  /** Stays at the top while the rest scrolls. */
  header?: ReactNode;
  /** Stays at the bottom, within reach of a thumb. Put the main button here. */
  footer?: ReactNode;
  /** Between the background and the content, such as confetti. */
  behind?: ReactNode;
  /** Off for screens that manage their own scrolling or must fit exactly. */
  scroll?: boolean;
  /** Extra style for the content, such as `justifyContent`. */
  style?: StyleProp<ViewStyle>;
};

export function Screen({ children, header, footer, behind, scroll = true, style }: Props) {
  const insets = useSafeAreaInsets();
  const sides = {
    paddingLeft: Math.max(insets.left, space.m),
    paddingRight: Math.max(insets.right, space.m),
  };
  const top = { paddingTop: insets.top + space.s };
  const bottom = { paddingBottom: Math.max(insets.bottom, space.m) };
  const content = [
    styles.column,
    styles.content,
    sides,
    header ? { paddingTop: space.s } : top,
    footer ? { paddingBottom: space.l } : bottom,
    style,
  ];

  return (
    <View style={styles.screen}>
      <Backdrop />
      {behind}
      {header !== undefined && <View style={[styles.column, sides, top]}>{header}</View>}
      {scroll ? (
        <ScrollView
          style={styles.fill}
          contentContainerStyle={[styles.grow, content]}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.fill, content]}>{children}</View>
      )}
      {footer !== undefined && (
        <View style={[styles.column, styles.footer, sides, bottom]}>{footer}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colours.background },
  column: { width: '100%', maxWidth: CONTENT_WIDTH + 2 * space.m, alignSelf: 'center' },
  content: { gap: space.l },
  fill: { flex: 1 },
  grow: { flexGrow: 1 },
  footer: {
    paddingTop: space.s,
    gap: space.xs,
    backgroundColor: colours.background,
    borderTopWidth: 1,
    borderTopColor: colours.line,
  },
});
