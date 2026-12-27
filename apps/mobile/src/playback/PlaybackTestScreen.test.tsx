import { fireEvent, render, screen } from '@testing-library/react-native';

import type { Playback } from './playback';
import { PlaybackTestScreen } from './PlaybackTestScreen';
import { testSongs } from './test-songs';

function fakePlayback(): jest.Mocked<Playback> {
  return {
    play: jest.fn().mockResolvedValue(undefined),
    pause: jest.fn().mockResolvedValue(undefined),
    resume: jest.fn().mockResolvedValue(undefined),
    currentUri: jest.fn().mockResolvedValue(testSongs[0].uri),
    disconnect: jest.fn().mockResolvedValue(undefined),
  };
}

test('keeps the song secret while it plays, until the reveal', async () => {
  const playback = fakePlayback();
  await render(<PlaybackTestScreen playback={playback} />);

  await fireEvent.press(screen.getByText('Play'));

  expect(playback.play).toHaveBeenCalledWith(testSongs[0].uri);
  expect(await screen.findByText(/Play song 1: OK/)).toBeTruthy();
  expect(screen.queryByText(new RegExp(testSongs[0].title))).toBeNull();
  expect(screen.queryByText('1987')).toBeNull();

  await fireEvent.press(screen.getByText('Reveal'));

  expect(screen.getByText('1987')).toBeTruthy();
  expect(await screen.findByText(/Spotify has the right song/)).toBeTruthy();
});

test('hides the answer again when moving to the next song', async () => {
  const playback = fakePlayback();
  await render(<PlaybackTestScreen playback={playback} />);
  await fireEvent.press(screen.getByText('Reveal'));
  await screen.findByText(/Compare with Spotify: OK/);

  await fireEvent.press(screen.getByText('Next song'));

  expect(playback.play).toHaveBeenCalledWith(testSongs[1].uri);
  expect(screen.getByText('????')).toBeTruthy();
});

test('shows why playback failed', async () => {
  const playback = fakePlayback();
  playback.play.mockRejectedValue(new Error('no Premium'));
  await render(<PlaybackTestScreen playback={playback} />);

  await fireEvent.press(screen.getByText('Play'));

  expect(await screen.findByText(/failed, no Premium/)).toBeTruthy();
});
