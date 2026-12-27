import { DEFAULT_SETTINGS, type Settings } from '@multi-hits/game';
import type { RoomView, ServerMessage } from '@multi-hits/protocol';
import { beforeEach, describe, expect, it } from 'vitest';

import { createLibrary } from './library';
import { Room, RoomError, type Connection, type RoomMessage } from './room';
import { testSongs } from './testing';

const OFFLINE = 15_000;

class Device implements Connection {
  messages: ServerMessage[] = [];
  closed: number | null = null;
  id = '';
  send(message: ServerMessage) {
    this.messages.push(message);
  }
  close(code: number) {
    this.closed = code;
  }
  get room(): RoomView {
    return this.messages.findLast((message) => message.type === 'room')!.room;
  }
  get secret(): string {
    return this.messages.findLast((message) => message.type === 'joined')!.secret;
  }
  get playback() {
    return this.messages.filter((message) => message.type === 'playback');
  }
}

describe('Room', () => {
  let room: Room;
  let now: number;

  beforeEach(() => {
    now = 1_000_000;
    room = new Room('ABCD', { library: createLibrary(testSongs), offlineAfterMs: OFFLINE }, now);
  });

  const enter = (name: string, canPlayMusic = false) => {
    const device = new Device();
    device.id = room.join(name, canPlayMusic, device, now);
    return device;
  };
  const say = (device: Device, message: RoomMessage) => room.handle(device.id, message, now);
  const drop = (device: Device) => room.drop(device.id, device, now);
  const wait = (ms: number) => {
    now += ms;
    room.tick(now);
  };
  const back = (device: Device) => {
    const next = new Device();
    next.id = room.rejoin(device.secret, next, now)!;
    return next;
  };
  const settings = (change: Partial<Settings>): RoomMessage => ({
    type: 'updateSettings',
    settings: { ...DEFAULT_SETTINGS, songsToWin: 3, ...change },
  });
  const expectRefused = (code: string, run: () => void) => {
    let error: unknown;
    try {
      run();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(RoomError);
    expect((error as RoomError).code).toBe(code);
  };

  it('makes the creator host and jukebox, and gives everyone another colour', () => {
    const ann = enter('Ann', true);
    enter('Bo', true);
    expect(ann.room).toMatchObject({ hostId: ann.id, jukeboxId: ann.id, you: ann.id });
    expect(new Set(ann.room.players.map(({ colour }) => colour)).size).toBe(2);
  });

  it('gives the music to the first phone when the host is in a browser', () => {
    const ann = enter('Ann');
    expect(ann.room.jukeboxId).toBeNull();
    const bo = enter('Bo', true);
    enter('Cy', true);
    expect(ann.room.jukeboxId).toBe(bo.id);

    say(ann, { type: 'setJukebox', playerId: null });
    enter('Di', true);
    expect(ann.room.jukeboxId).toBeNull();
    expectRefused('notAllowed', () => say(ann, { type: 'setJukebox', playerId: ann.id }));
    expectRefused('notAllowed', () => say(bo, { type: 'setJukebox', playerId: bo.id }));
  });

  it('refuses a name that is in use and a thirteenth player', () => {
    enter('Zoë');
    expectRefused('nameTaken', () => enter('ZOË'));
    for (let index = 0; index < 11; index++) enter(`P${index}`);
    expectRefused('roomFull', () => enter('Late'));
  });

  it('explains why a game cannot start', () => {
    const ann = enter('Ann', true);
    expect(ann.room.startBlockedBy).toBe('needMorePlayers');
    expectRefused('notAllowed', () => say(ann, { type: 'start' }));
    const others = ['Bo', 'Cy', 'Di', 'Ed', 'Flo', 'Gus'].map((name) => enter(name));
    expect(ann.room.startBlockedBy).toBe('tooManyPlayers');

    say(ann, settings({ mode: 'whose' }));
    expect(ann.room.startBlockedBy).toBe('needFavourites');
    for (const [index, device] of [ann, ...others].entries()) {
      const songIds = testSongs.slice(index * 3, index * 3 + 3).map(({ id }) => id);
      say(device, { type: 'setFavourites', songIds });
    }
    expect(ann.room.startBlockedBy).toBeNull();
    expect(others[0]!.room.players[0]!.favouriteCount).toBe(3);
    expect(JSON.stringify(others[0]!.room)).not.toContain('song-id');

    say(ann, settings({ mode: 'year', decades: [1890] }));
    expect(ann.room).toMatchObject({ startBlockedBy: 'notEnoughSongs', matchingSongs: 0 });
    expectRefused('badMessage', () => say(ann, { type: 'setFavourites', songIds: ['unknown'] }));
  });

  it('blocks the start while the jukebox is offline', () => {
    const ann = enter('Ann');
    const bo = enter('Bo', true);
    enter('Cy');
    drop(bo);
    wait(OFFLINE);
    expect(ann.room).toMatchObject({
      startBlockedBy: 'jukeboxOffline',
      jukebox: { status: 'failed', problem: 'connectionLost' },
    });
    back(bo);
    expect(ann.room).toMatchObject({ startBlockedBy: null, jukebox: { status: 'idle' } });
  });

  it('moves the host only after the player shows as offline', () => {
    const ann = enter('Ann');
    const bo = enter('Bo');
    enter('Cy');
    drop(ann);
    wait(OFFLINE - 1);
    expect(bo.room.hostId).toBe(ann.id);
    wait(1);
    expect(bo.room.hostId).toBe(bo.id);
    expect(bo.room.players[0]!.online).toBe(false);
    const ann2 = back(ann);
    expect(ann2.room).toMatchObject({ hostId: bo.id, you: ann.id });
    expect(ann2.room.players[0]!.online).toBe(true);
  });

  it('replaces the old connection of the same player', () => {
    const ann = enter('Ann');
    const again = back(ann);
    expect(ann.closed).toBe(4000);
    drop(ann);
    wait(OFFLINE);
    expect(again.room.players[0]!.online).toBe(true);
    expect(room.rejoin('wrong', new Device(), now)).toBeNull();
  });

  it('suggests a length for the number of players until the host chooses one', () => {
    const length = () => [ann.room.settings.songsToWin, ann.room.settings.rounds];
    const ann = enter('Ann');
    expect(length()).toEqual([10, 10]);
    enter('Bo');
    const cy = enter('Cy');
    expect(length()).toEqual([8, 10]);
    // Another setting is not a choice of length.
    const change = { ...ann.room.settings, answerSeconds: 30 as const };
    say(ann, { type: 'updateSettings', settings: change });
    enter('Di');
    expect(length()).toEqual([6, 10]);
    say(cy, { type: 'leave' });
    expect(length()).toEqual([8, 10]);

    say(ann, { type: 'updateSettings', settings: { ...ann.room.settings, songsToWin: 4 } });
    enter('Ed');
    expect(length()).toEqual([4, 10]);
  });

  describe('during a game', () => {
    let ann: Device;
    let bo: Device;
    let cy: Device;

    beforeEach(() => {
      ann = enter('Ann', true);
      bo = enter('Bo');
      cy = enter('Cy', true);
      say(ann, settings({ mode: 'year', rounds: 5, answerSeconds: 30 }));
      say(ann, { type: 'start' });
    });
    const guess = (device: Device) =>
      say(device, {
        type: 'action',
        round: device.room.session!.round,
        action: { type: 'guessYear', year: 1980 },
      });
    const next = () =>
      say(ann, { type: 'action', round: ann.room.session!.round, action: { type: 'next' } });

    it('starts the clock when the music plays', () => {
      expect(ann.playback).toMatchObject([{ round: 1, command: 'play' }]);
      expect(bo.room).toMatchObject({ jukebox: { status: 'connecting' } });
      expect(bo.room.session!.deadlineAt).toBeNull();

      say(bo, { type: 'jukeboxStatus', round: 1, status: 'playing' });
      say(ann, { type: 'jukeboxStatus', round: 0, status: 'playing' });
      expect(bo.room.session!.deadlineAt).toBeNull();

      now += 2000;
      say(ann, { type: 'jukeboxStatus', round: 1, status: 'playing' });
      expect(bo.room.session!.deadlineAt).toBe(now + 30_000);
      wait(30_000);
      expect(bo.room.session!.phase).toBe('revealed');
    });

    it('shows music problems to everyone', () => {
      say(ann, { type: 'jukeboxStatus', round: 1, status: 'failed', problem: 'notPremium' });
      expect(bo.room.jukebox).toEqual({ status: 'failed', problem: 'notPremium' });
    });

    it('starts the clock right away without a jukebox', () => {
      say(ann, { type: 'setJukebox', playerId: null });
      expect(ann.playback.at(-1)).toMatchObject({ command: 'stop' });
      expect(bo.room.session!.deadlineAt).toBe(now + 30_000);
      [ann, bo, cy].forEach(guess);
      next();
      expect(bo.room.session).toMatchObject({ round: 2, deadlineAt: now + 30_000 });
    });

    it('plays the current song on another phone', () => {
      say(ann, { type: 'setJukebox', playerId: cy.id });
      expect(ann.playback.at(-1)).toMatchObject({ command: 'stop' });
      expect(cy.playback).toMatchObject([{ round: 1, command: 'play' }]);
      expect(cy.playback[0]!.uri).toBe(ann.playback[0]!.uri);
    });

    it('repeats the music command when the jukebox returns', () => {
      drop(ann);
      wait(OFFLINE);
      expect(bo.room.jukebox).toEqual({ status: 'failed', problem: 'connectionLost' });
      const ann2 = back(ann);
      expect(ann2.messages.map(({ type }) => type)).toEqual(['joined', 'room', 'playback']);
      expect(ann2.playback[0]).toEqual(ann.playback[0]);
      expect(ann2.room.jukebox.status).toBe('connecting');
    });

    it('keeps going when the jukebox leaves', () => {
      say(ann, { type: 'leave' });
      expect(ann.playback.at(-1)).toMatchObject({ command: 'stop' });
      expect(bo.room).toMatchObject({
        hostId: bo.id,
        jukeboxId: null,
        jukebox: { status: 'failed', problem: 'connectionLost' },
      });
      // Year needs two players, so the game goes on.
      expect(bo.room.session!.endReason).toBeNull();
      say(bo, { type: 'setJukebox', playerId: cy.id });
      expect(cy.playback).toMatchObject([{ round: 1, command: 'play' }]);
    });

    it('ignores actions for another round and refuses those that are not allowed', () => {
      say(bo, { type: 'action', round: 7, action: { type: 'reveal' } });
      expect(bo.room.session!.phase).toBe('answering');
      expectRefused('notAllowed', () =>
        say(bo, { type: 'action', round: 1, action: { type: 'reveal' } }),
      );
      expectRefused('notAllowed', () => say(ann, settings({})));
      expectRefused('notAllowed', () => say(bo, { type: 'playAgain' }));
    });

    it('lets late joiners wait for the next game', () => {
      const di = enter('Di');
      expect(di.room.players.at(-1)).toMatchObject({ waiting: true });
      expect(di.room.session).toMatchObject({ you: null, can: [] });
      expect(di.room.session!.players).toHaveLength(3);

      say(ann, { type: 'playAgain' });
      expect(ann.playback.at(-1)).toMatchObject({ command: 'stop' });
      expect(di.room.session).toBeNull();
      say(ann, { type: 'start' });
      expect(di.room.session!.players).toHaveLength(4);
    });

    it('removes players', () => {
      expectRefused('notAllowed', () => say(ann, { type: 'kick', playerId: ann.id }));
      say(ann, { type: 'kick', playerId: bo.id });
      expect(bo.messages.at(-1)).toEqual({ type: 'error', code: 'removed' });
      expect(room.isConnected(bo.id, bo)).toBe(false);
      expect(room.rejoin(bo.secret, new Device(), now)).toBeNull();
      expect(ann.room.session!.players).toHaveLength(2);
      say(ann, { type: 'kick', playerId: cy.id });
      expect(ann.room.session!.endReason).toBe('tooFewPlayers');
      expect(ann.playback.at(-1)).toMatchObject({ command: 'stop' });
    });

    /** Everyone guesses right, except Bo when `boMisses`. */
    const playToEnd = (boMisses = false) => {
      while (ann.room.session!.endReason === null) {
        for (const device of [ann, bo, cy]) {
          // Bo is fifty years off, the others are always right, so luck plays no part.
          const { uri } = ann.playback.findLast(({ command }) => command === 'play')!;
          const year =
            testSongs.find((song) => song.uri === uri)!.year - (device === bo && boMisses ? 50 : 0);
          const { round } = device.room.session!;
          say(device, { type: 'action', round, action: { type: 'guessYear', year } });
        }
        if (ann.room.session!.endReason === null) next();
      }
    };
    const wins = (device = ann) => device.room.players.map((player) => player.wins);

    it('lets the music play on after the last reveal, until the lobby', () => {
      playToEnd();
      wait(1000);
      expect(ann.playback.at(-1)).toMatchObject({ command: 'play' });
      say(ann, { type: 'playAgain' });
      expect(ann.playback.at(-1)).toMatchObject({ command: 'stop' });
    });

    it('counts a win once for every winner, and keeps it while someone stays', () => {
      expect(wins()).toEqual([0, 0, 0]);
      playToEnd(true);
      expect(wins()).toEqual([1, 0, 1]);
      wait(1000);
      drop(cy);
      wait(OFFLINE);
      cy = back(cy);
      expect(wins(cy)).toEqual([1, 0, 1]);

      say(ann, { type: 'playAgain' });
      expect(wins()).toEqual([1, 0, 1]);
      say(ann, { type: 'start' });
      expect(wins()).toEqual([1, 0, 1]);
      playToEnd();
      expect(wins()).toEqual([2, 1, 2]);

      say(cy, { type: 'leave' });
      enter('Cy');
      expect(wins()).toEqual([2, 1, 0]);
    });

    it('gives nobody a win for a game that was stopped or lost its players', () => {
      say(ann, { type: 'playAgain' });
      expect(wins()).toEqual([0, 0, 0]);
      say(ann, { type: 'start' });
      say(bo, { type: 'leave' });
      say(cy, { type: 'leave' });
      expect(ann.room.session!.winnerIds).toEqual([ann.id]);
      expect(wins()).toEqual([0]);
    });
  });

  it('silences a phone that missed that another one took over the music', () => {
    const ann = enter('Ann');
    let phone = enter('Bo', true);
    const other = enter('Cy', true);
    say(ann, settings({ mode: 'year' }));
    say(ann, { type: 'start' });
    expect(phone.playback.at(-1)!.command).toBe('play');
    drop(phone);
    say(ann, { type: 'setJukebox', playerId: other.id });
    phone = back(phone);
    expect(phone.playback).toEqual([{ type: 'playback', round: 1, command: 'stop' }]);
    expect(other.playback.at(-1)!.command).toBe('play');
  });

  it('starts the timer when the jukebox leaves before its song plays', () => {
    const ann = enter('Ann');
    const phone = enter('Bo', true);
    enter('Cy');
    say(ann, settings({ mode: 'year', answerSeconds: 30 }));
    say(ann, { type: 'start' });
    expect(ann.room.session!.deadlineAt).toBeNull();
    say(phone, { type: 'leave' });
    expect(ann.room.session!.deadlineAt).toBe(now + 30_000);
  });

  it('gives the name of someone who is gone to a newcomer, but only in the lobby', () => {
    const ann = enter('Ann');
    const bo = enter('Bo');
    drop(bo);
    expect(() => enter('Bo')).toThrow(RoomError);
    wait(OFFLINE);
    enter('bo');
    expect(ann.room.players.map(({ name }) => name)).toEqual(['Ann', 'bo']);
  });

  describe('teams', () => {
    const teams = (device: Device) => device.room.players.map(({ team }) => team).join('');
    const four = () => ['Ann', 'Bo', 'Cas', 'Dee'].map((name) => enter(name));

    it('fills the smallest team, and lets people move themselves', () => {
      const [ann, bo] = four() as [Device, Device];
      expect(teams(ann)).toBe('ABAB');
      say(bo, { type: 'setTeam', playerId: bo.id, team: 'A' });
      expect(teams(ann)).toBe('AAAB');
      expect(teams(back(ann))).toBe('AAAB');
      expectRefused('notAllowed', () => say(bo, { type: 'setTeam', playerId: ann.id, team: 'B' }));
      say(ann, { type: 'setTeam', playerId: bo.id, team: 'B' });
      expect(teams(bo)).toBe('ABAB');
      expectRefused('notAllowed', () => say(ann, { type: 'setTeam', playerId: 'x', team: 'B' }));
    });

    it('shuffles into equal teams, for the host only', () => {
      const [ann, bo] = four() as [Device, Device];
      enter('Eve');
      const seen = new Set<string>();
      for (let i = 0; i < 40; i += 1) {
        say(ann, { type: 'shuffleTeams' });
        seen.add(teams(ann));
        expect([...teams(ann)].filter((team) => team === 'A')).toHaveLength(3);
      }
      expect(seen.size).toBeGreaterThan(1);
      expectRefused('notAllowed', () => say(bo, { type: 'shuffleTeams' }));
    });

    it('needs somebody in both teams, but only when teams play', () => {
      const [ann, bo, , dee] = four() as [Device, Device, Device, Device];
      for (const { id } of [bo, dee]) say(ann, { type: 'setTeam', playerId: id, team: 'A' });
      say(ann, settings({ mode: 'teamTimeline' }));
      expect(ann.room.startBlockedBy).toBe('needBothTeams');
      say(ann, settings({ mode: 'timeline' }));
      expect(ann.room.startBlockedBy).toBeNull();
    });

    it('gives everybody in the winning team a win', () => {
      const [ann, bo, cas, dee] = four() as [Device, Device, Device, Device];
      say(ann, settings({ mode: 'teamTimeline' }));
      say(ann, { type: 'start' });
      expectRefused('notAllowed', () => say(ann, { type: 'shuffleTeams' }));
      expectRefused('notAllowed', () => say(cas, { type: 'setTeam', playerId: cas.id, team: 'B' }));

      const devices = new Map([ann, bo, cas, dee].map((device) => [device.id, device]));
      const view = () => ann.room.session!;
      while (view().endReason === null) {
        const { round, teams: sides, activePlayerId } = view();
        const captain = sides.find(({ id }) => id === activePlayerId)!.captainId;
        say(devices.get(captain)!, { type: 'action', round, action: { type: 'place', slot: 0 } });
        say(ann, { type: 'action', round, action: { type: 'reveal' } });
        if (view().endReason === null)
          say(ann, { type: 'action', round, action: { type: 'next' } });
      }
      const { winnerIds } = view();
      for (const { team, wins } of ann.room.players) {
        expect(wins).toBe(winnerIds.includes(team) ? 1 : 0);
      }
    });
  });
});
