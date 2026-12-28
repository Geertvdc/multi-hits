import { CODE_ALPHABET, CODE_LENGTH, DEFAULT_PORT, SOCKET_PATH } from '@multi-hits/protocol';

import { tidyServerUrl } from '../settings/serverUrl';

export interface AddressSource {
  /** Origin of the web page, or null in the phone app. */
  readonly pageOrigin: string | null;
  /** From the settings; empty when not filled in. */
  readonly savedUrl: string;
  /** `EXPO_PUBLIC_SERVER_URL`, for developers. */
  readonly devUrl?: string;
  /** Running from the Expo development server, which is not the party server. */
  readonly isDev: boolean;
}

/** Where the party server is, or null when the phone app still has to be told. */
export function serverOrigin({
  pageOrigin,
  savedUrl,
  devUrl = '',
  isDev,
}: AddressSource): string | null {
  if (pageOrigin === null) return tidyServerUrl(savedUrl) ?? tidyServerUrl(devUrl);
  if (!isDev) return pageOrigin;
  const page = new URL(pageOrigin);
  if (page.port === String(DEFAULT_PORT)) return pageOrigin;
  return (
    tidyServerUrl(devUrl) ??
    tidyServerUrl(savedUrl) ??
    `${page.protocol}//${page.hostname}:${DEFAULT_PORT}`
  );
}

export const socketUrl = (origin: string): string =>
  origin.replace(/^http/, 'ws').replace(/\/$/, '') + SOCKET_PATH;

export const joinLink = (origin: string, code: string): string => `${origin}/join/${code}`;

/** Without `http://`, the way people read an address aloud. */
export const spokenAddress = (origin: string): string => origin.replace(/^https?:\/\//, '');

export const isRoomCode = (code: string): boolean =>
  code.length === CODE_LENGTH && [...code].every((letter) => CODE_ALPHABET.includes(letter));

export interface JoinInput {
  /** What fits in the code field; not always complete. */
  readonly code: string;
  /** Only when a whole link was pasted. */
  readonly server: string | null;
}

/** Reads a code while it is typed, and also a complete join link that is pasted instead. */
export function readJoinInput(input: string): JoinInput {
  const link = /^(.*?)\/?\/join\/([a-z]+)/i.exec(input.trim());
  const letters = (link?.[2] ?? input).toUpperCase().replace(/[^A-Z]/g, '');
  const server = link && !/^multihits:/i.test(input.trim()) ? tidyServerUrl(link[1] ?? '') : null;
  return { code: letters.slice(0, CODE_LENGTH), server };
}

/**
 * Whether other devices cannot use this address. Names that end in `.local` work on Apple devices,
 * but not on every Android phone.
 */
export function isOnlyForThisDevice(origin: string): boolean {
  const host = /^https?:\/\/(\[[^\]]*\]|[^:/]+)/.exec(origin)?.[1] ?? '';
  return (
    host === 'localhost' || host === '[::1]' || host.startsWith('127.') || host.endsWith('.local')
  );
}
