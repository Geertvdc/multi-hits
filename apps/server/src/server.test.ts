import { mkdtemp, mkdir, rm, symlink, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

import { DEFAULT_SETTINGS, type Settings } from '@multi-hits/game';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createLibrary } from './library';
import { createPartyServer, isAllowedOrigin, type PartyServer, type ServerOptions } from './server';
import { findLeaks, TestClient, testSongs } from './testing';

let folder: string;
let server: PartyServer;
let port: number;
let logs: string[];

async function start(options: Partial<ServerOptions> = {}): Promise<void> {
  server = createPartyServer({
    library: createLibrary(testSongs),
    webRoot: join(folder, 'dist'),
    log: (message) => logs.push(message),
    offlineAfterMs: 60,
    tickMs: 10,
    messagesPerSecond: 1000,
    messageBurst: 1000,
    ...options,
  });
  port = await server.listen(0, '127.0.0.1');
}

beforeEach(async () => {
  logs = [];
  folder = await mkdtemp(join(tmpdir(), 'multi-hits-'));
});

afterEach(async () => {
  await server.close();
  await rm(folder, { recursive: true });
});

async function openRoom(names: readonly string[], settings: Partial<Settings>) {
  const clients: TestClient[] = [];
  for (const [index, name] of names.entries()) {
    const client = await TestClient.open(port);
    if (index === 0) client.send({ type: 'create', name, canPlayMusic: true });
    else client.send({ type: 'join', code: clients[0]!.room.code, name, canPlayMusic: false });
    await client.until(({ rooms }) => rooms.length > 0);
    client.send({
      type: 'setFavourites',
      songIds: testSongs.slice(index * 5, index * 5 + 5).map(({ id }) => id),
    });
    clients.push(client);
  }
  const host = clients[0]!;
  host.send({ type: 'updateSettings', settings: { ...DEFAULT_SETTINGS, ...settings } });
  await host.until(
    ({ room }) =>
      room.startBlockedBy === null &&
      room.settings.mode === (settings.mode ?? 'timeline') &&
      room.players.every(({ favouriteCount }) => favouriteCount === 5),
  );
  return clients as [TestClient, ...TestClient[]];
}

const isOver = ({ room }: TestClient) => Boolean(room.session?.endReason);

async function rejoin(old: TestClient): Promise<TestClient> {
  const client = await TestClient.open(port);
  client.send({ type: 'rejoin', code: old.room.code, secret: old.secret });
  await client.until(({ rooms }) => rooms.length > 0);
  return client;
}

describe('a party', () => {
  it.each(['timeline', 'year', 'whose'] as const)(
    'plays %s to the end with someone dropping out, and never leaks a song',
    async (mode) => {
      await start();
      const [host, ...others] = await openRoom(['Ann', 'Bo', 'Cy', 'Di'], {
        mode,
        songsToWin: 3,
        rounds: 8,
        answerSeconds: 30,
      });
      const di = others[2]!;
      host.send({ type: 'start' });
      await di.until(({ room }) => room.session !== null);
      host.play();
      others.slice(0, 2).forEach((client) => client.play());

      // The game waits for this player, who leaves the Wi-Fi and comes back.
      di.socket.terminate();
      await host.until(({ room }) => !room.players[3]!.online);
      const returned = await rejoin(di);
      expect(returned.room.players[3]!.online).toBe(true);
      expect(returned.room.session!.you).toBe(returned.room.you);
      returned.play();

      const everyone = [host, ...others.slice(0, 2), returned];
      await Promise.all(everyone.map((client) => client.until(isOver)));
      const { winnerIds } = returned.room.session!;
      expect(winnerIds.length).toBeGreaterThan(0);
      for (const { id, wins } of returned.room.players) {
        expect(wins).toBe(winnerIds.includes(id) ? 1 : 0);
      }

      const plays = host.playback.filter(({ command }) => command === 'play');
      const uris = new Map(plays.map(({ round, uri }) => [round, uri!]));
      expect(uris.size).toBe(host.room.session!.round);
      for (const client of [...everyone, di]) {
        expect(findLeaks(client.rooms, uris)).toEqual([]);
        if (client !== host) expect(client.playback).toEqual([]);
      }
      // Proves that the search works: with a later round as the secret one, songs are found.
      const shifted = new Map([...uris].map(([round, uri]) => [round + 1, uri]));
      expect(findLeaks(host.rooms, shifted)).not.toEqual([]);
      expect(logs).toEqual([]);

      host.send({ type: 'playAgain' });
      await returned.until(({ room }) => room.session === null);
      await host.until(({ playback }) => playback.at(-1)?.command === 'stop');
    },
  );

  it('goes on when the host, who is also the jukebox, leaves', async () => {
    await start();
    const [host, bo, cy] = await openRoom(['Ann', 'Bo', 'Cy'], { mode: 'year', rounds: 5 });
    host.send({ type: 'start' });
    await bo!.until(({ room }) => room.session !== null);
    host.send({ type: 'leave' });
    await bo!.until(({ room }) => room.hostId === room.you);
    expect(bo!.room.jukeboxId).toBeNull();
    bo!.play();
    cy!.play();
    await cy!.until(isOver);
    expect(cy!.room.session!.endReason).toBe('rounds');
  });

  it('closes the room when everyone has left', async () => {
    await start();
    const [host, bo] = await openRoom(['Ann', 'Bo'], {});
    host.send({ type: 'kick', playerId: bo!.room.you });
    await bo!.until(({ errors }) => errors.includes('removed'));
    bo!.send({ type: 'start' });
    await bo!.until(({ errors }) => errors.includes('notAllowed'));
    host.send({ type: 'leave' });
    await expect.poll(() => server.rooms.size).toBe(0);
    bo!.send({ type: 'rejoin', code: host.room.code, secret: bo!.secret });
    await bo!.until(({ errors }) => errors.includes('roomGone'));
  });

  it('closes rooms that are not used', async () => {
    await start({ expireAfterMs: 100, maxRooms: 1 });
    const ann = await TestClient.open(port);
    ann.send({ type: 'create', name: 'Ann', canPlayMusic: false });
    await ann.until(({ rooms }) => rooms.length === 1);
    const bo = await TestClient.open(port);
    bo.send({ type: 'create', name: 'Bo', canPlayMusic: false });
    await bo.until(({ errors }) => errors.includes('tooManyRequests'));
    await ann.until(({ errors }) => errors.includes('roomGone'));
    expect(server.rooms.size).toBe(0);
  });

  it('disconnects devices that no longer answer', async () => {
    await start({ heartbeatMs: 40 });
    const [ann, bo] = await openRoom(['Ann', 'Bo'], {});
    bo!.socket.pong = () => undefined;
    // @ts-expect-error -- `ws` answers pings by itself; this turns that off.
    bo!.socket._autoPong = false;
    await ann.until(({ room }) => !room.players[1]!.online);
    expect(ann.closeCode).toBeNull();
  });
});

describe('protection', () => {
  it('survives hundreds of broken messages', async () => {
    await start();
    const [ann, bo] = await openRoom(['Ann', 'Bo'], {});
    ann.send({ type: 'start' });
    await bo!.until(({ room }) => room.session !== null);

    const valid = JSON.stringify({ type: 'action', round: 1, action: { type: 'place', slot: 0 } });
    const values = [null, -1, 1e999, '', '__proto__', [], {}, 'x'.repeat(5000), true];
    for (let index = 0; index < 600; index++) {
      const value = values[index % values.length];
      const broken = [
        valid.slice(0, index % valid.length),
        valid.replace(valid[index % valid.length]!, '\u0000'),
        JSON.stringify(value),
        JSON.stringify({ type: value }),
        JSON.stringify({ type: 'join', code: value, name: value, canPlayMusic: value }),
        JSON.stringify({ type: 'updateSettings', settings: value }),
        JSON.stringify({ type: 'action', round: 1, action: { type: 'place', slot: value } }),
        JSON.stringify({ type: 'kick', playerId: value }),
        '['.repeat(4000),
      ][index % 9]!;
      bo!.socket.send(index % 10 === 0 ? Buffer.from(broken) : broken);
    }
    await bo!.until(({ errors }) => errors.length >= 400);
    expect(new Set(bo!.errors)).toEqual(new Set(['badMessage']));
    expect(logs).toEqual([]);

    bo!.socket.send('x'.repeat(100_000));
    await bo!.until(({ closeCode }) => closeCode !== null);
    ann.play();
    await ann.until(({ room }) => room.session!.phase !== 'answering');
  });

  it('keeps other rooms alive when the rules fail, without logging details', async () => {
    const library = createLibrary(testSongs);
    await start({
      library: {
        ...library,
        start: () => {
          throw new Error('Secret title 001x');
        },
      },
    });
    const [ann] = await openRoom(['Ann', 'Bo'], {});
    ann.send({ type: 'start' });
    await ann.until(({ errors }) => errors.length === 1);
    expect(logs).toHaveLength(1);
    expect(logs[0]).not.toContain('Secret');
    expect(ann.room.session).toBeNull();
    ann.send({ type: 'updateSettings', settings: { ...DEFAULT_SETTINGS, mode: 'year' } });
    await ann.until(({ room }) => room.settings.mode === 'year');
  });

  it('limits messages per socket', async () => {
    await start({ messageBurst: 5, messagesPerSecond: 1 });
    const client = await TestClient.open(port);
    for (let index = 0; index < 300; index++) client.send({ type: 'start' });
    await client.until(({ closeCode }) => closeCode !== null);
    expect(client.closeCode).toBe(4001);
    expect(client.errors.filter((code) => code === 'tooManyRequests')).toHaveLength(1);
  });

  it('limits guessing codes', async () => {
    await start({ failedJoinsPerMinute: 3 });
    const client = await TestClient.open(port);
    for (let index = 0; index < 4; index++) {
      client.send({ type: 'join', code: 'ZZZZ', name: 'Eve', canPlayMusic: false });
    }
    await client.until(({ errors }) => errors.length === 4);
    expect(client.errors).toEqual([
      'roomNotFound',
      'roomNotFound',
      'roomNotFound',
      'tooManyRequests',
    ]);
  });

  it('only accepts sockets from its own pages', async () => {
    await start();
    await expect(TestClient.open(port, { Origin: 'https://evil.example' })).rejects.toThrow('403');
    (await TestClient.open(port, { Origin: 'http://localhost:8081' })).socket.close();
    const allowed = (origin: string) =>
      isAllowedOrigin({ headers: { origin, host: '192.168.1.5:8787' } });
    expect(allowed('http://192.168.1.5:8787')).toBe(true);
    expect(allowed('http://192.168.1.5:8081')).toBe(true);
    expect(allowed('http://192.168.1.6:8787')).toBe(false);
    expect(allowed('null')).toBe(false);
  });
});

describe('web pages', () => {
  /** Unlike `fetch`, this sends the path exactly as given. */
  const get = (path: string, method = 'GET', headers = {}) =>
    new Promise<{ status: number; type?: string; cache?: string; etag?: string; body: string }>(
      (resolve, reject) => {
        request({ host: '127.0.0.1', port, path, method, headers }, (response) => {
          let body = '';
          response.on('data', (chunk) => (body += chunk));
          response.on('end', () =>
            resolve({
              status: response.statusCode!,
              type: response.headers['content-type'],
              cache: response.headers['cache-control'],
              etag: response.headers.etag,
              body,
            }),
          );
        })
          .on('error', reject)
          .end();
      },
    );
  const script = '/_expo/static/js/web/entry-0123456789abcdef0123456789abcdef.js';

  beforeEach(async () => {
    const dist = join(folder, 'dist');
    await mkdir(join(dist, '_expo/static/js/web'), { recursive: true });
    await writeFile(join(dist, 'index.html'), 'the app');
    await writeFile(join(dist, script), 'code');
    await writeFile(join(folder, 'secret.txt'), 'secret');
    await symlink(join(folder, 'secret.txt'), join(dist, 'link.txt'));
    await start();
  });

  it('serves the app for its own routes', async () => {
    for (const path of ['/', '/join/ABCD', '/join/ABCD?x=1', '/index.html']) {
      const page = await get(path);
      expect(page).toMatchObject({ status: 200, body: 'the app', cache: 'no-cache' });
      expect(page.type).toContain('text/html');
    }
    const { etag } = await get('/');
    expect((await get('/', 'GET', { 'If-None-Match': etag })).status).toBe(304);
  });

  it('lets browsers keep files with a hash', async () => {
    const file = await get(script);
    expect(file).toMatchObject({ status: 200, body: 'code' });
    expect(file.type).toContain('javascript');
    expect(file.cache).toContain('immutable');
    expect(await get(script, 'HEAD')).toMatchObject({ status: 200, body: '' });
  });

  it('sends the compressed copy to browsers that can unpack it', async () => {
    const packed = gzipSync('code');
    await writeFile(join(folder, 'dist', `${script}.gz`), packed);
    const load = (encoding: string) =>
      fetch(`http://127.0.0.1:${port}${script}`, { headers: { 'Accept-Encoding': encoding } });

    const small = await load('gzip, br');
    expect(small.headers.get('content-encoding')).toBe('gzip');
    expect(small.headers.get('content-length')).toBe(String(packed.length));
    expect(small.headers.get('content-type')).toContain('javascript');
    expect(small.headers.get('cache-control')).toContain('immutable');
    expect(await small.text()).toBe('code');

    const plain = await load('identity');
    expect(plain.headers.get('content-encoding')).toBeNull();
    expect(plain.headers.get('etag')).not.toBe(small.headers.get('etag'));
    expect(await plain.text()).toBe('code');
  });

  it('never leaves its folder', async () => {
    for (const path of [
      '/../secret.txt',
      '/%2e%2e/secret.txt',
      '/..%2fsecret.txt',
      '/..%5csecret.txt',
      '/_expo/../../secret.txt',
      '//../secret.txt',
      '/link.txt',
      `/${encodeURIComponent(folder)}/secret.txt`,
      '/%00',
      '/%zz',
    ]) {
      const { status, body } = await get(path);
      expect(body).not.toContain('secret');
      expect([400, 404]).toContain(status);
    }
  });

  it('answers other requests clearly', async () => {
    expect((await get('/missing.js')).status).toBe(404);
    expect((await get('/', 'POST')).status).toBe(405);
    expect(await get('/health')).toMatchObject({ status: 200, body: 'ok' });
    const { origins } = JSON.parse((await get('/api/addresses')).body) as { origins: string[] };
    for (const origin of origins) expect(origin).toMatch(new RegExp(`^http://[\\d.]+:${port}$`));
    await rm(join(folder, 'dist'), { recursive: true });
    const page = await get('/join/ABCD');
    expect(page.status).toBe(503);
    expect(page.body).toContain('pnpm party');
  });

  it('says when a port is in use, and can then use another', async () => {
    const other = createPartyServer({ library: createLibrary(testSongs), webRoot: folder });
    await expect(other.listen(port, '127.0.0.1')).rejects.toMatchObject({ code: 'EADDRINUSE' });
    expect(await other.listen(0, '127.0.0.1')).not.toBe(port);
    await other.close();
  });
});
