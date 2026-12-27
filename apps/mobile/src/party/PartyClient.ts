import type { Action, Settings, TeamId } from '@multi-hits/game';
import {
  CLOSE_CODES,
  parseServerMessage,
  type ClientMessage,
  type ErrorCode,
  type JukeboxStatus,
  type PlaybackProblem,
  type PlayerColour,
  type RoomView,
  type ServerMessage,
} from '@multi-hits/protocol';

import { socketUrl } from './address';
import type { Seat, SeatStore } from './seatStore';

/** Why this device is not, or no longer, in a room. */
export type PartyProblem = ErrorCode | 'unreachable' | 'replaced';

export type PartyStatus =
  /** Reading whether this device was in a room before. */
  | 'starting'
  | 'idle'
  /** Creating, joining, or returning after a restart: there is no room to show yet. */
  | 'entering'
  | 'online'
  /** The last known room stays on screen while the connection is restored. */
  | 'reconnecting';

export interface PartySnapshot {
  readonly status: PartyStatus;
  /** Code of the room this device has a place in, also when it is not connected. */
  readonly code: string | null;
  /** Origin of the server that this room is on. */
  readonly server: string | null;
  readonly room: RoomView | null;
  /** Also remembers players who left, because their records may still be on screen. */
  readonly colours: Readonly<Record<string, PlayerColour>>;
  readonly problem: PartyProblem | null;
  /** Reconnecting is taking so long that people should check something. */
  readonly struggling: boolean;
  /** Goes up every time the server lets us in, when it may have missed something from us. */
  readonly visit: number;
}

export type PlaybackMessage = Extract<ServerMessage, { type: 'playback' }>;

/** The part of a browser `WebSocket` that is used here. */
export interface Socket {
  onopen: (() => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: { code: number }) => void) | null;
  onerror: (() => void) | null;
  send(data: string): void;
  close(): void;
}

export interface PartyClientOptions {
  readonly openSocket: (url: string) => Socket;
  readonly store: SeatStore;
  /** Calls back when the app or page is visible again, or the network returned. */
  readonly onWake: (listener: () => void) => () => void;
}

type Entry = Extract<ClientMessage, { type: 'create' | 'join' | 'rejoin' }>;

/** How long the server may take to answer before we call it unreachable. */
export const ENTER_LIMIT_MS = 8_000;
/** After waking up, a connection that stays silent this long is considered broken. */
export const PROBE_LIMIT_MS = 2_500;
export const RETRY_DELAYS_MS = [300, 1_000, 2_000, 3_000, 5_000] as const;
/** The server asked us to slow down. It counts attempts per minute. */
export const SLOW_RETRY_MS = 20_000;
const STRUGGLING_AFTER = 4;

const NOWHERE: PartySnapshot = {
  status: 'idle',
  code: null,
  server: null,
  room: null,
  colours: {},
  problem: null,
  struggling: false,
  visit: 0,
};

/**
 * The connection of this device with a party. Knows nothing about React: screens subscribe to
 * snapshots. After losing the connection it returns to the same seat by itself.
 */
export class PartyClient {
  private snapshot: PartySnapshot = { ...NOWHERE, status: 'starting' };
  private readonly listeners = new Set<() => void>();
  private readonly playbackListeners = new Set<(message: PlaybackMessage) => void>();
  private readonly refusalListeners = new Set<(code: ErrorCode) => void>();

  private seat: Seat | null = null;
  private socket: Socket | null = null;
  /** Set until the server answered it. */
  private entry: { message: Entry; server: string } | null = null;
  private attempts = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** Difference between the server's clock and ours, for this connection. */
  private clockOffset: number | null = null;
  /** What the server last sent, before our own changes. */
  private room: RoomView | null = null;
  /** Shown at once, so controls do not jump back while the server still has to confirm. */
  private pendingSettings: Settings | null = null;
  /** Whether they include a new length. If not, the server may pick one that suits the group. */
  private pendingLength = false;
  private lastPlayback: PlaybackMessage | null = null;
  private lastJukeboxStatus: Extract<ClientMessage, { type: 'jukeboxStatus' }> | null = null;

  private readonly stopListening: () => void;

  constructor(private readonly options: PartyClientOptions) {
    this.stopListening = options.onWake(() => this.wake());
    void options.store.load().then((seat) => {
      // Someone was quicker than the storage.
      if (this.snapshot.status !== 'starting') return;
      this.seat = seat;
      this.change({ status: 'idle', code: seat?.code ?? null, server: seat?.server ?? null });
    });
  }

  readonly getSnapshot = (): PartySnapshot => this.snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Music commands for this device. A new listener first gets the command that still holds. */
  onPlayback(listener: (message: PlaybackMessage) => void): () => void {
    this.playbackListeners.add(listener);
    if (this.lastPlayback) listener(this.lastPlayback);
    return () => this.playbackListeners.delete(listener);
  }

  /** The server refused something while we stay in the room. */
  onRefusal(listener: (code: ErrorCode) => void): () => void {
    this.refusalListeners.add(listener);
    return () => this.refusalListeners.delete(listener);
  }

  // Coming and going

  create(server: string, name: string, canPlayMusic: boolean): void {
    this.enter(server, { type: 'create', name, canPlayMusic });
  }

  join(server: string, code: string, name: string, canPlayMusic: boolean): void {
    this.enter(server, { type: 'join', code, name, canPlayMusic });
  }

  /** Returns to the seat from before a restart, or takes it back from another tab. */
  resume(): void {
    const { seat, snapshot } = this;
    if (!seat || snapshot.status === 'entering' || snapshot.status === 'online') return;
    this.attempts = 0;
    this.change({
      status: this.room ? 'reconnecting' : 'entering',
      problem: null,
      struggling: false,
    });
    this.open(seat.server, rejoin(seat));
  }

  leave(): void {
    this.send({ type: 'leave' });
    this.forget(null);
  }

  /** Stops trying to create or join, or to return. The seat stays, so `resume` still works. */
  cancel(): void {
    if (this.snapshot.status !== 'entering') return;
    this.disconnect();
    this.change({ status: 'idle' });
  }

  clearProblem(): void {
    if (this.snapshot.problem !== null) this.change({ problem: null });
  }

  /** For tests. The app keeps one client for as long as it runs. */
  dispose(): void {
    this.disconnect();
    this.stopListening();
    this.listeners.clear();
  }

  // In the room

  /** `round` is the round the player was looking at when they decided. */
  act(round: number, action: Action): void {
    if (this.room?.session?.round !== round) return;
    this.send({ type: 'action', round, action });
  }

  updateSettings(settings: Settings): void {
    const before = this.pendingSettings ?? this.room?.settings;
    if (this.send({ type: 'updateSettings', settings })) {
      this.pendingLength =
        (this.pendingSettings !== null && this.pendingLength) ||
        before?.songsToWin !== settings.songsToWin ||
        before.rounds !== settings.rounds;
      this.pendingSettings = settings;
      this.showRoom();
    }
  }

  setFavourites(songIds: readonly string[]): void {
    this.send({ type: 'setFavourites', songIds });
  }

  setJukebox(playerId: string | null): void {
    this.send({ type: 'setJukebox', playerId });
  }

  kick(playerId: string): void {
    this.send({ type: 'kick', playerId });
  }

  setTeam(playerId: string, team: TeamId): void {
    this.send({ type: 'setTeam', playerId, team });
  }

  shuffleTeams(): void {
    this.send({ type: 'shuffleTeams' });
  }

  start(): void {
    this.send({ type: 'start' });
  }

  playAgain(): void {
    this.send({ type: 'playAgain' });
  }

  reportMusic(round: number, status: JukeboxStatus, problem: PlaybackProblem | null): void {
    this.lastJukeboxStatus = {
      type: 'jukeboxStatus',
      round,
      status,
      ...(problem === null ? {} : { problem }),
    };
    this.send(this.lastJukeboxStatus);
  }

  // Connection

  private enter(server: string, message: Entry): void {
    if (this.snapshot.status === 'entering') return;
    // One seat at a time: a new party means leaving the old one.
    if (this.snapshot.status === 'online') this.send({ type: 'leave' });
    this.forget(null);
    this.change({ status: 'entering' });
    this.open(server, message);
  }

  private open(server: string, message: Entry): void {
    this.disconnect();
    this.entry = { message, server };
    this.clockOffset = null;

    let socket: Socket;
    try {
      socket = this.options.openSocket(socketUrl(server));
    } catch {
      // Not an address, or a secure page that may not open an insecure connection.
      this.lost();
      return;
    }
    this.socket = socket;
    this.wait(ENTER_LIMIT_MS, () => this.lost());
    const ifCurrent =
      <Args extends unknown[]>(handle: (...args: Args) => void) =>
      (...args: Args) => {
        if (this.socket === socket) handle(...args);
      };
    socket.onopen = ifCurrent(() => socket.send(JSON.stringify(message)));
    socket.onmessage = ifCurrent(({ data }) => {
      const received = typeof data === 'string' ? parseServerMessage(data) : null;
      if (received) this.receive(received);
    });
    socket.onclose = ifCurrent(({ code }) => this.closed(code));
    // A close always follows, but not on every platform with the same speed.
    socket.onerror = ifCurrent(() => this.lost());
  }

  private closed(code: number): void {
    if (code === CLOSE_CODES.replaced) this.stop('replaced');
    else if (code === CLOSE_CODES.tooManyRequests) this.stop('tooManyRequests');
    else this.lost();
  }

  /** The connection failed. Tries again if there is a seat to return to. */
  private lost(): void {
    const { entry } = this;
    this.disconnect();
    if (!this.seat || (entry && entry.message.type !== 'rejoin')) {
      this.change({ status: 'idle', problem: 'unreachable' });
      return;
    }
    this.retryAfter(RETRY_DELAYS_MS[Math.min(this.attempts, RETRY_DELAYS_MS.length - 1)]!);
  }

  private retryAfter(delay: number): void {
    this.attempts += 1;
    this.change({
      status: this.room ? 'reconnecting' : 'entering',
      struggling: this.attempts >= STRUGGLING_AFTER,
    });
    this.wait(delay, () => this.returnToSeat());
  }

  private returnToSeat(): void {
    if (this.seat) this.open(this.seat.server, rejoin(this.seat));
  }

  /** Phones freeze a page or app in the background, often without closing its connection. */
  private wake(): void {
    const { status } = this.snapshot;
    if (status === 'online') {
      if (!this.entry) this.probe();
    } else if (this.seat && !this.socket && (status === 'reconnecting' || status === 'entering')) {
      this.returnToSeat();
    }
  }

  /** Asks for something that the server always answers and that changes nothing. */
  private probe(): void {
    const { room, seat } = this;
    if (!room || !seat) return;
    const isJukebox = room.you === room.jukeboxId;
    // Returning to our own seat would make the server start the music again.
    const { status, problem } = room.jukebox;
    const question: ClientMessage = isJukebox
      ? (this.currentMusicStatus() ?? {
          type: 'jukeboxStatus',
          round: roundOf(room),
          status,
          ...(problem === null ? {} : { problem }),
        })
      : rejoin(seat);
    this.wait(PROBE_LIMIT_MS, () => {
      this.disconnect();
      this.change({ status: 'reconnecting' });
      this.returnToSeat();
    });
    this.send(question);
  }

  private currentMusicStatus() {
    const { lastJukeboxStatus: last, room } = this;
    return last && last.round === roundOf(room) ? last : null;
  }

  private receive(message: ServerMessage): void {
    // Any sign of life will do; while entering, only an answer counts.
    if (!this.entry) this.stopWaiting();
    switch (message.type) {
      case 'joined':
        this.joined(message.code, message.secret);
        return;
      case 'room':
        this.receiveRoom(message.room);
        return;
      case 'playback':
        this.lastPlayback = message;
        this.playbackListeners.forEach((listener) => listener(message));
        this.repeatMusicStatus(message);
        return;
      case 'error':
        this.refused(message.code);
    }
  }

  private joined(code: string, secret: string): void {
    const server = this.entry?.server ?? this.seat?.server;
    if (server === undefined) return;
    this.stopWaiting();
    this.entry = null;
    this.attempts = 0;
    this.pendingSettings = null;
    this.seat = { server, code, secret };
    void this.options.store.save(this.seat);
    // The room itself follows right after this message.
    this.change({ code, server, visit: this.snapshot.visit + 1 });
  }

  private receiveRoom(room: RoomView): void {
    this.room = room;
    if (room.session) {
      // The message that travelled fastest tells the time best.
      const offset = room.session.serverNow - Date.now();
      this.clockOffset = Math.max(this.clockOffset ?? -Infinity, offset);
    }
    const { songsToWin, rounds } = room.settings;
    const pending =
      this.pendingSettings && !this.pendingLength
        ? { ...this.pendingSettings, songsToWin, rounds }
        : this.pendingSettings;
    // From now on this is what we show and send, so the server's length is not undone by accident.
    this.pendingSettings = pending;
    if (
      pending &&
      (room.session || room.hostId !== room.you || sameSettings(room.settings, pending))
    ) {
      this.pendingSettings = null;
    }
    this.showRoom({ status: 'online', problem: null, struggling: false });
  }

  private refused(code: ErrorCode): void {
    const { entry } = this;
    if (entry) {
      if (entry.message.type === 'rejoin' && code === 'tooManyRequests') {
        this.disconnect();
        this.retryAfter(SLOW_RETRY_MS);
      } else this.forget(code);
      return;
    }
    if (code === 'removed' || code === 'roomGone') {
      this.forget(code);
      return;
    }
    this.pendingSettings = null;
    this.showRoom();
    this.refusalListeners.forEach((listener) => listener(code));
  }

  /** After returning, the server does not know what this phone is doing with the music. */
  private repeatMusicStatus({ command, round }: PlaybackMessage): void {
    const last = this.currentMusicStatus();
    if (command !== 'play' || last?.round !== round || last.status === 'idle') return;
    this.send(last);
  }

  /** Not wanted here any more, but the seat stays ours until someone chooses otherwise. */
  private stop(problem: PartyProblem): void {
    this.disconnect();
    this.clearRoom();
    this.change({ status: 'idle', room: null, problem });
  }

  private forget(problem: PartyProblem | null): void {
    this.disconnect();
    this.clearRoom();
    this.seat = null;
    void this.options.store.clear();
    this.change({ ...NOWHERE, visit: this.snapshot.visit, problem });
  }

  private clearRoom(): void {
    this.room = null;
    this.pendingSettings = null;
    this.lastPlayback = null;
    this.lastJukeboxStatus = null;
  }

  private disconnect(): void {
    const { socket } = this;
    this.stopWaiting();
    this.entry = null;
    this.socket = null;
    try {
      socket?.close();
    } catch {
      // It never opened.
    }
  }

  private send(message: ClientMessage): boolean {
    if (!this.socket || this.entry || this.snapshot.status !== 'online') return false;
    try {
      this.socket.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  private wait(ms: number, then: () => void): void {
    this.stopWaiting();
    this.timer = setTimeout(then, ms);
  }

  private stopWaiting(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  // What the screens see

  private showRoom(change: Partial<PartySnapshot> = {}): void {
    const { room, pendingSettings } = this;
    if (!room) return;
    const colours = { ...this.snapshot.colours };
    for (const { id, colour } of room.players) colours[id] = colour;
    this.change({
      ...change,
      colours,
      room: {
        ...room,
        settings: pendingSettings ?? room.settings,
        // A countdown trusts `serverNow` to be the time at which it is shown.
        session: room.session && {
          ...room.session,
          serverNow: Date.now() + (this.clockOffset ?? 0),
        },
      },
    });
  }

  private change(change: Partial<PartySnapshot>): void {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

const rejoin = ({ code, secret }: Seat): Entry => ({ type: 'rejoin', code, secret });

/** 0 in the lobby, as on the server. */
const roundOf = (room: RoomView | null): number => room?.session?.round ?? 0;

/** The server can return the fields in another order. */
const sameSettings = (a: Settings, b: Settings): boolean =>
  (Object.keys(b) as (keyof Settings)[]).every(
    (key) => JSON.stringify(a[key]) === JSON.stringify(b[key]),
  );
