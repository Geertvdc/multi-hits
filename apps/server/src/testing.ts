/** Only for tests. */
import type { Song } from '@multi-hits/catalog';
import type { Action, SessionView } from '@multi-hits/game';
import {
  parseServerMessage,
  SOCKET_PATH,
  type ClientMessage,
  type RoomView,
  type ServerMessage,
} from '@multi-hits/protocol';
import { WebSocket } from 'ws';

/** Every ID, title and artist is unique, so a leak can be found by searching for it. */
export const testSongs: readonly Song[] = Array.from({ length: 80 }, (_, index) => {
  const mark = `${String(index).padStart(3, '0')}x`;
  return {
    id: `song-id-${mark}`,
    uri: `spotify:track:song-id-${mark}`,
    title: `Secret title ${mark}`,
    artist: `Secret artist ${mark}`,
    year: 1960 + (index % 60),
    genres: ['pop'],
  };
});

const marksOf = (uri: string) => {
  const song = testSongs.find((candidate) => candidate.uri === uri)!;
  return [song.id, song.title, song.artist];
};

/** Finds songs in room messages that were not revealed yet. `uris` holds the song of each round. */
export function findLeaks(rooms: readonly RoomView[], uris: ReadonlyMap<number, string>): string[] {
  return rooms.flatMap(({ session, ...room }) => {
    if (!session) return [];
    const text = JSON.stringify({ session, room });
    const secret = [...uris].filter(
      ([round]) =>
        round > session.round || (round === session.round && session.phase !== 'revealed'),
    );
    return secret.flatMap(([, uri]) => marksOf(uri)).filter((mark) => text.includes(mark));
  });
}

/** What a simple player would do, or null when there is nothing to do. */
export function chooseAction(view: SessionView): Action | null {
  const { can, openSlots, players } = view;
  if (can.includes('place')) return { type: 'place', slot: openSlots[0]! };
  if (can.includes('pass')) return { type: 'pass' };
  if (can.includes('guessYear')) return { type: 'guessYear', year: 1980 };
  if (can.includes('guessOwner')) return { type: 'guessOwner', playerId: players[0]!.id };
  if (can.includes('next')) return { type: 'next' };
  return null;
}

export class TestClient {
  readonly messages: ServerMessage[] = [];
  closeCode: number | null = null;
  secret = '';
  /** Plays by itself when true. */
  auto = false;
  private readonly listeners = new Set<() => void>();
  private lastMove = '';

  private constructor(readonly socket: WebSocket) {
    socket.on('error', () => undefined);
    socket.on('close', (code) => {
      this.closeCode = code;
      this.notify();
    });
    socket.on('message', (data) => {
      const message = parseServerMessage(data.toString());
      if (!message) throw new Error('The server sent something that is not a message.');
      this.messages.push(message);
      if (message.type === 'joined') this.secret = message.secret;
      if (message.type === 'playback' && message.command === 'play') {
        this.send({ type: 'jukeboxStatus', round: message.round, status: 'playing' });
      }
      this.move();
      this.notify();
    });
  }

  static async open(port: number, headers: Record<string, string> = {}): Promise<TestClient> {
    const socket = new WebSocket(`ws://127.0.0.1:${port}${SOCKET_PATH}`, { headers });
    const client = new TestClient(socket);
    await new Promise((resolve, reject) => {
      socket.once('open', resolve);
      socket.once('error', reject);
    });
    return client;
  }

  get rooms(): RoomView[] {
    return this.messages.flatMap((message) => (message.type === 'room' ? [message.room] : []));
  }
  get room(): RoomView {
    return this.rooms.at(-1)!;
  }
  get errors(): string[] {
    return this.messages.flatMap((message) => (message.type === 'error' ? [message.code] : []));
  }
  get playback() {
    return this.messages.filter((message) => message.type === 'playback');
  }

  send(message: ClientMessage): void {
    this.socket.send(JSON.stringify(message));
  }

  async until(check: (client: this) => boolean, what = String(check)): Promise<void> {
    if (check(this)) return;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.listeners.delete(listener);
        reject(new Error(`Waited too long for: ${what}`));
      }, 3000);
      const listener = () => {
        if (!check(this)) return;
        clearTimeout(timeout);
        this.listeners.delete(listener);
        resolve();
      };
      this.listeners.add(listener);
    });
  }

  play(): void {
    this.auto = true;
    this.move();
  }

  private move(): void {
    const session = this.room?.session;
    if (!this.auto || !session) return;
    const action = chooseAction(session);
    const move = `${session.round} ${action?.type}`;
    if (!action || move === this.lastMove) return;
    this.lastMove = move;
    this.send({ type: 'action', round: session.round, action });
  }

  private notify(): void {
    for (const listener of [...this.listeners]) listener();
  }
}
