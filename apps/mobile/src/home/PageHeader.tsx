import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { AppText, IconButton } from '../ui';

/** Way back and title for the pages around the game. Also works when opened from a link. */
export function PageHeader({ title }: { title: string }) {
  const router = useRouter();
  return (
    <View style={styles.header}>
      <IconButton
        icon="back"
        variant="plain"
        label="Back"
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
      <AppText variant="title" style={styles.title}>
        {title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginLeft: -space.s,
    paddingBottom: space.xs,
  },
  title: { flex: 1 },
});
