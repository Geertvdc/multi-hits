import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { space } from '../theme';
import { AppText, Button, Screen, Vinyl } from '../ui';

export function NotFoundScreen() {
  const router = useRouter();
  return (
    <Screen
      style={styles.screen}
      footer={<Button size="large" label="Back to start" onPress={() => router.replace('/')} />}
    >
      <Vinyl playing={false} size={240} style={styles.record} />
      <View style={styles.text}>
        <AppText variant="display">{'This record\nskipped'}</AppText>
        <AppText tone="muted">
          There is nothing at this address. Check the link, or start over.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { justifyContent: 'center' },
  record: { alignSelf: 'center' },
  text: { gap: space.s },
});
