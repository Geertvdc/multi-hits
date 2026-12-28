import { useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { Playback } from './playback';
import { testSongs } from './test-songs';

type Props = { playback: Playback };

/** Temporary screen for phase 1: proves on a real phone that songs start without giving them away. */
export function PlaybackTestScreen({ playback }: Props) {
  const [songIndex, setSongIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const startedAt = useRef(0);

  const song = testSongs[songIndex % testSongs.length]!;

  function addLog(message: string) {
    const time = new Date().toLocaleTimeString('en-GB');
    setLog((lines) => [`${time}  ${message}`, ...lines]);
  }

  // Leaving and returning to our app is what a switch to Spotify looks like from here.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const elapsed = startedAt.current ? ` (${Date.now() - startedAt.current} ms)` : '';
      addLog(`App is ${state}${elapsed}`);
    });
    return () => subscription.remove();
  }, []);

  async function run(name: string, action: () => Promise<void>) {
    startedAt.current = Date.now();
    setBusy(true);
    addLog(name);
    try {
      await action();
      addLog(`${name}: OK in ${Date.now() - startedAt.current} ms`);
    } catch (error) {
      addLog(`${name}: failed, ${describe(error)}`);
    } finally {
      startedAt.current = 0;
      setBusy(false);
    }
  }

  function next() {
    const nextIndex = (songIndex + 1) % testSongs.length;
    setSongIndex(nextIndex);
    setRevealed(false);
    void run(`Play song ${nextIndex + 1}`, () => playback.play(testSongs[nextIndex]!.uri));
  }

  function reveal() {
    setRevealed(true);
    void run('Compare with Spotify', async () => {
      const uri = await playback.currentUri();
      if (uri === null) throw new Error('not connected');
      addLog(uri === song.uri ? 'Spotify has the right song' : `Spotify has another song: ${uri}`);
    });
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.heading}>Multi Hits</Text>
      <Text>Playback test</Text>

      <View style={styles.card}>
        <Text>
          Song {songIndex + 1} of {testSongs.length}
        </Text>
        <Text style={styles.year}>{revealed ? song.year : '????'}</Text>
        <Text>{revealed ? `${song.artist}: ${song.title}` : 'Hidden until you reveal it'}</Text>
      </View>

      <View style={styles.buttons}>
        <Button
          label="Play"
          disabled={busy}
          onPress={() => void run(`Play song ${songIndex + 1}`, () => playback.play(song.uri))}
        />
        <Button
          label="Pause"
          disabled={busy}
          onPress={() => void run('Pause', () => playback.pause())}
        />
        <Button
          label="Resume"
          disabled={busy}
          onPress={() => void run('Resume', () => playback.resume())}
        />
        <Button label="Next song" disabled={busy} onPress={next} />
        <Button label="Reveal" disabled={busy} onPress={reveal} />
        {/* Always enabled, so a stuck connection can be reset. */}
        <Button
          label="Disconnect"
          onPress={() => void run('Disconnect', () => playback.disconnect())}
        />
      </View>

      <ScrollView style={styles.log}>
        {log.map((line, index) => (
          <Text key={log.length - index} selectable style={styles.logLine}>
            {line}
          </Text>
        ))}
      </ScrollView>
    </View>
  );
}

function describe(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const code = 'code' in error ? `${String(error.code)}: ` : '';
  return code + error.message;
}

type ButtonProps = { label: string; onPress: () => void; disabled?: boolean };

function Button({ label, onPress, disabled = false }: ButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.buttonDisabled]}
    >
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', padding: 20, paddingTop: 72, gap: 16 },
  heading: { fontSize: 28, fontWeight: '700' },
  card: { alignItems: 'center', backgroundColor: '#eef1f4', borderRadius: 12, padding: 20, gap: 8 },
  year: { fontSize: 44, fontWeight: '700' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  button: {
    backgroundColor: '#1f2937',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  buttonDisabled: { opacity: 0.4 },
  buttonLabel: { color: '#fff', fontWeight: '600' },
  log: { flex: 1 },
  logLine: { fontFamily: 'Menlo', fontSize: 12, paddingVertical: 2 },
});
