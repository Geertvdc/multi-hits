import { songById } from '@multi-hits/catalog';
import { LIMITS } from '@multi-hits/game';
import { cleanName } from '@multi-hits/protocol';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { tidyServerUrl } from './serverUrl';
import type { AppSettings } from './types';

/** Raise the number when the shape changes in a way that `parseSettings` cannot read. */
export const SETTINGS_KEY = 'multi-hits/settings/v1';

export const DEFAULT_APP_SETTINGS: AppSettings = {
  name: '',
  serverUrl: '',
  haptics: true,
  favourites: [],
};

/** Keeps every setting that is usable and replaces the rest, so damaged data never blocks the app. */
export function parseSettings(json: string | null): AppSettings {
  const saved = readObject(json);
  const { name, serverUrl, haptics, favourites } = saved;
  return {
    name: (typeof name === 'string' && cleanName(name)) || '',
    serverUrl: (typeof serverUrl === 'string' && tidyServerUrl(serverUrl)) || '',
    haptics: typeof haptics === 'boolean' ? haptics : DEFAULT_APP_SETTINGS.haptics,
    favourites: Array.isArray(favourites) ? knownSongs(favourites) : [],
  };
}

/** Songs can disappear from the list between versions of the app. */
function knownSongs(ids: readonly unknown[]): string[] {
  const known = ids.filter((id): id is string => typeof id === 'string' && !!songById(id));
  return [...new Set(known)].slice(0, LIMITS.favourites.max);
}

function readObject(json: string | null): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(json ?? '{}');
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    return parseSettings(await AsyncStorage.getItem(SETTINGS_KEY));
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

/** Never fails: without storage, settings last until the app closes. */
export async function saveSettings(settings: AppSettings): Promise<void> {
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Nothing the player can do about it.
  }
}
