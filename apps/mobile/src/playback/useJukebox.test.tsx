import { act, renderHook } from '@testing-library/react-native';
import * as KeepAwake from 'expo-keep-awake';
import { AppState, type AppStateStatus } from 'react-native';

import { createFakePlayback } from './fake-playback';
import { PlaybackError } from './playback';
import { problemText } from './problem-text';
import { useJukebox } from './useJukebox';

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => {}),
  deactivateKeepAwake: jest.fn(async () => {}),
}));

const uri = 'spotify:track:four';

test('plays, reports, keeps the screen awake and stops when it disappears', async () => {
  const playback = createFakePlayback();
  const onReport = jest.fn();
  const { result, unmount } = await renderHook(() => useJukebox(playback, onReport));
  expect(result.current).toMatchObject({ status: 'idle', problem: null, available: true });
  expect(KeepAwake.activateKeepAwakeAsync).not.toHaveBeenCalled();

  await act(async () => result.current.play(4, uri));
  expect(result.current).toMatchObject({ round: 4, status: 'playing' });
  expect(onReport).toHaveBeenLastCalledWith({ round: 4, status: 'playing', problem: null });
  expect(KeepAwake.activateKeepAwakeAsync).toHaveBeenCalledTimes(1);

  await act(async () => result.current.pause());
  expect(result.current.status).toBe('paused');
  await act(async () => result.current.resume());
  expect(result.current.status).toBe('playing');

  await unmount();
  await act(async () => {});
  expect(playback.pause).toHaveBeenCalledTimes(2);
  expect(KeepAwake.deactivateKeepAwake).toHaveBeenCalledTimes(1);
});

test('shows a problem and tries again, also without a wake lock', async () => {
  jest.mocked(KeepAwake.activateKeepAwakeAsync).mockRejectedValueOnce(new TypeError('no lock'));
  const playback = createFakePlayback();
  playback.play.mockRejectedValueOnce(new PlaybackError('offline', 'NETWORK_ERROR'));
  const { result } = await renderHook(() => useJukebox(playback));

  await act(async () => result.current.run({ round: 4, command: 'play', uri }));
  expect(result.current).toMatchObject({ status: 'failed', problem: 'offline' });
  expect(problemText('offline').nextStep).toContain('try again');

  await act(async () => result.current.retry());
  expect(result.current).toMatchObject({ status: 'playing', problem: null });
});

test('checks the music when our app returns to the screen', async () => {
  const changes: ((state: AppStateStatus) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    changes.push(listener as (state: AppStateStatus) => void);
    return { remove: jest.fn() };
  });
  const playback = createFakePlayback();
  const { result } = await renderHook(() => useJukebox(playback));
  await act(async () => result.current.play(4, uri));

  await act(async () => changes.forEach((change) => change('inactive')));
  await act(async () => changes.forEach((change) => change('active')));
  expect(playback.refresh).not.toHaveBeenCalled();

  await act(async () => changes.forEach((change) => change('background')));
  await act(async () => changes.forEach((change) => change('active')));
  expect(playback.refresh).toHaveBeenCalledTimes(1);
});
