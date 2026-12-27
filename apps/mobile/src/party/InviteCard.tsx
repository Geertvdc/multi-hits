import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { space, WIDE } from '../theme';
import { AppText, Banner, Button, QrCode, RoomCode, Sheet, useToast } from '../ui';
import { joinLink, spokenAddress } from './address';
import { canShare, copyLink, shareLink } from './share';
import { useShareOrigin } from './useShareOrigin';

type Props = { code: string; server: string };

/** Everything friends need to join, readable from across the room. */
export function InviteCard({ code, server }: Props) {
  const { width } = useWindowDimensions();
  const toast = useToast();
  const { origin, works } = useShareOrigin(server);
  const [large, setLarge] = useState(false);
  const wide = width >= WIDE;
  const narrow = width < 360;
  const link = joinLink(origin ?? server, code);
  const letter = wide ? 104 : Math.min(84, (width - 2 * space.m - 3 * space.xxs) / 4 - 4);
  const qrLabel = `QR code to join room ${code}`;

  async function copy() {
    if (await copyLink(link)) toast({ message: 'Link copied', tone: 'good' });
    else setLarge(true);
  }

  return (
    <View style={styles.card}>
      <RoomCode code={code} size={letter} />
      {!works && (
        <Banner
          tone="warning"
          title="Friends can’t reach this computer yet"
          message="It isn’t on a network. Connect it to Wi-Fi, then reload this page."
        />
      )}
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Show the QR code larger"
          onPress={() => setLarge(true)}
        >
          <QrCode value={link} label={qrLabel} size={wide ? 168 : 128} />
        </Pressable>
        <View style={styles.how}>
          <AppText variant="strong">Scan it, or go to</AppText>
          <AppText variant={narrow ? 'small' : 'strong'} tone="signal" selectable>
            {spokenAddress(origin ?? server)}
          </AppText>
          <Button
            variant="secondary"
            icon={canShare() ? 'share' : 'copy'}
            label={canShare() ? 'Share link' : 'Copy link'}
            onPress={() => void (canShare() ? shareLink(link) : copy())}
          />
        </View>
      </View>

      <Sheet visible={large} title={`Join room ${code}`} onClose={() => setLarge(false)}>
        <View style={styles.large}>
          <QrCode value={link} label={qrLabel} size={Math.min(320, width - 2 * space.l)} />
          <AppText variant="strong" align="center" selectable>
            {link}
          </AppText>
        </View>
        <Button variant="secondary" icon="copy" label="Copy link" onPress={() => void copy()} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.l },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.m },
  how: { flex: 1, gap: space.xxs },
  large: { alignItems: 'center', gap: space.m },
});
