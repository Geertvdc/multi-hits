import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

/** A place in a room. The secret gives access to it: never show, log or link it. */
export interface Seat {
  readonly server: string;
  readonly code: string;
  readonly secret: string;
}

export interface SeatStore {
  load(): Promise<Seat | null>;
  save(seat: Seat): Promise<void>;
  clear(): Promise<void>;
}

interface TextStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

const KEY = 'multi-hits/seat/v1';

/** Never fails: without storage, a seat lasts until the page or app closes. */
export function createSeatStore(storage: () => TextStorage): SeatStore {
  return {
    async load() {
      try {
        return readSeat(await storage().getItem(KEY));
      } catch {
        return null;
      }
    },
    async save({ server, code, secret }) {
      try {
        await storage().setItem(KEY, JSON.stringify({ server, code, secret }));
      } catch {
        // Private windows can refuse. The game itself still works.
      }
    },
    async clear() {
      try {
        await storage().removeItem(KEY);
      } catch {
        // See above.
      }
    },
  };
}

function readSeat(json: string | null): Seat | null {
  const value: unknown = JSON.parse(json ?? 'null');
  if (typeof value !== 'object' || value === null) return null;
  const { server, code, secret } = value as Record<string, unknown>;
  return typeof server === 'string' && typeof code === 'string' && typeof secret === 'string'
    ? { server, code, secret }
    : null;
}

/** In a browser every tab is its own player, so two people can share one computer. */
export const seatStore = createSeatStore(() =>
  Platform.OS === 'web' ? window.sessionStorage : AsyncStorage,
);
