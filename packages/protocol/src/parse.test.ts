import { DEFAULT_SETTINGS } from '@multi-hits/game';
import { describe, expect, it } from 'vitest';

import { cleanName, MAX_MESSAGE_LENGTH, parseClientMessage, parseServerMessage } from './index';

const parse = (value: unknown) => parseClientMessage(JSON.stringify(value));
const bad = { ok: false, error: 'badMessage' };

describe('cleanName', () => {
  it('trims, collapses spaces and strips invisible characters', () => {
    expect(cleanName('  Anna \n\t  Maria ')).toBe('Anna Maria');
    expect(cleanName('A\u200bn\u202en\u0000a\ufeff')).toBe('Anna');
    expect(cleanName('Zoë 🎸')).toBe('Zoë 🎸');
    expect(cleanName('e\u0301')).toBe('é');
    expect(cleanName('x' + '\u0336'.repeat(9))).toBe('x\u0336\u0336');
  });

  it('refuses names that look empty or are too long', () => {
    for (const name of ['', '   ', '\u200b\u200d', '\u3164', '\u2800', '\ud800', 'a'.repeat(17)]) {
      expect(cleanName(name)).toBeNull();
    }
    expect(cleanName('a'.repeat(16))).toHaveLength(16);
  });
});

describe('parseClientMessage', () => {
  it('cleans names and codes', () => {
    expect(parse({ type: 'join', code: ' abcd ', name: ' Bo ', canPlayMusic: false })).toEqual({
      ok: true,
      message: { type: 'join', code: 'ABCD', name: 'Bo', canPlayMusic: false },
    });
    expect(parse({ type: 'create', name: ' ', canPlayMusic: true })).toEqual({
      ok: false,
      error: 'badName',
    });
  });

  it('accepts every other kind of message', () => {
    const messages = [
      { type: 'rejoin', code: 'ABCD', secret: 's' },
      { type: 'updateSettings', settings: DEFAULT_SETTINGS },
      { type: 'setFavourites', songIds: ['a', 'b'] },
      { type: 'setJukebox', playerId: null },
      { type: 'kick', playerId: 'p' },
      { type: 'setTeam', playerId: 'p', team: 'B' },
      { type: 'shuffleTeams' },
      { type: 'start' },
      ...[
        { type: 'place', slot: 0 },
        { type: 'challenge', slot: 1 },
        { type: 'pass' },
        { type: 'guessYear', year: 1984 },
        { type: 'guessOwner', playerId: 'p' },
        { type: 'suggest', answer: 1 },
        { type: 'suggest', answer: null },
        { type: 'suggest', answer: 1984 },
        { type: 'bid', years: 3 },
        { type: 'doubt' },
        { type: 'reveal' },
        { type: 'awardBonus' },
        { type: 'next' },
        { type: 'skipSong' },
      ].map((action) => ({ type: 'action', round: 1, action })),
      { type: 'jukeboxStatus', round: 1, status: 'failed', problem: 'notPremium' },
      { type: 'jukeboxStatus', round: 1, status: 'playing' },
      { type: 'playAgain' },
      { type: 'leave' },
    ];
    for (const message of messages) expect(parse(message)).toEqual({ ok: true, message });
  });

  it('refuses anything else', () => {
    const settings = (change: object) => ({
      type: 'updateSettings',
      settings: { ...DEFAULT_SETTINGS, ...change },
    });
    const messages = [
      null,
      [],
      'start',
      { type: 'nope' },
      { type: 'start', extra: 1 },
      { type: 'join', code: 'ABI1', name: 'Bo', canPlayMusic: false },
      { type: 'create', name: 'Bo', canPlayMusic: 'yes' },
      { type: 'setFavourites', songIds: ['a', 'a'] },
      { type: 'setFavourites', songIds: Array.from({ length: 11 }, (_, index) => `${index}`) },
      { type: 'action', round: 1.5, action: { type: 'pass' } },
      { type: 'action', round: 1, action: { type: 'place', slot: -1 } },
      settings({ songsToWin: 2 }),
      settings({ rounds: 21 }),
      settings({ decades: [1985] }),
      settings({ genres: ['pop', 'pop'] }),
      settings({ answerSeconds: 45 }),
      settings({ extra: true }),
    ];
    for (const message of messages) expect(parse(message)).toEqual(bad);
    expect(parseClientMessage('{')).toEqual(bad);
    expect(parseClientMessage(`{"type":"start"}${' '.repeat(MAX_MESSAGE_LENGTH)}`)).toEqual(bad);
  });
});

describe('parseServerMessage', () => {
  it('recognises messages', () => {
    for (const message of [
      { type: 'joined', code: 'ABCD', secret: 's' },
      { type: 'playback', round: 1, command: 'play', uri: 'u' },
      { type: 'playback', round: 1, command: 'stop' },
      { type: 'error', code: 'roomGone' },
    ]) {
      expect(parseServerMessage(JSON.stringify(message))).toEqual(message);
    }
  });

  it('returns null for anything else', () => {
    for (const raw of ['', '{', 'null', '[]', '{"type":"room"}', '{"type":"playback"}']) {
      expect(parseServerMessage(raw)).toBeNull();
    }
    expect(parseServerMessage('{"type":"playback","round":1,"command":"play"}')).toBeNull();
  });
});
