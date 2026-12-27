import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import {
  idleReport,
  type JukeboxCommand,
  JukeboxController,
  type JukeboxReport,
} from './JukeboxController';
import type { JukeboxStatus, Playback, PlaybackProblem } from './playback';

export interface JukeboxControls {
  /** Passes on a command from the server. Its `playback` message fits as it is. */
  run(command: JukeboxCommand): void;
  play(round: number, uri: string): void;
  pause(): void;
  resume(): void;
  stop(): void;
  /** Plays the current song again from the beginning. */
  replay(): void;
  /** Tries again after a failure. */
  retry(): void;
}

export interface Jukebox extends JukeboxControls {
  /** False where music can never be played, such as in a browser. */
  readonly available: boolean;
  readonly round: number;
  readonly status: JukeboxStatus;
  readonly problem: PlaybackProblem | null;
}

const KEEP_AWAKE_TAG = 'jukebox';

/**
 * Plays the songs of a game on this phone. The music stops when the component disappears, so use
 * it once, around all screens of a game. Call the controls from effects and event handlers only.
 */
export function useJukebox(
  playback: Playback,
  onReport?: (report: JukeboxReport) => void,
): Jukebox {
  const [report, setReport] = useState(idleReport);
  const controller = useRef<JukeboxController | null>(null);

  const handleReport = useEffectEvent((next: JukeboxReport) => {
    setReport(next);
    onReport?.(next);
  });

  useEffect(() => {
    const jukebox = new JukeboxController({ playback, onReport: (next) => handleReport(next) });
    controller.current = jukebox;
    const subscription = AppState.addEventListener('change', (state) => {
      // "inactive" is only a system dialog or Control Center: our app keeps running.
      if (state !== 'inactive') jukebox.setForeground(state === 'active');
    });
    return () => {
      subscription.remove();
      jukebox.dispose();
      controller.current = null;
    };
  }, [playback]);

  // A sleeping screen suspends our app, which breaks the connection to Spotify.
  const inUse = report.status !== 'idle';
  useEffect(() => {
    if (!inUse) return;
    // Browsers have no wake lock on pages without HTTPS. The game works without it.
    const activated = activateKeepAwakeAsync(KEEP_AWAKE_TAG).then(
      () => true,
      () => false,
    );
    return () => {
      void activated
        .then((active) => (active ? deactivateKeepAwake(KEEP_AWAKE_TAG) : undefined))
        .catch(() => {});
    };
  }, [inUse]);

  const controls = useMemo<JukeboxControls>(() => {
    const current = (command: 'pause' | 'resume' | 'stop') => {
      const jukebox = controller.current;
      jukebox?.run({ round: jukebox.round, command });
    };
    return {
      run: (command) => controller.current?.run(command),
      play: (round, uri) => controller.current?.run({ round, command: 'play', uri }),
      pause: () => current('pause'),
      resume: () => current('resume'),
      stop: () => current('stop'),
      replay: () => controller.current?.replay(),
      retry: () => controller.current?.retry(),
    };
  }, []);

  return { ...controls, available: playback.available, ...report };
}
