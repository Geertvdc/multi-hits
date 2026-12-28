import {
  type JukeboxStatus,
  type Playback,
  PlaybackError,
  type PlaybackProblem,
  type PlaybackSignal,
  type PlaybackState,
} from './playback';

/** The same shape as the server's `playback` message, so that can be passed on as it is. */
export interface JukeboxCommand {
  readonly round: number;
  readonly command: 'play' | 'pause' | 'resume' | 'stop';
  /** Secret until the reveal. */
  readonly uri?: string;
}

export interface JukeboxReport {
  readonly round: number;
  readonly status: JukeboxStatus;
  readonly problem: PlaybackProblem | null;
}

export interface Clock {
  /** Must keep counting while our app is suspended, unlike the timers. */
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}

export interface JukeboxOptions {
  readonly playback: Playback;
  /** Called on every change, never with anything about the song. */
  readonly onReport: (report: JukeboxReport) => void;
  readonly clock?: Clock;
}

export const START_LIMIT_MS = 30_000;
export const CONTROL_LIMIT_MS = 10_000;
/** While the player is in Spotify, for example to type a password. */
export const AWAY_LIMIT_MS = 180_000;
/** After returning to our app, for the answer from Spotify to arrive. */
export const RETURN_LIMIT_MS = 15_000;
export const RESET_LIMIT_MS = 2_000;
/** Spotify can briefly report "paused" while it is loading a song. */
export const SETTLE_MS = 1_000;
/** Just after a start, Spotify can still change the address it reports for the song. */
export const START_NEWS_MS = 5_000;

export const idleReport: JukeboxReport = { round: 0, status: 'idle', problem: null };

const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (timer) => clearTimeout(timer as ReturnType<typeof setTimeout>),
};

/** What should be happening. Every command replaces it, so only the latest command matters. */
interface Goal {
  readonly round: number;
  readonly uri: string | null;
  /** Changes whenever the song must start from the beginning. */
  readonly start: number;
  readonly want: 'play' | 'pause' | 'stop';
}

/** The song that was started for a goal. */
interface Loaded {
  readonly start: number;
  /** Spotify can play a song under another address than we asked for, so this is what it reported. */
  uri: string | null;
  readonly startedAt: number;
}

/**
 * Makes Spotify do what the game wants, one command at a time.
 *
 * At the end of a song Spotify would continue with a song of its own choice. `Playback.play` turns
 * on "repeat this song", which works on iOS and Android even while our app is suspended. Some
 * accounts and devices refuse that, so as a safety net the music is also paused as soon as Spotify
 * reports another song. Restarting it there instead could end up in a loop.
 */
export class JukeboxController {
  private readonly playback: Playback;
  private readonly onReport: (report: JukeboxReport) => void;
  private readonly clock: Clock;
  private readonly unsubscribe: () => void;

  private report: JukeboxReport = idleReport;
  private goal: Goal = { round: 0, uri: null, start: 0, want: 'stop' };
  private loaded: Loaded | null = null;
  /** The song Spotify had before ours, to recognise late news about it. */
  private previousUri: string | null = null;
  private latest: PlaybackState | null = null;
  /** Whether music that we started may be audible. */
  private sounding = false;

  private working = false;
  private changed = false;
  private mustCheck = false;
  private lostWhileWorking = false;
  private foreground = true;
  private disposed = false;
  private settleTimer: unknown = null;
  private attempt: { away: () => void; back: () => void; cancel: () => void } | null = null;

  constructor({ playback, onReport, clock = systemClock }: JukeboxOptions) {
    this.playback = playback;
    this.onReport = onReport;
    this.clock = clock;
    this.unsubscribe = playback.subscribe((state) => this.hear(state));
  }

  get current(): JukeboxReport {
    return this.report;
  }

  /** The round of the latest command, which can be ahead of the last report. */
  get round(): number {
    return this.goal.round;
  }

  run({ round, command, uri }: JukeboxCommand): void {
    const { goal } = this;
    const sameRound = round === goal.round;

    switch (command) {
      case 'play': {
        const known = uri ?? (sameRound ? goal.uri : null);
        const alreadyStarted =
          sameRound &&
          goal.want !== 'stop' &&
          known === goal.uri &&
          this.report.status !== 'failed';
        if (!alreadyStarted) this.startSong(round, known);
        return;
      }
      case 'pause':
        // After rejoining, the first command can be a pause for a round we never started.
        if (sameRound && goal.want !== 'stop') this.aim({ ...goal, want: 'pause' });
        else if (round > goal.round || goal.want === 'stop') {
          this.aim({ round, uri: uri ?? null, start: goal.start + 1, want: 'pause' });
        }
        return;
      case 'resume':
        if (sameRound && goal.want !== 'stop') {
          this.aim({ ...goal, uri: goal.uri ?? uri ?? null, want: 'play' });
        } else if (uri !== undefined) this.startSong(round, uri);
        return;
      case 'stop':
        // Always obeyed, whatever the round: commands arrive in order, and rounds start again at 0 in
        // the lobby and at 1 in the next game.
        this.aim({ ...goal, round, want: 'stop' });
    }
  }

  /** Plays the current song again from the beginning. */
  replay(): void {
    const { round, uri, want } = this.goal;
    if (want !== 'stop') this.startSong(round, uri);
  }

  /** Tries again after a failure. Does nothing otherwise. */
  retry(): void {
    if (this.report.status === 'failed') this.aim(this.goal);
  }

  /**
   * Tell the controller when our app leaves or returns to the screen. On iOS our app is suspended
   * while it is away: the connection usually breaks and nothing is heard from Spotify.
   */
  setForeground(foreground: boolean): void {
    if (this.disposed || foreground === this.foreground) return;
    this.foreground = foreground;
    if (!foreground) {
      this.attempt?.away();
      return;
    }
    this.attempt?.back();
    this.mustCheck = true;
    this.work();
  }

  /** Stops the music. The controller cannot be used afterwards. */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.unsubscribe();
    this.clock.clearTimeout(this.settleTimer);
    const { attempt } = this;
    attempt?.cancel();
    if (attempt && !this.latest?.connected) {
      // A sign-in or connection is still under way. Give up on it, so the next one can start.
      void this.playback.disconnect().catch(() => {});
    } else if (this.sounding) {
      this.pauseQuietly();
    }
  }

  private startSong(round: number, uri: string | null) {
    this.aim({ round, uri, start: this.goal.start + 1, want: 'play' });
  }

  private aim(goal: Goal) {
    if (this.disposed) return;
    this.clock.clearTimeout(this.settleTimer);
    this.goal = goal;
    this.changed = true;
    this.work();
  }

  private work() {
    if (!this.working) void this.workUntilDone();
  }

  private async workUntilDone() {
    this.working = true;
    while (!this.disposed && (this.changed || this.mustCheck)) {
      if (this.changed) {
        this.changed = false;
        this.mustCheck = false;
        this.lostWhileWorking = false;
        await this.reach(this.goal);
      } else {
        this.mustCheck = false;
        this.lostWhileWorking = false;
        await this.check();
      }
      if (!this.changed && this.latest?.connected) this.pauseIfMovedOn(this.latest);
      if (this.lostWhileWorking && this.foreground) this.mustCheck = true;
    }
    this.working = false;
  }

  private async reach(goal: Goal) {
    if (goal.want === 'play') await this.reachPlaying(goal);
    else if (goal.want === 'pause') await this.reachPaused(goal);
    else {
      this.loaded = null;
      this.tell(goal, 'idle');
      await this.silence();
    }
  }

  private async reachPlaying(goal: Goal) {
    const { uri } = goal;
    const isWanted = () => this.goal.start === goal.start && this.goal.want === 'play';
    if (uri === null) {
      this.tell(goal, 'failed', 'unknown');
      return;
    }

    const resuming = this.loaded?.start === goal.start;
    if (resuming && this.sounding && this.report.status !== 'failed') {
      this.tell(goal, 'playing');
      return;
    }

    const alreadyPlaying = this.report.round === goal.round && this.report.status === 'playing';
    if (!alreadyPlaying) this.tell(goal, 'connecting');

    const couldSound = this.sounding;
    this.sounding = true;
    if (!resuming) {
      this.loaded = null;
      this.previousUri = this.latest?.uri ?? null;
    }
    try {
      await this.limit(START_LIMIT_MS, isWanted, (signal) =>
        resuming ? this.playback.resume(uri, signal) : this.playback.play(uri, signal),
      );
    } catch (error) {
      const failure = asPlaybackError(error);
      this.loaded = null;
      if (failure.code === 'ABORTED') this.sounding = couldSound;
      if (!isWanted() || this.disposed) return;
      this.tell(goal, 'failed', failure.problem);
      // Otherwise the players could be guessing the song of the previous round.
      if (this.sounding && this.latest?.connected) await this.silence();
      return;
    }
    this.loaded ??= {
      start: goal.start,
      uri: this.latest?.uri === uri ? uri : null,
      startedAt: this.clock.now(),
    };
    if (isWanted()) this.tell(goal, 'playing');
  }

  private async reachPaused(goal: Goal) {
    if (this.loaded?.start !== goal.start) {
      // Our song never started, or Spotify moved on. Resuming will start it from the beginning.
      this.loaded = null;
      this.tell(goal, 'paused');
      await this.silence();
      return;
    }
    if (this.sounding) {
      try {
        await this.limit(
          CONTROL_LIMIT_MS,
          () => true,
          () => this.playback.pause(),
        );
        this.sounding = false;
      } catch (error) {
        if (this.goal === goal) this.tell(goal, 'failed', asPlaybackError(error).problem);
        return;
      }
    }
    if (this.goal === goal) this.tell(goal, 'paused');
  }

  /** Pauses whatever we started, without making a problem of it if that fails. */
  private async silence() {
    if (!this.sounding) return;
    this.sounding = false;
    try {
      await this.limit(
        CONTROL_LIMIT_MS,
        () => true,
        () => this.playback.pause(),
      );
    } catch {
      // Without a connection there is nothing more we can do.
    }
  }

  private pauseQuietly() {
    void this.playback.pause().catch(() => {});
  }

  /** Finds out what happened while we were away or without a connection. */
  private async check() {
    const { goal, loaded } = this;
    if (!loaded || goal.want === 'stop' || this.report.status === 'failed') return;
    try {
      this.latest = await this.limit(
        CONTROL_LIMIT_MS,
        () => true,
        () => this.playback.refresh(),
      );
    } catch (error) {
      if (this.goal !== goal || this.disposed) return;
      // The song is started again on resume or retry, never "whatever Spotify had last".
      this.loaded = null;
      if (goal.want === 'play') this.tell(goal, 'failed', asPlaybackError(error).problem);
      return;
    }
    if (this.goal !== goal || this.disposed) return;
    if (!this.pauseIfMovedOn(this.latest)) this.followSoon(this.latest);
  }

  private hear(state: PlaybackState) {
    if (this.disposed) return;
    this.latest = state;

    if (!state.connected) {
      if (this.working) this.lostWhileWorking = true;
      else if (this.foreground && this.report.status === 'playing') {
        this.mustCheck = true;
        this.work();
      }
      return;
    }
    this.lostWhileWorking = false;

    if (this.working) {
      // Connecting first reports the song that Spotify still had from before.
      if (!this.loaded && state.uri !== this.goal.uri) this.previousUri = state.uri;
      return;
    }
    if (!this.pauseIfMovedOn(state)) this.followSoon(state);
  }

  /** Returns true if Spotify is playing another song than ours. */
  private pauseIfMovedOn({ uri }: PlaybackState): boolean {
    const { loaded, goal } = this;
    if (!loaded || uri === null || uri === loaded.uri) return false;
    if (uri === goal.uri) {
      // Keeps another address that we already know, because Spotify can report both.
      loaded.uri ??= uri;
      return false;
    }
    const justStarted = goal.want === 'play' && this.clock.now() - loaded.startedAt < START_NEWS_MS;
    if (loaded.uri === null || justStarted) {
      // Late news about the song before ours, or ours under another address. This can also come
      // after our own address; pausing then would cut the song off after half a second. The price is
      // that another song chosen in Spotify within these seconds is not noticed.
      if (uri !== this.previousUri) loaded.uri = uri;
      return false;
    }
    this.loaded = null;
    if (goal.want === 'play') this.aim({ ...goal, want: 'pause' });
    // While paused, somebody chose other music in Spotify. That is theirs to stop.
    else this.sounding = false;
    return true;
  }

  /** Someone can also pause and resume in Spotify, on the lock screen or with headphones. */
  private followSoon({ paused }: PlaybackState) {
    this.clock.clearTimeout(this.settleTimer);
    if (!this.loaded || paused === null || paused === (this.goal.want === 'pause')) return;
    this.settleTimer = this.clock.setTimeout(() => {
      if (!this.working) this.followSpotify();
    }, SETTLE_MS);
  }

  private followSpotify() {
    const { goal, latest, loaded } = this;
    if (this.disposed || !loaded || !latest || latest.paused === null) return;
    if (goal.want === 'stop' || this.report.status === 'failed') return;
    if (latest.uri !== goal.uri && latest.uri !== loaded.uri) return;
    this.goal = { ...goal, want: latest.paused ? 'pause' : 'play' };
    this.sounding = !latest.paused;
    this.tell(this.goal, latest.paused ? 'paused' : 'playing');
  }

  /**
   * Waits for one call to Spotify, but never forever: a sign-in that is left halfway gives no
   * answer at all. Time in Spotify counts separately, because signing in can take a while and
   * iOS stops our timers meanwhile.
   */
  private async limit<T>(
    limitMs: number,
    isWanted: () => boolean,
    call: (signal: PlaybackSignal) => Promise<T>,
  ): Promise<T> {
    let expired = false;
    let leftApp = !this.foreground;
    let timer: unknown = null;
    const signal: PlaybackSignal = {
      get aborted() {
        return expired || !isWanted();
      },
    };

    try {
      return await new Promise<T>((resolve, reject) => {
        const wait = (ms: number, then: () => void) => {
          this.clock.clearTimeout(timer);
          timer = this.clock.setTimeout(then, ms);
        };
        const expire = () => {
          expired = true;
          reject(new PlaybackError(leftApp ? 'cancelled' : 'connectionLost', 'TIMED_OUT'));
        };
        const back = () => wait(RETURN_LIMIT_MS, expire);
        const away = () => {
          leftApp = true;
          // Ends in the shorter wait, because after a suspension this fires before any answer.
          wait(AWAY_LIMIT_MS, back);
        };
        this.attempt = { away, back, cancel: expire };
        if (this.foreground) wait(limitMs, expire);
        else away();

        call(signal).then((result) => {
          resolve(result);
          if (expired) this.silenceLateStart();
        }, reject);
      });
    } catch (error) {
      if (expired && !this.disposed) await this.reset();
      throw error;
    } finally {
      this.clock.clearTimeout(timer);
      this.attempt = null;
    }
  }

  /** A start that we had given up on worked after all, while the screen says it failed. */
  private silenceLateStart() {
    if (this.disposed || (!this.working && this.report.status !== 'playing')) this.pauseQuietly();
  }

  /** Clears what is stuck in the Spotify package, so the next attempt can succeed. */
  private async reset() {
    let timer: unknown = null;
    await Promise.race([
      this.playback.disconnect().catch(() => {}),
      new Promise<void>((resolve) => {
        timer = this.clock.setTimeout(resolve, RESET_LIMIT_MS);
      }),
    ]);
    this.clock.clearTimeout(timer);
  }

  private tell(goal: Goal, status: JukeboxStatus, problem: PlaybackProblem | null = null) {
    const { report } = this;
    if (this.disposed) return;
    if (report.round === goal.round && report.status === status && report.problem === problem) {
      return;
    }
    this.report = { round: goal.round, status, problem };
    this.onReport(this.report);
  }
}

function asPlaybackError(error: unknown): PlaybackError {
  return error instanceof PlaybackError ? error : new PlaybackError('unknown', 'UNKNOWN');
}
