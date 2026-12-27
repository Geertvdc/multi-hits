import type { Playback, PlaybackSignal, PlaybackState } from './playback';

export type FakePlayback = jest.Mocked<Playback> & {
  /** Pretends that the music service reports something. */
  emit(state: Partial<PlaybackState>): void;
  readonly listeners: Set<(state: PlaybackState) => void>;
};

/** For tests only. Every command succeeds at once, unless the test says otherwise. */
export function createFakePlayback(): FakePlayback {
  const listeners = new Set<(state: PlaybackState) => void>();
  let state: PlaybackState = { connected: true, paused: false, uri: null, positionMs: 0 };

  return {
    available: true,
    play: jest.fn<Promise<void>, [string, PlaybackSignal?]>(async () => {}),
    pause: jest.fn(async () => {}),
    resume: jest.fn<Promise<void>, [string?, PlaybackSignal?]>(async () => {}),
    refresh: jest.fn(async () => state),
    currentUri: jest.fn(async () => state.uri),
    disconnect: jest.fn(async () => {}),
    subscribe: jest.fn((listener: (state: PlaybackState) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }),
    listeners,
    emit(change) {
      state = { ...state, ...change };
      listeners.forEach((listener) => listener(state));
    },
  };
}
