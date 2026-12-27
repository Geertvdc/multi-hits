import { DEFAULT_SETTINGS, type SessionView } from '@multi-hits/game';
import type { ClientMessage, RoomPlayer, RoomView, ServerMessage } from '@multi-hits/protocol';

import { PartyClient, type Socket } from './PartyClient';
import type { Seat, SeatStore } from './seatStore';

/** For tests only: a connection of which the test plays the server. */
export class FakeSocket implements Socket {
  onopen: Socket['onopen'] = null;
  onmessage: Socket['onmessage'] = null;
  onclose: Socket['onclose'] = null;
  onerror: Socket['onerror'] = null;
  readonly sent: ClientMessage[] = [];
  closed = false;

  constructor(readonly url: string) {}

  send(data: string): void {
    this.sent.push(JSON.parse(data) as ClientMessage);
  }
  close(): void {
    this.closed = true;
  }

  open(): void {
    this.onopen?.();
  }
  receive(message: ServerMessage): void {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
  drop(code = 1006): void {
    this.onclose?.({ code });
  }
  /** Lets the client in, the way the server does. */
  welcome(room: RoomView, secret = 'secret'): void {
    this.open();
    this.receive({ type: 'joined', code: room.code, secret });
    this.receive({ type: 'room', room });
  }
}

export function createFakeParty(saved: Seat | null = null) {
  const sockets: FakeSocket[] = [];
  let wake = () => {};
  const store: SeatStore & { seat: Seat | null } = {
    seat: saved,
    load: async () => store.seat,
    save: async (seat) => {
      store.seat = seat;
    },
    clear: async () => {
      store.seat = null;
    },
  };
  const client = new PartyClient({
    openSocket: (url) => {
      const socket = new FakeSocket(url);
      sockets.push(socket);
      return socket;
    },
    store,
    onWake: (listener) => {
      wake = listener;
      return () => undefined;
    },
  });
  return { client, sockets, store, wake: () => wake(), socket: () => sockets.at(-1)! };
}

export const player = (id: string, name: string, change: Partial<RoomPlayer> = {}): RoomPlayer => ({
  id,
  name,
  colour: 'coral',
  online: true,
  canPlayMusic: false,
  favouriteCount: 0,
  waiting: false,
  wins: 0,
  team: 'A',
  ...change,
});

export const lobby = (change: Partial<RoomView> = {}): RoomView => ({
  code: 'ABCD',
  you: 'a',
  hostId: 'a',
  jukeboxId: null,
  jukebox: { status: 'idle', problem: null },
  players: [player('a', 'Anna'), player('b', 'Bram', { colour: 'sky' })],
  settings: DEFAULT_SETTINGS,
  matchingSongs: 200,
  startBlockedBy: null,
  session: null,
  ...change,
});

export const session = (change: Partial<SessionView> = {}): SessionView => ({
  settings: { ...DEFAULT_SETTINGS, mode: 'year' },
  round: 1,
  turn: 1,
  songsLeft: 9,
  phase: 'answering',
  you: 'a',
  me: 'a',
  teams: [],
  can: ['guessYear'],
  players: ['Anna', 'Bram'].map((name, index) => ({
    id: 'ab'[index]!,
    name,
    score: 3 - index,
    tokens: 0,
    timeline: [],
    answered: false,
    online: true,
  })),
  activePlayerId: null,
  openSlots: [],
  placement: null,
  challenges: [],
  bid: null,
  proving: false,
  yourAnswer: null,
  song: null,
  results: [],
  songWinnerId: null,
  ownerIds: [],
  bonusAwarded: false,
  deadlineAt: null,
  serverNow: 0,
  winnerIds: [],
  endReason: null,
  awards: [],
  ...change,
});
