import { StyleSheet, View } from 'react-native';

import type { Jukebox } from '../playback/useJukebox';
import { problemText } from '../playback/problem-text';
import { space } from '../theme';
import { AppText, Banner, Button, IconButton } from '../ui';

type Props = {
  jukebox: Pick<
    Jukebox,
    'available' | 'status' | 'problem' | 'pause' | 'resume' | 'replay' | 'retry'
  >;
  /** Given when the song may be replaced, for one that will not play. */
  onSkip?: () => void;
};

const STATUS = {
  idle: 'The music is off',
  connecting: 'Starting the music',
  playing: 'Playing',
  paused: 'Paused',
  failed: '',
} as const;

/** Music controls for the phone that plays the music. Never says which song it is. */
export function JukeboxBar({ jukebox, onSkip }: Props) {
  const { available, status, problem } = jukebox;
  if (!available) {
    return (
      <AppText variant="small" tone="muted">
        Practice without sound: music needs the app.
      </AppText>
    );
  }
  if (status === 'failed') {
    const { title, nextStep } = problemText(problem ?? 'unknown');
    return (
      <View style={styles.trouble}>
        <Banner
          tone="error"
          title={title}
          message={nextStep}
          action={{ label: 'Try again', onPress: jukebox.retry }}
        />
        {onSkip && (
          <Button variant="secondary" icon="skip" label="Replace this song" onPress={onSkip} />
        )}
      </View>
    );
  }
  const isPlaying = status === 'playing';
  const isBusy = status === 'connecting' || status === 'idle';
  return (
    <View style={styles.bar}>
      <IconButton
        icon={isPlaying ? 'pause' : 'play'}
        label={isPlaying ? 'Pause the music' : 'Play the music'}
        disabled={isBusy}
        onPress={isPlaying ? jukebox.pause : jukebox.resume}
      />
      <IconButton
        icon="replay"
        label="Play from the beginning"
        disabled={isBusy}
        onPress={jukebox.replay}
      />
      <AppText variant="small" tone="muted" style={styles.status}>
        {STATUS[status]}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  trouble: { gap: space.xs },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  status: { flex: 1, paddingLeft: space.xxs },
});
