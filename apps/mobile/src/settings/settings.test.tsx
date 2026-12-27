import type { Song } from '@multi-hits/catalog';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppSettingsProvider, tidyServerUrl, useAppSettings } from '.';
import { setHapticsEnabled } from '../ui';
import { SettingsScreen } from './SettingsScreen';
import { DEFAULT_APP_SETTINGS, parseSettings, SETTINGS_KEY } from './storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('../ui/haptics', () => ({
  ...jest.requireActual('../ui/haptics'),
  setHapticsEnabled: jest.fn(),
}));
jest.mock('@multi-hits/catalog', () => ({
  ...jest.requireActual('@multi-hits/catalog'),
  songById: (id: string): Partial<Song> | undefined => (/^song\d+$/.test(id) ? { id } : undefined),
}));

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, right: 0, bottom: 0, left: 0 },
};
const saved = async () => JSON.parse((await AsyncStorage.getItem(SETTINGS_KEY)) ?? 'null');

const renderStore = () => renderHook(useAppSettings, { wrapper: AppSettingsProvider });

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.mocked(setHapticsEnabled).mockClear();
});

test.each([null, '', '{oops', '[]', 'null', '"text"', '{"name":5,"haptics":"no","favourites":{}}'])(
  'damaged settings %s become the defaults',
  (json) => {
    expect(parseSettings(json)).toEqual(DEFAULT_APP_SETTINGS);
  },
);

test('usable settings survive next to damaged ones', () => {
  const favourites = [
    'song1',
    'gone',
    7,
    'song1',
    ...Array.from({ length: 12 }, (_, i) => `song${i}`),
  ];
  const settings = parseSettings(
    JSON.stringify({ name: '  Anna ', serverUrl: 'nonsense', haptics: false, favourites }),
  );
  expect(settings).toMatchObject({ name: 'Anna', serverUrl: '', haptics: false });
  expect(settings.favourites).toHaveLength(10);
  expect(new Set(settings.favourites).size).toBe(10);
  expect(settings.favourites).not.toContain('gone');
});

test('settings are read, applied and saved', async () => {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ name: 'Anna', haptics: false }));
  const { result } = await renderStore();
  await waitFor(() => expect(result.current.ready).toBe(true));
  expect(result.current.settings).toMatchObject({ name: 'Anna', haptics: false });
  expect(setHapticsEnabled).toHaveBeenLastCalledWith(false);

  await act(async () => {
    result.current.update({ haptics: true });
    // Two changes in a row both count.
    result.current.update({ name: 'Bram' });
  });
  expect(setHapticsEnabled).toHaveBeenLastCalledWith(true);
  expect(await saved()).toMatchObject({ name: 'Bram', haptics: true });
});

test('a change made before the settings are read is kept', async () => {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify({ name: 'Anna', haptics: false }));
  let finish: (json: string) => void = () => undefined;
  jest
    .mocked(AsyncStorage.getItem)
    .mockImplementationOnce(() => new Promise((resolve) => (finish = resolve)));
  const { result } = await renderStore();
  await act(async () => result.current.update({ name: 'Early' }));
  expect(result.current.ready).toBe(false);
  await act(async () => finish(JSON.stringify({ name: 'Anna', haptics: false })));

  expect(result.current.settings).toMatchObject({ name: 'Early', haptics: false });
  expect(await saved()).toMatchObject({ name: 'Early', haptics: false });
});

test('the app works when storage fails', async () => {
  jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('broken'));
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('full'));
  const { result } = await renderStore();
  await waitFor(() => expect(result.current.ready).toBe(true));
  await act(async () => result.current.update({ name: 'Kim' }));
  expect(result.current.settings.name).toBe('Kim');
});

test.each([
  ['192.168.1.20', 'http://192.168.1.20:8787'],
  [' HTTP://192.168.1.20:8787/join/BKMX?x=1 ', 'http://192.168.1.20:8787'],
  ['192.168.1.20:9000', 'http://192.168.1.20:9000'],
  ['ws://mac.local/', 'http://mac.local:8787'],
  ['localhost', 'http://localhost:8787'],
  ['https://party.example.com', 'https://party.example.com'],
  ['', null],
  ['192.168.1', null],
  ['192.168.1.300', null],
  ['mac', null],
  ['192.168.1.20:99999', null],
  ['ftp://192.168.1.20', null],
  ['my computer.local', null],
])('the address "%s" becomes %s', (input, expected) => {
  expect(tidyServerUrl(input)).toBe(expected);
});

test('the settings screen tidies a good address and explains a bad one', async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AppSettingsProvider>
        <SettingsScreen />
      </AppSettingsProvider>
    </SafeAreaProvider>,
  );
  const field = await screen.findByLabelText(/^Party server/);
  await fireEvent.changeText(field, '10.0.0.5');
  await fireEvent(field, 'blur', {});
  expect(screen.getByLabelText(/^Party server/)).toHaveDisplayValue('http://10.0.0.5:8787');
  expect(await saved()).toMatchObject({ serverUrl: 'http://10.0.0.5:8787' });

  await fireEvent.changeText(screen.getByLabelText(/^Party server/), 'the big mac');
  expect(screen.queryByText(/That is not an address/)).toBeNull();
  await fireEvent(screen.getByLabelText(/^Party server/), 'blur', {});
  expect(screen.getByText(/That is not an address/)).toBeOnTheScreen();
  expect(await saved()).toMatchObject({ serverUrl: 'http://10.0.0.5:8787' });

  await fireEvent(screen.getByRole('switch', { name: 'Vibration' }), 'valueChange', false);
  expect(await saved()).toMatchObject({ haptics: false });
});
