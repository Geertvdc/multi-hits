import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

import {
  CLOSE_CODES,
  MAX_MESSAGE_LENGTH,
  parseClientMessage,
  SOCKET_PATH,
  type ClientMessage,
  type ServerMessage,
} from '@multi-hits/protocol';
import { WebSocketServer, type WebSocket } from 'ws';

import { networkOrigins } from './addresses';
import type { GameLibrary } from './game';
import { AttemptLimit, RateLimit } from './limits';
import { describeError, type Log } from './log';
import { RoomError, type Connection } from './room';
import { Rooms, type Seat } from './rooms';
import { sendText, serveStatic } from './static';

export interface ServerOptions {
  readonly library: GameLibrary;
  /** Folder with the web build. */
  readonly webRoot: string;
  readonly log?: Log;
  readonly now?: () => number;
  readonly offlineAfterMs?: number;
  readonly expireAfterMs?: number;
  readonly maxRooms?: number;
  readonly tickMs?: number;
  readonly heartbeatMs?: number;
  /** Messages per second for one socket, and how many may come at once. */
  readonly messagesPerSecond?: number;
  readonly messageBurst?: number;
  /** Wrong codes per minute from one address. */
  readonly failedJoinsPerMinute?: number;
  readonly newRoomsPerMinute?: number;
}

export interface PartyServer {
  readonly rooms: Rooms;
  /** Rejects when the port is taken; another port can be tried afterwards. */
  listen(port: number, host?: string): Promise<number>;
  close(): Promise<void>;
}

const MINUTE = 60_000;
const MAX_SOCKETS = 2000;
/** A client that ignores this many refusals in a row is disconnected. */
const MAX_REFUSED = 200;
const MAX_UNSENT_BYTES = 1024 * 1024;
const GOING_AWAY = 1001;

export function createPartyServer(options: ServerOptions): PartyServer {
  const {
    library,
    webRoot,
    log = console.error,
    now = Date.now,
    offlineAfterMs = 15_000,
    expireAfterMs = 120 * MINUTE,
    maxRooms = 500,
    tickMs = 250,
    heartbeatMs = 10_000,
    messagesPerSecond = 10,
    messageBurst = 40,
    failedJoinsPerMinute = 20,
    newRoomsPerMinute = 20,
  } = options;

  const rooms = new Rooms({ library, offlineAfterMs, expireAfterMs, maxRooms, log });
  const failedJoins = new AttemptLimit(failedJoinsPerMinute, MINUTE);
  const newRooms = new AttemptLimit(newRoomsPerMinute, MINUTE);

  const http = createServer((request, response) => {
    const path = request.url?.split('?', 1)[0];
    if (path === '/health') {
      sendText(response, 200, 'ok');
      return;
    }
    // For a host who opened the page on this computer and wants to share a link that works.
    if (path === '/api/addresses') {
      const { port } = http.address() as AddressInfo;
      sendText(response, 200, JSON.stringify({ origins: networkOrigins(port) }), {
        'Content-Type': 'application/json; charset=utf-8',
      });
      return;
    }
    serveStatic(webRoot, request, response).catch((error: unknown) => {
      log(`A page could not be served. ${describeError(error)}`);
      response.destroy();
    });
  });

  // One character is at most three bytes here.
  const sockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_LENGTH * 3 });
  const alive = new WeakSet<WebSocket>();

  http.on('upgrade', (request, socket, head) => {
    socket.on('error', () => socket.destroy());
    const refuse = (status: string) =>
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    if (request.url?.split('?', 1)[0] !== SOCKET_PATH) refuse('404 Not Found');
    else if (!isAllowedOrigin(request)) refuse('403 Forbidden');
    else if (sockets.clients.size >= MAX_SOCKETS) refuse('503 Service Unavailable');
    else sockets.handleUpgrade(request, socket, head, (client) => connect(client, request));
  });

  function connect(socket: WebSocket, request: IncomingMessage): void {
    const address = request.socket.remoteAddress ?? '';
    const rate = new RateLimit(messageBurst, messagesPerSecond, now());
    const connection = toConnection(socket);
    let refused = 0;
    let seat: Seat | null = null;

    alive.add(socket);
    socket.on('pong', () => alive.add(socket));
    // Broken frames and messages that are too long; the socket closes by itself.
    socket.on('error', () => socket.terminate());
    socket.on('close', () => seat?.room.drop(seat.playerId, connection, now()));

    socket.on('message', (data, isBinary) => {
      if (!rate.allow(now())) {
        refused += 1;
        if (refused === 1) connection.send({ type: 'error', code: 'tooManyRequests' });
        if (refused > MAX_REFUSED) {
          connection.close(CLOSE_CODES.tooManyRequests, 'Too many messages');
        }
        return;
      }
      refused = 0;
      const parsed = parseClientMessage(isBinary ? '' : data.toString());
      if (!parsed.ok) {
        connection.send({ type: 'error', code: parsed.error });
        return;
      }
      try {
        handle(parsed.message);
      } catch (error) {
        const isExpected = error instanceof RoomError;
        if (!isExpected) log(`A message could not be handled. ${describeError(error)}`);
        connection.send({ type: 'error', code: isExpected ? error.code : 'notAllowed' });
      }
    });

    function handle(message: ClientMessage): void {
      const time = now();
      if (seat && !seat.room.isConnected(seat.playerId, connection)) seat = null;

      if (message.type === 'create' || message.type === 'join' || message.type === 'rejoin') {
        if (seat && message.type !== 'rejoin') throw new RoomError('notAllowed');
        const next = enter(message, time);
        // Returning to another seat gives up the old one.
        if (seat && seat.playerId !== next.playerId) {
          seat.room.drop(seat.playerId, connection, time);
        }
        seat = next;
        return;
      }
      if (!seat) throw new RoomError('notAllowed');
      seat.room.handle(seat.playerId, message, time);
      rooms.removeIfEmpty(seat.room);
    }

    function enter(
      message: Extract<ClientMessage, { type: 'create' | 'join' | 'rejoin' }>,
      time: number,
    ): Seat {
      if (message.type === 'create') {
        if (newRooms.isBlocked(address, time)) throw new RoomError('tooManyRequests');
        const created = rooms.create(message.name, message.canPlayMusic, connection, time);
        newRooms.add(address, time);
        return created;
      }
      if (failedJoins.isBlocked(address, time)) throw new RoomError('tooManyRequests');
      try {
        return message.type === 'join'
          ? rooms.join(message.code, message.name, message.canPlayMusic, connection, time)
          : rooms.rejoin(message.code, message.secret, connection, time);
      } catch (error) {
        // Only guesses count. A taken name is an honest mistake.
        if (
          error instanceof RoomError &&
          ['roomNotFound', 'roomGone', 'removed'].includes(error.code)
        ) {
          failedJoins.add(address, time);
        }
        throw error;
      }
    }
  }

  const ticking = setInterval(() => {
    const time = now();
    rooms.tick(time);
    failedJoins.clean(time);
    newRooms.clean(time);
  }, tickMs);

  const heartbeat = setInterval(() => {
    for (const socket of sockets.clients) {
      if (!alive.delete(socket)) socket.terminate();
      else socket.ping();
    }
  }, heartbeatMs);

  return {
    rooms,
    listen: (port, host) =>
      new Promise((resolve, reject) => {
        const onError = (error: Error) => {
          http.off('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          http.off('error', onError);
          http.on('error', (error) => log(`Server error. ${describeError(error)}`));
          resolve((http.address() as AddressInfo).port);
        };
        http.once('error', onError);
        http.once('listening', onListening);
        http.listen(port, host);
      }),
    close: async () => {
      clearInterval(ticking);
      clearInterval(heartbeat);
      for (const socket of sockets.clients) socket.close(GOING_AWAY, 'Server stopped');
      const stopped = new Promise<void>((resolve) => http.close(() => resolve()));
      const force = setTimeout(() => {
        for (const socket of sockets.clients) socket.terminate();
        http.closeAllConnections();
      }, 1000);
      http.closeIdleConnections();
      await stopped;
      clearTimeout(force);
    },
  };
}

function toConnection(socket: WebSocket): Connection {
  return {
    send(message: ServerMessage) {
      if (socket.readyState !== socket.OPEN) return;
      // The other side stopped reading. It gets everything again when it returns.
      if (socket.bufferedAmount > MAX_UNSENT_BYTES) socket.terminate();
      else socket.send(JSON.stringify(message));
    },
    close: (code, reason) => socket.close(code, reason),
  };
}

/**
 * Browsers tell which page opens the socket. Only pages from this host may, on any port because
 * the development server uses another one. Apps may leave the origin out.
 */
export function isAllowedOrigin({ headers }: Pick<IncomingMessage, 'headers'>): boolean {
  const { origin, host } = headers;
  if (origin === undefined) return true;
  try {
    const from = new URL(origin).hostname;
    return (
      from !== '' &&
      (['localhost', '127.0.0.1', '[::1]'].includes(from) ||
        from === new URL(`http://${host}`).hostname)
    );
  } catch {
    return false;
  }
}
