import {
  isOnlyForThisDevice,
  isRoomCode,
  joinLink,
  readJoinInput,
  serverOrigin,
  socketUrl,
} from './address';

test('the phone app uses the address people typed', () => {
  const app = { pageOrigin: null, isDev: false };
  expect(serverOrigin({ ...app, savedUrl: '192.168.1.20' })).toBe('http://192.168.1.20:8787');
  expect(serverOrigin({ ...app, savedUrl: '' })).toBeNull();
  expect(serverOrigin({ ...app, savedUrl: '', devUrl: 'mac.local:9000' })).toBe(
    'http://mac.local:9000',
  );
});

test('a web page uses its own server, except while developing', () => {
  const page = { pageOrigin: 'http://192.168.1.20:8787', savedUrl: '10.0.0.9' };
  expect(serverOrigin({ ...page, isDev: false })).toBe('http://192.168.1.20:8787');
  expect(serverOrigin({ ...page, isDev: true })).toBe('http://192.168.1.20:8787');

  const expo = { pageOrigin: 'http://localhost:8081', isDev: true };
  expect(serverOrigin({ ...expo, savedUrl: '' })).toBe('http://localhost:8787');
  expect(serverOrigin({ ...expo, savedUrl: '10.0.0.9' })).toBe('http://10.0.0.9:8787');
});

test('makes links and socket addresses', () => {
  expect(socketUrl('http://192.168.1.20:8787')).toBe('ws://192.168.1.20:8787/ws');
  expect(socketUrl('https://party.example.com')).toBe('wss://party.example.com/ws');
  expect(joinLink('http://192.168.1.20:8787', 'ABCD')).toBe('http://192.168.1.20:8787/join/ABCD');
});

test.each([
  ['ab', 'AB', null],
  [' a b-c d ', 'ABCD', null],
  ['abcdef', 'ABCD', null],
  ['http://192.168.1.20:8787/join/abcd', 'ABCD', 'http://192.168.1.20:8787'],
  ['192.168.1.20/join/ABCD?x=1', 'ABCD', 'http://192.168.1.20:8787'],
  ['multihits://join/ABCD', 'ABCD', null],
])('reads %s', (input, code, server) => {
  expect(readJoinInput(input)).toEqual({ code, server });
});

test('knows real codes and addresses that only work here', () => {
  expect(isRoomCode('ABCD')).toBe(true);
  for (const code of ['', 'ABC', 'ABCI', 'abcd']) expect(isRoomCode(code)).toBe(false);
  for (const host of ['localhost', '127.0.0.1', '[::1]', 'mac.local']) {
    expect(isOnlyForThisDevice(`http://${host}:8787`)).toBe(true);
  }
  expect(isOnlyForThisDevice('http://192.168.1.20:8787')).toBe(false);
});
