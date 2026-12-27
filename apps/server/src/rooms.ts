import { randomInt } from 'node:crypto';

import { CODE_ALPHABET, CODE_LENGTH } from '@multi-hits/protocol';

import { describeError, type Log } from './log';
import { Room, RoomError, type Connection, type RoomOptions } from './room';

export interface RoomsOptions extends RoomOptions {
  readonly maxRooms: number;
  readonly expireAfterMs: number;
  readonly log: Log;
}

export interface Seat {
  readonly room: Room;
  readonly playerId: string;
}

export class Rooms {
  private readonly rooms = new Map<string, Room>();

  constructor(private readonly options: RoomsOptions) {}

  get size(): number {
    return this.rooms.size;
  }

  create(name: string, canPlayMusic: boolean, connection: Connection, now: number): Seat {
    if (this.rooms.size >= this.options.maxRooms) throw new RoomError('tooManyRequests');
    const room = new Room(this.newCode(), this.options, now);
    const playerId = room.join(name, canPlayMusic, connection, now);
    this.rooms.set(room.code, room);
    return { room, playerId };
  }

  join(
    code: string,
    name: string,
    canPlayMusic: boolean,
    connection: Connection,
    now: number,
  ): Seat {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('roomNotFound');
    return { room, playerId: room.join(name, canPlayMusic, connection, now) };
  }

  rejoin(code: string, secret: string, connection: Connection, now: number): Seat {
    const room = this.rooms.get(code);
    if (!room) throw new RoomError('roomGone');
    const playerId = room.rejoin(secret, connection, now);
    if (playerId === null) throw new RoomError('removed');
    return { room, playerId };
  }

  /** Handles deadlines and players who stay away. One broken room does not stop the others. */
  tick(now: number): void {
    for (const room of this.rooms.values()) {
      try {
        room.tick(now);
        if (now - room.idleSince() >= this.options.expireAfterMs) this.close(room);
      } catch (error) {
        this.options.log(`A room was closed after an error. ${describeError(error)}`);
        this.close(room);
      }
      this.removeIfEmpty(room);
    }
  }

  removeIfEmpty(room: Room): void {
    if (room.isEmpty) this.rooms.delete(room.code);
  }

  private close(room: Room): void {
    this.rooms.delete(room.code);
    room.close();
  }

  private newCode(): string {
    for (;;) {
      const code = Array.from(
        { length: CODE_LENGTH },
        () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)],
      ).join('');
      if (!this.rooms.has(code)) return code;
    }
  }
}
