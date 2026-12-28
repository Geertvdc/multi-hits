import { createFakePlayback, type FakePlayback } from './fake-playback';
import {
  AWAY_LIMIT_MS,
  CONTROL_LIMIT_MS,
  JukeboxController,
  type JukeboxReport,
  RESET_LIMIT_MS,
  RETURN_LIMIT_MS,
  SETTLE_MS,
  START_LIMIT_MS,
  START_NEWS_MS,
} from './JukeboxController';
import { PlaybackError, type PlaybackProblem, type PlaybackSignal } from './playback';

const four = 'spotify:track:four';
const five = 'spotify:track:five';
const other = 'spotify:track:other';

let playback: FakePlayback;
let reports: JukeboxReport[];
let jukebox: JukeboxController;

beforeEach(() => {
  jest.useFakeTimers();
  playback = createFakePlayback();
  reports = [];
  jukebox = new JukeboxController({ playback, onReport: (report) => reports.push(report) });
});

afterEach(() => {
  jukebox.dispose();
  jest.useRealTimers();
});

const flush = () => jest.advanceTimersByTimeAsync(0);
const statuses = () => reports.map(({ round, status }) => `${round} ${status}`);

function hold() {
  let finish!: () => void;
  let fail!: (error: Error) => void;
  const promise = new Promise<void>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  return { promise, finish, fail };
}

const pastTheStart = () => jest.advanceTimersByTimeAsync(START_NEWS_MS);

const never = () => new Promise<never>(() => {});

async function playFour() {
  jukebox.run({ round: 4, command: 'play', uri: four });
  await flush();
  playback.emit({ uri: four, paused: false });
}

describe('commands', () => {
  test('play, pause, resume and stop', async () => {
    await playFour();
    jukebox.run({ round: 4, command: 'pause' });
    await flush();
    jukebox.run({ round: 4, command: 'resume' });
    await flush();
    jukebox.run({ round: 4, command: 'stop' });
    await flush();

    expect(statuses()).toEqual([
      '4 connecting',
      '4 playing',
      '4 paused',
      '4 connecting',
      '4 playing',
      '4 idle',
    ]);
    expect(playback.play).toHaveBeenCalledTimes(1);
    expect(playback.resume).toHaveBeenCalledWith(four, expect.anything());
    expect(playback.pause).toHaveBeenCalledTimes(2);
  });

  test('a repeated play is ignored, also while connecting or paused', async () => {
    const slow = hold();
    playback.play.mockReturnValueOnce(slow.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.run({ round: 4, command: 'play', uri: four });
    slow.finish();
    await flush();
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.run({ round: 4, command: 'pause' });
    await flush();
    jukebox.run({ round: 4, command: 'play', uri: four });
    await flush();

    expect(playback.play).toHaveBeenCalledTimes(1);
    expect(jukebox.current.status).toBe('paused');
  });

  test('a replaced song in the same round and a new game from round 1 do start', async () => {
    await playFour();
    jukebox.run({ round: 4, command: 'play', uri: five });
    await flush();
    jukebox.run({ round: 1, command: 'play', uri: other });
    await flush();

    expect(playback.play.mock.calls.map(([uri]) => uri)).toEqual([four, five, other]);
    expect(jukebox.current).toEqual({ round: 1, status: 'playing', problem: null });
  });

  test('late commands for an earlier round are ignored', async () => {
    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();
    jukebox.run({ round: 4, command: 'pause' });
    jukebox.run({ round: 4, command: 'resume' });
    await flush();

    expect(playback.pause).not.toHaveBeenCalled();
    expect(jukebox.current).toEqual({ round: 5, status: 'playing', problem: null });
  });

  test('always obeys a stop, also from the lobby, and then plays round 1 of a new game', async () => {
    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();
    jukebox.run({ round: 0, command: 'stop' });
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);
    expect(jukebox.current).toEqual({ round: 0, status: 'idle', problem: null });

    jukebox.run({ round: 1, command: 'play', uri: four });
    await flush();
    expect(playback.play).toHaveBeenLastCalledWith(four, expect.anything());
    expect(jukebox.current.status).toBe('playing');
  });

  test('can rejoin in a paused round and start its song on resume', async () => {
    jukebox.run({ round: 4, command: 'pause' });
    await flush();
    expect(jukebox.current.status).toBe('paused');
    expect(playback.pause).not.toHaveBeenCalled();

    jukebox.run({ round: 4, command: 'resume', uri: four });
    await flush();
    expect(playback.play).toHaveBeenCalledWith(four, expect.anything());
  });

  test('replays from the start without looking as if the music stopped', async () => {
    await playFour();
    reports = [];
    jukebox.replay();
    await flush();

    expect(playback.play).toHaveBeenCalledTimes(2);
    expect(reports).toEqual([]);
  });
});

describe('one at a time, only the latest counts', () => {
  test('a slow play for round 4 cannot disturb round 5', async () => {
    const slow = hold();
    let signal: PlaybackSignal | undefined;
    playback.play.mockImplementationOnce((_uri, given) => {
      signal = given;
      return slow.promise;
    });
    jukebox.run({ round: 4, command: 'play', uri: four });
    expect(signal?.aborted).toBe(false);

    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();
    expect(signal?.aborted).toBe(true);
    expect(playback.play).toHaveBeenCalledTimes(1);

    slow.finish();
    await flush();
    expect(playback.play).toHaveBeenLastCalledWith(five, expect.anything());
    expect(statuses()).toEqual(['4 connecting', '5 connecting', '5 playing']);
  });

  test('a late failure of round 4 is not reported for round 5', async () => {
    const slow = hold();
    playback.play.mockReturnValueOnce(slow.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.run({ round: 5, command: 'play', uri: five });
    slow.fail(new PlaybackError('unplayable', 'INVALID_URI'));
    await flush();

    expect(statuses()).toEqual(['4 connecting', '5 connecting', '5 playing']);
  });

  test('commands in between are skipped', async () => {
    const slow = hold();
    playback.play.mockReturnValueOnce(slow.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.run({ round: 4, command: 'pause' });
    jukebox.run({ round: 4, command: 'resume' });
    jukebox.run({ round: 4, command: 'pause' });
    slow.finish();
    await flush();

    expect(playback.pause).toHaveBeenCalledTimes(1);
    expect(playback.resume).not.toHaveBeenCalled();
    expect(jukebox.current.status).toBe('paused');
  });

  test('pausing before the song could start needs no call to Spotify', async () => {
    const slow = hold();
    playback.play.mockReturnValueOnce(slow.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.run({ round: 4, command: 'pause' });
    slow.fail(new PlaybackError('cancelled', 'ABORTED'));
    await flush();

    expect(playback.pause).not.toHaveBeenCalled();
    jukebox.run({ round: 4, command: 'resume' });
    await flush();
    expect(playback.play).toHaveBeenCalledTimes(2);
  });
});

describe('failures', () => {
  test.each<PlaybackProblem>([
    'notInstalled',
    'notPremium',
    'cancelled',
    'offline',
    'connectionLost',
    'unplayable',
    'unknown',
  ])('reports %s and can be tried again', async (problem) => {
    playback.play.mockRejectedValueOnce(new PlaybackError(problem, 'CODE'));
    jukebox.run({ round: 4, command: 'play', uri: four });
    await flush();
    expect(jukebox.current).toEqual({ round: 4, status: 'failed', problem });

    jukebox.retry();
    await flush();
    expect(jukebox.current).toEqual({ round: 4, status: 'playing', problem: null });
    expect(playback.play).toHaveBeenLastCalledWith(four, expect.anything());
  });

  test('an unexpected error and a missing address are "unknown"', async () => {
    playback.play.mockRejectedValueOnce(new Error(four));
    jukebox.run({ round: 4, command: 'play', uri: four });
    await flush();
    jukebox.run({ round: 5, command: 'play' });
    await flush();

    expect(reports.filter(({ status }) => status === 'failed')).toEqual([
      { round: 4, status: 'failed', problem: 'unknown' },
      { round: 5, status: 'failed', problem: 'unknown' },
    ]);
    expect(JSON.stringify(reports)).not.toContain('spotify:');
  });

  test('silences the previous song when the next one fails', async () => {
    await playFour();
    playback.play.mockRejectedValueOnce(new PlaybackError('unplayable', 'INVALID_URI'));
    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();

    expect(playback.pause).toHaveBeenCalledTimes(1);
    expect(jukebox.current.status).toBe('failed');
  });

  test('retry does nothing while the music plays', async () => {
    await playFour();
    jukebox.retry();
    await flush();
    expect(playback.play).toHaveBeenCalledTimes(1);
  });

  test('a failed pause can be tried again', async () => {
    await playFour();
    playback.pause.mockRejectedValueOnce(new PlaybackError('connectionLost', 'CONNECTION_LOST'));
    jukebox.run({ round: 4, command: 'pause' });
    await flush();
    expect(jukebox.current.status).toBe('failed');

    jukebox.retry();
    await flush();
    expect(jukebox.current.status).toBe('paused');
  });
});

describe('time limits and switching to Spotify', () => {
  test('gives up on a connection that never answers, and can try again', async () => {
    playback.play.mockImplementationOnce(never);
    playback.disconnect.mockImplementationOnce(never);
    jukebox.run({ round: 4, command: 'play', uri: four });
    await jest.advanceTimersByTimeAsync(START_LIMIT_MS + RESET_LIMIT_MS);

    expect(jukebox.current).toEqual({ round: 4, status: 'failed', problem: 'connectionLost' });
    expect(playback.disconnect).toHaveBeenCalled();

    jukebox.retry();
    await flush();
    expect(jukebox.current.status).toBe('playing');
  });

  test('leaves time to sign in, then waits only briefly after returning', async () => {
    playback.play.mockImplementationOnce(never);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.setForeground(false);
    await jest.advanceTimersByTimeAsync(START_LIMIT_MS * 2);
    expect(jukebox.current.status).toBe('connecting');

    jukebox.setForeground(true);
    await jest.advanceTimersByTimeAsync(RETURN_LIMIT_MS);
    expect(jukebox.current).toEqual({ round: 4, status: 'failed', problem: 'cancelled' });
  });

  test('a sign-in that succeeds after returning counts', async () => {
    const signIn = hold();
    playback.play.mockReturnValueOnce(signIn.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.setForeground(false);
    // iOS suspends the timers, so an expired one fires right after returning, before the answer.
    await jest.advanceTimersByTimeAsync(AWAY_LIMIT_MS + 100);
    jukebox.setForeground(true);
    signIn.finish();
    await flush();

    expect(jukebox.current.status).toBe('playing');
  });

  test('ends even if nobody ever returns', async () => {
    playback.play.mockImplementationOnce(never);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.setForeground(false);
    await jest.advanceTimersByTimeAsync(AWAY_LIMIT_MS + RETURN_LIMIT_MS);

    expect(jukebox.current).toEqual({ round: 4, status: 'failed', problem: 'cancelled' });
  });

  test('silences a song that starts after we gave up on it', async () => {
    const slow = hold();
    playback.play.mockReturnValueOnce(slow.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    await jest.advanceTimersByTimeAsync(START_LIMIT_MS);
    expect(playback.pause).not.toHaveBeenCalled();
    slow.finish();
    await flush();

    expect(playback.pause).toHaveBeenCalled();
    expect(jukebox.current.status).toBe('failed');
  });

  test('a pause without an answer ends too', async () => {
    await playFour();
    playback.pause.mockImplementationOnce(never);
    jukebox.run({ round: 4, command: 'pause' });
    await jest.advanceTimersByTimeAsync(CONTROL_LIMIT_MS);
    expect(jukebox.current.status).toBe('failed');
  });
});

describe('lost connection', () => {
  test('carries on when Spotify can be reached again', async () => {
    await playFour();
    playback.refresh.mockResolvedValueOnce({
      connected: true,
      paused: false,
      uri: four,
      positionMs: 5,
    });
    playback.emit({ connected: false, uri: null, paused: null });
    await flush();

    expect(playback.refresh).toHaveBeenCalledTimes(1);
    expect(jukebox.current.status).toBe('playing');
  });

  test('replays the song of this round after a retry', async () => {
    await playFour();
    playback.refresh.mockRejectedValueOnce(new PlaybackError('connectionLost', 'NOT_CONNECTED'));
    playback.emit({ connected: false, uri: null, paused: null });
    await flush();
    expect(jukebox.current).toEqual({ round: 4, status: 'failed', problem: 'connectionLost' });

    jukebox.retry();
    await flush();
    expect(playback.play).toHaveBeenLastCalledWith(four, expect.anything());
    expect(playback.resume).not.toHaveBeenCalled();
  });

  test('waits with checking until our app is back on screen', async () => {
    await playFour();
    jukebox.setForeground(false);
    playback.emit({ connected: false, uri: null, paused: null });
    await flush();
    expect(playback.refresh).not.toHaveBeenCalled();

    playback.refresh.mockRejectedValueOnce(new PlaybackError('connectionLost', 'NOT_CONNECTED'));
    jukebox.setForeground(true);
    await flush();
    expect(jukebox.current.problem).toBe('connectionLost');
  });

  test('a pause survives it, and resume starts the right song', async () => {
    await playFour();
    jukebox.run({ round: 4, command: 'pause' });
    await flush();
    playback.refresh.mockRejectedValueOnce(new PlaybackError('connectionLost', 'NOT_CONNECTED'));
    jukebox.setForeground(false);
    jukebox.setForeground(true);
    await flush();
    expect(jukebox.current.status).toBe('paused');

    jukebox.run({ round: 4, command: 'resume' });
    await flush();
    expect(playback.play).toHaveBeenCalledTimes(2);
    expect(playback.play).toHaveBeenLastCalledWith(four, expect.anything());
  });
});

describe('end of the song and changes made in Spotify', () => {
  test('pauses when Spotify moves on, and resumes with our song', async () => {
    await playFour();
    await pastTheStart();
    playback.emit({ uri: other });
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);
    expect(jukebox.current.status).toBe('paused');

    jukebox.run({ round: 4, command: 'resume' });
    await flush();
    expect(playback.play).toHaveBeenLastCalledWith(four, expect.anything());
  });

  test('notices after returning to our app that Spotify moved on', async () => {
    await playFour();
    jukebox.setForeground(false);
    // iOS suspends our timers, but the time still passes.
    jest.setSystemTime(Date.now() + START_NEWS_MS);
    playback.refresh.mockResolvedValueOnce({
      connected: true,
      paused: false,
      uri: other,
      positionMs: 5,
    });
    jukebox.setForeground(true);
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);
  });

  test('late news about the previous song is not "moving on"', async () => {
    await playFour();
    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();
    playback.emit({ uri: four });
    playback.emit({ uri: five });
    await flush();
    expect(playback.pause).not.toHaveBeenCalled();
  });

  test('accepts our song under another address', async () => {
    jukebox.run({ round: 4, command: 'play', uri: four });
    await flush();
    playback.emit({ uri: 'spotify:track:relinked' });
    await flush();
    expect(playback.pause).not.toHaveBeenCalled();

    await pastTheStart();
    playback.emit({ uri: other });
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);
  });

  test('keeps playing when our song gets another address just after it started', async () => {
    await playFour();
    playback.emit({ uri: 'spotify:track:relinked' });
    await flush();
    expect(playback.pause).not.toHaveBeenCalled();

    await pastTheStart();
    playback.emit({ uri: four });
    playback.emit({ uri: 'spotify:track:relinked' });
    await flush();
    expect(playback.pause).not.toHaveBeenCalled();
    expect(jukebox.current.status).toBe('playing');

    playback.emit({ uri: other });
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);
  });

  test('keeps playing when news about the previous song comes after ours', async () => {
    await playFour();
    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();
    playback.emit({ uri: five });
    playback.emit({ uri: four });
    playback.emit({ uri: five });
    await flush();
    expect(playback.pause).not.toHaveBeenCalled();
    expect(jukebox.current).toEqual({ round: 5, status: 'playing', problem: null });

    // The previous song is not taken for ours: hearing it later does count.
    await pastTheStart();
    playback.emit({ uri: four });
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);
  });

  test('leaves other music alone that someone starts while we are paused', async () => {
    await playFour();
    jukebox.run({ round: 4, command: 'pause' });
    await flush();
    playback.emit({ uri: other, paused: false });
    await flush();
    expect(playback.pause).toHaveBeenCalledTimes(1);

    jukebox.run({ round: 4, command: 'resume' });
    await flush();
    expect(playback.play).toHaveBeenCalledTimes(2);
  });

  test('follows a pause in Spotify, but not a short one while loading', async () => {
    await playFour();
    playback.emit({ paused: true });
    await jest.advanceTimersByTimeAsync(SETTLE_MS / 2);
    playback.emit({ paused: false });
    await jest.advanceTimersByTimeAsync(SETTLE_MS);
    expect(jukebox.current.status).toBe('playing');

    playback.emit({ paused: true });
    await jest.advanceTimersByTimeAsync(SETTLE_MS);
    expect(jukebox.current.status).toBe('paused');

    playback.emit({ paused: false });
    await jest.advanceTimersByTimeAsync(SETTLE_MS);
    expect(jukebox.current.status).toBe('playing');
    expect(playback.play).toHaveBeenCalledTimes(1);
  });
});

describe('dispose', () => {
  test('stops the music and all reports', async () => {
    await playFour();
    reports = [];
    jukebox.dispose();
    jukebox.run({ round: 5, command: 'play', uri: five });
    await flush();

    expect(playback.pause).toHaveBeenCalledTimes(1);
    expect(playback.play).toHaveBeenCalledTimes(1);
    expect(playback.listeners.size).toBe(0);
    expect(reports).toEqual([]);
  });

  test('gives up on a sign-in and silences it if it still succeeds', async () => {
    const slow = hold();
    playback.play.mockReturnValueOnce(slow.promise);
    jukebox.run({ round: 4, command: 'play', uri: four });
    jukebox.dispose();
    expect(playback.disconnect).toHaveBeenCalled();
    slow.finish();
    await flush();

    expect(playback.pause).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  });

  test('does not touch Spotify when nothing was played', () => {
    jukebox.dispose();
    expect(playback.pause).not.toHaveBeenCalled();
    expect(playback.disconnect).not.toHaveBeenCalled();
  });
});
