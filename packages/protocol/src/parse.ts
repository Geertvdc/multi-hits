import { DECADES, GENRES } from '@multi-hits/catalog';
import { GUESS_YEARS, LIMITS, MAX_BID, TEAM_IDS } from '@multi-hits/game';
import { z } from 'zod';

import { MAX_MESSAGE_LENGTH } from './limits';
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  MAX_NAME_LENGTH,
  type ClientMessage,
  type ErrorCode,
  type ServerMessage,
} from './types';

// Written out in full because the phone's JavaScript engine may not support \p{...}.
// Control and invisible characters, text direction marks, blank letters and lone surrogates.
const INVISIBLE =
  /[\u0000-\u0008\u000e-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ud800-\udfff\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb\u{e0000}-\u{e0fff}]/gu;
// Stacked accents can cover other text on the screen.
const STACKED_ACCENTS = /([\u0300-\u036f]{2})[\u0300-\u036f]+/g;

/** Returns the name as it may be shown, or null when it is empty or too long. */
export function cleanName(raw: string): string | null {
  const name = raw
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC')
    .replace(STACKED_ACCENTS, '$1');
  return name.length > 0 && name.length <= MAX_NAME_LENGTH ? name : null;
}

const id = z.string().min(1).max(64);
const round = z.int().min(0).max(10_000);
const slot = z.int().min(0).max(100);
const unique = (items: readonly unknown[]) => new Set(items).size === items.length;

const code = z
  .string()
  .max(16)
  .transform((value) => value.trim().toUpperCase())
  .refine(
    (value) =>
      value.length === CODE_LENGTH && [...value].every((letter) => CODE_ALPHABET.includes(letter)),
  );

const settings = z.strictObject({
  mode: z.enum(['timeline', 'year', 'whose', 'teamTimeline', 'tugOfWar', 'proveIt']),
  songsToWin: z.int().min(LIMITS.songsToWin.min).max(LIMITS.songsToWin.max),
  rounds: z.int().min(LIMITS.rounds.min).max(LIMITS.rounds.max),
  decades: z
    .array(z.int().refine((decade) => DECADES.includes(decade)))
    .max(20)
    .refine(unique),
  genres: z.array(z.enum(GENRES)).max(GENRES.length).refine(unique),
  mix: z.enum(['catalogue', 'taste']),
  answerSeconds: z.union([z.literal(30), z.literal(60), z.null()]),
});

const action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('place'), slot }),
  z.strictObject({ type: z.literal('challenge'), slot }),
  z.strictObject({ type: z.literal('pass') }),
  z.strictObject({
    type: z.literal('guessYear'),
    year: z.int().min(GUESS_YEARS.min).max(GUESS_YEARS.max),
  }),
  z.strictObject({ type: z.literal('guessOwner'), playerId: id }),
  z.strictObject({
    type: z.literal('suggest'),
    answer: z.int().min(0).max(GUESS_YEARS.max).nullable(),
  }),
  z.strictObject({ type: z.literal('bid'), years: z.int().min(0).max(MAX_BID) }),
  z.strictObject({ type: z.literal('doubt') }),
  z.strictObject({ type: z.literal('reveal') }),
  z.strictObject({ type: z.literal('awardBonus') }),
  z.strictObject({ type: z.literal('next') }),
  z.strictObject({ type: z.literal('skipSong') }),
]);

const clientMessage = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('create'), name: z.string(), canPlayMusic: z.boolean() }),
  z.strictObject({ type: z.literal('join'), code, name: z.string(), canPlayMusic: z.boolean() }),
  z.strictObject({ type: z.literal('rejoin'), code, secret: z.string().min(1).max(128) }),
  z.strictObject({ type: z.literal('updateSettings'), settings }),
  z.strictObject({
    type: z.literal('setFavourites'),
    songIds: z.array(id).max(LIMITS.favourites.max).refine(unique),
  }),
  z.strictObject({ type: z.literal('setJukebox'), playerId: id.nullable() }),
  z.strictObject({ type: z.literal('kick'), playerId: id }),
  z.strictObject({ type: z.literal('setTeam'), playerId: id, team: z.enum(TEAM_IDS) }),
  z.strictObject({ type: z.literal('shuffleTeams') }),
  z.strictObject({ type: z.literal('start') }),
  z.strictObject({ type: z.literal('action'), round, action }),
  z.strictObject({
    type: z.literal('jukeboxStatus'),
    round,
    status: z.enum(['idle', 'connecting', 'playing', 'paused', 'failed']),
    problem: z
      .enum([
        'notInstalled',
        'notPremium',
        'cancelled',
        'offline',
        'connectionLost',
        'unplayable',
        'unknown',
      ])
      .optional(),
  }),
  z.strictObject({ type: z.literal('playAgain') }),
  z.strictObject({ type: z.literal('leave') }),
]);

export type ParsedClientMessage =
  | { readonly ok: true; readonly message: ClientMessage }
  | { readonly ok: false; readonly error: Extract<ErrorCode, 'badMessage' | 'badName'> };

/** Accepts only complete, known messages. Names come back cleaned. Never throws. */
export function parseClientMessage(raw: string): ParsedClientMessage {
  const result = clientMessage.safeParse(parseJson(raw, MAX_MESSAGE_LENGTH));
  if (!result.success) return { ok: false, error: 'badMessage' };

  // `problem` may be missing, but zod also allows it to be undefined. For our types that is equal.
  const message: ClientMessage = result.data;
  if (message.type !== 'create' && message.type !== 'join') return { ok: true, message };

  const name = cleanName(message.name);
  return name === null
    ? { ok: false, error: 'badName' }
    : { ok: true, message: { ...message, name } };
}

/** Light check for the app, which trusts its server. Returns null when it is not a message. */
export function parseServerMessage(raw: string): ServerMessage | null {
  const value = parseJson(raw);
  if (!isObject(value)) return null;
  const valid =
    (value.type === 'joined' &&
      typeof value.code === 'string' &&
      typeof value.secret === 'string') ||
    (value.type === 'room' && isObject(value.room) && Array.isArray(value.room.players)) ||
    (value.type === 'playback' &&
      typeof value.round === 'number' &&
      typeof value.command === 'string' &&
      (value.command !== 'play' || typeof value.uri === 'string')) ||
    (value.type === 'error' && typeof value.code === 'string');
  return valid ? (value as unknown as ServerMessage) : null;
}

function parseJson(raw: string, maxLength = Infinity): unknown {
  if (typeof raw !== 'string' || raw.length > maxLength) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
