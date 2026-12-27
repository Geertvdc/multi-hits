import { CLOSE_CODES } from '@multi-hits/protocol';

import { createFakeParty, lobby, session } from './fakes';
import { ENTER_LIMIT_MS, PROBE_LIMIT_MS, RETRY_DELAYS_MS, SLOW_RETRY_MS } from './PartyClient';

const SERVER = 'http://192.168.1.20:8787';
const seat = { server: SERVER, code: 'ABCD', secret: 'secret' };
const inGame = (round = 1) => lobby({ session: session({ round }) });

beforeEach(() => {
  jest.useFakeTimers({ now: 1_000_000 });
});
afterEach(() => {
  jest.useRealTimers();
});

const settled = () => jest.advanceTimersByTimeAsync(0);

async function joined(room = lobby()) {
  const party = createFakeParty();
  await settled();
  party.client.create(SERVER, 'Anna', false);
  party.socket().welcome(room);
  return party;
}

test('creates a room and keeps the way back', async () => {
  const { client, socket, store } = await joined();
  expect(socket().url).toBe('ws://192.168.1.20:8787/ws');
  expect(socket().sent).toEqual([{ type: 'create', name: 'Anna', canPlayMusic: false }]);
  expect(client.getSnapshot()).toMatchObject({ status: 'online', code: 'ABCD', server: SERVER });
  expect(client.getSnapshot().colours).toEqual({ a: 'coral', b: 'sky' });
  expect(store.seat).toEqual(seat);
  // The secret is for the server only.
  expect(JSON.stringify(client.getSnapshot())).not.toContain('secret');
});

test('says why joining failed, and does not keep trying', async () => {
  const { client, sockets, socket } = createFakeParty();
  await settled();
  client.join(SERVER, 'ABCD', 'Anna', false);
  socket().open();
  socket().receive({ type: 'error', code: 'nameTaken' });
  expect(client.getSnapshot()).toMatchObject({ status: 'idle', problem: 'nameTaken', code: null });

  client.join(SERVER, 'ABCD', 'Anna', false);
  expect(client.getSnapshot()).toMatchObject({ status: 'entering', problem: null });
  await jest.advanceTimersByTimeAsync(ENTER_LIMIT_MS);
  expect(client.getSnapshot()).toMatchObject({ status: 'idle', problem: 'unreachable' });
  await jest.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(2);
});

test('returns to the same seat after losing the connection, waiting longer each time', async () => {
  const { client, sockets, socket } = await joined(inGame());
  socket().drop();
  expect(client.getSnapshot()).toMatchObject({ status: 'reconnecting', struggling: false });
  expect(client.getSnapshot().room?.session?.round).toBe(1);

  for (const [index, delay] of RETRY_DELAYS_MS.entries()) {
    await jest.advanceTimersByTimeAsync(delay - 1);
    expect(sockets).toHaveLength(index + 1);
    await jest.advanceTimersByTimeAsync(1);
    expect(sockets).toHaveLength(index + 2);
    socket().drop();
  }
  expect(client.getSnapshot().struggling).toBe(true);

  await jest.advanceTimersByTimeAsync(RETRY_DELAYS_MS.at(-1)!);
  socket().welcome(inGame(3));
  expect(socket().sent).toEqual([{ type: 'rejoin', code: 'ABCD', secret: 'secret' }]);
  expect(client.getSnapshot()).toMatchObject({ status: 'online', struggling: false, visit: 2 });
});

test('returns after a reload, and news from an old connection changes nothing', async () => {
  const { client, sockets, socket } = createFakeParty(seat);
  await settled();
  expect(client.getSnapshot()).toMatchObject({ status: 'idle', code: 'ABCD' });
  client.resume();
  expect(client.getSnapshot().status).toBe('entering');
  const [old] = sockets;
  old!.drop();
  await jest.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
  socket().welcome(lobby());
  old!.drop();
  old!.receive({ type: 'error', code: 'roomGone' });
  expect(client.getSnapshot()).toMatchObject({ status: 'online', problem: null });
});

test.each(['roomGone', 'removed'] as const)('forgets the seat when told %s', async (code) => {
  const { client, sockets, socket, store } = await joined();
  socket().receive({ type: 'error', code });
  expect(client.getSnapshot()).toMatchObject({ status: 'idle', problem: code, room: null });
  expect(socket().closed).toBe(true);
  expect(store.seat).toBeNull();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(1);
});

test('stays away after being replaced by another tab, until asked to return', async () => {
  const { client, sockets, socket, store, wake } = await joined();
  socket().drop(CLOSE_CODES.replaced);
  expect(client.getSnapshot()).toMatchObject({ status: 'idle', problem: 'replaced', room: null });
  wake();
  await jest.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(1);
  expect(store.seat).toEqual(seat);

  client.resume();
  socket().welcome(lobby());
  expect(client.getSnapshot()).toMatchObject({ status: 'online', problem: null });
});

test('slows down when the server asks for it while returning', async () => {
  const { client, sockets, socket } = await joined();
  socket().drop();
  await jest.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
  socket().open();
  socket().receive({ type: 'error', code: 'tooManyRequests' });
  await jest.advanceTimersByTimeAsync(SLOW_RETRY_MS - 1);
  expect(sockets).toHaveLength(2);
  expect(client.getSnapshot().status).toBe('reconnecting');
  await jest.advanceTimersByTimeAsync(1);
  expect(sockets).toHaveLength(3);
});

test('sends an action with the round it was meant for, and drops late ones', async () => {
  const { client, socket } = await joined(inGame(4));
  const guess = { type: 'guessYear', year: 1984 } as const;
  client.act(4, guess);
  expect(socket().sent.at(-1)).toEqual({ type: 'action', round: 4, action: guess });

  socket().receive({ type: 'room', room: inGame(5) });
  const before = socket().sent.length;
  client.act(4, guess);
  socket().drop();
  client.act(5, guess);
  expect(socket().sent).toHaveLength(before);
});

test('tells the time of the server, whatever this clock says', async () => {
  const at = (serverNow: number) => lobby({ session: session({ serverNow }) });
  const { client, socket } = await joined(at(5_000_000));
  expect(client.getSnapshot().room?.session?.serverNow).toBe(5_000_000);
  // This one was under way for 400 ms.
  await jest.advanceTimersByTimeAsync(1_000);
  socket().receive({ type: 'room', room: at(5_000_600) });
  expect(client.getSnapshot().room?.session?.serverNow).toBe(5_001_000);
});

test('shows new settings at once and lets the server have the last word', async () => {
  const { client, socket } = await joined();
  const shown = () => client.getSnapshot().room?.settings.rounds;
  const { settings } = lobby();
  client.updateSettings({ ...settings, rounds: 12 });
  client.updateSettings({ ...settings, rounds: 13 });
  expect(shown()).toBe(13);
  socket().receive({ type: 'room', room: lobby({ settings: { ...settings, rounds: 12 } }) });
  expect(shown()).toBe(13);
  socket().receive({ type: 'room', room: lobby({ settings: { ...settings, rounds: 13 } }) });
  socket().receive({ type: 'room', room: lobby({ settings: { ...settings, rounds: 9 } }) });
  expect(shown()).toBe(9);

  const refused = jest.fn();
  client.onRefusal(refused);
  client.updateSettings({ ...settings, rounds: 20 });
  socket().receive({ type: 'error', code: 'notAllowed' });
  expect(shown()).toBe(9);
  expect(refused).toHaveBeenCalledWith('notAllowed');
});

test('accepts the length that the server picks when the host changes something else', async () => {
  const { client, socket } = await joined();
  const { settings } = lobby();
  client.updateSettings({ ...settings, mode: 'year' });
  const adjusted = { ...settings, mode: 'year' as const, rounds: settings.rounds - 2 };
  socket().receive({ type: 'room', room: lobby({ settings: adjusted }) });
  expect(client.getSnapshot().room?.settings).toEqual(adjusted);
});

test('checks the connection when the phone wakes up', async () => {
  const { client, sockets, socket, wake } = await joined();
  wake();
  socket().welcome(lobby());
  await jest.advanceTimersByTimeAsync(PROBE_LIMIT_MS * 2);
  expect(sockets).toHaveLength(1);

  wake();
  await jest.advanceTimersByTimeAsync(PROBE_LIMIT_MS);
  expect(sockets).toHaveLength(2);
  expect(client.getSnapshot().status).toBe('reconnecting');

  // No need to wait for the next attempt.
  socket().drop();
  wake();
  expect(sockets).toHaveLength(3);
});

test('hands over music commands, and repeats what the music does after returning', async () => {
  const room = lobby({ jukeboxId: 'a', session: session({ round: 2 }) });
  const { client, socket } = await joined(room);
  const play = { type: 'playback', round: 2, command: 'play', uri: 'spotify:track:x' } as const;
  socket().receive(play);
  const listener = jest.fn();
  client.onPlayback(listener);
  expect(listener).toHaveBeenCalledWith(play);

  client.reportMusic(2, 'playing', null);
  const playing = { type: 'jukeboxStatus', round: 2, status: 'playing' };
  expect(socket().sent.at(-1)).toEqual(playing);

  socket().drop();
  await jest.advanceTimersByTimeAsync(RETRY_DELAYS_MS[0]);
  socket().welcome(room);
  socket().receive(play);
  expect(socket().sent.at(-1)).toEqual(playing);
  expect(JSON.stringify(client.getSnapshot())).not.toContain('spotify:');
});

test('leaves for good', async () => {
  const { client, sockets, socket, store } = await joined();
  client.leave();
  expect(socket().sent.at(-1)).toEqual({ type: 'leave' });
  expect(store.seat).toBeNull();
  expect(client.getSnapshot()).toMatchObject({ status: 'idle', code: null, problem: null });
  await jest.advanceTimersByTimeAsync(60_000);
  expect(sockets).toHaveLength(1);
});
