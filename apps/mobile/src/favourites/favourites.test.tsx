import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';

import { FavouritesPicker } from '.';
import { topArtistsAccess } from '../playback/spotifyTopArtists';
import type { TopArtistsAccess } from '../playback/topArtistsAccess';
import { chooseSongs, proposeFromSpotify } from './spotifyArtists';

jest.mock('../playback/spotifyTopArtists', () => ({
  topArtistsAccess: { available: true, signIn: jest.fn(), forget: jest.fn() },
}));
jest.mock('@multi-hits/catalog', () => {
  const catalog = jest.requireActual('@multi-hits/catalog');
  const make = (id: string, title: string, artist: string, year: number) => ({
    id,
    uri: `spotify:track:${id}`,
    title,
    artist,
    year,
    genres: ['pop'],
  });
  const songs = [
    make('q1', 'Bohemian Rhapsody', 'Queen', 1975),
    make('q2', 'Another One Bites the Dust', 'Queen', 1980),
    make('q3', 'Radio Ga Ga', 'Queen', 1984),
    make('d1', 'Under Pressure', 'Queen, David Bowie', 1981),
    make('b1', 'Heroes', 'David Bowie', 1977),
    make('c1', 'Believe', 'Cher', 1998),
  ];
  return {
    ...catalog,
    songs,
    searchSongs: (query: string, limit: number) => catalog.searchSongs(query, limit, songs),
    songById: (id: string) => catalog.songById(id, songs),
    matchArtists: (names: string[]) => catalog.matchArtists(names, songs),
  };
});

const access = topArtistsAccess as jest.Mocked<TopArtistsAccess>;
const fetchMock = jest.fn();

beforeEach(() => {
  jest.clearAllMocks();
  access.signIn.mockResolvedValue({ ok: true, token: 'token' });
  globalThis.fetch = fetchMock;
});

const answer = (status: number, body: unknown = {}) =>
  fetchMock.mockResolvedValueOnce({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  });
const artists = (...names: string[]) => ({ items: names.map((name) => ({ name })) });

function Picker({ start = [], max = 4 }: { start?: string[]; max?: number }) {
  const [value, setValue] = useState<readonly string[]>(start);
  return <FavouritesPicker value={value} onChange={setValue} min={2} max={max} />;
}

test('a player searches, adds and removes songs', async () => {
  await render(<Picker />);
  expect(screen.getByLabelText('0 of 4, at least 2')).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText('Find a song'), 'queen');
  expect(await screen.findByText('4 songs')).toBeOnTheScreen();
  expect(screen.queryByRole('button', { name: /Believe/ })).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Add Radio Ga Ga by Queen, 1984' }));
  await fireEvent.press(screen.getByRole('button', { name: /Add Bohemian Rhapsody/ }));
  expect(screen.getByLabelText('2 of 4, all set, or add more')).toBeOnTheScreen();

  await fireEvent.press(
    screen.getByRole('button', { name: 'Remove Radio Ga Ga by Queen from your favourites' }),
  );
  expect(screen.getByLabelText('1 of 4, at least 2')).toBeOnTheScreen();

  await fireEvent.changeText(screen.getByLabelText('Find a song'), 'zzz');
  expect(await screen.findByText('Nothing found for “zzz”')).toBeOnTheScreen();
});

test('a full crate takes no more songs', async () => {
  await render(<Picker start={['q1', 'q2']} max={2} />);
  expect(screen.getByRole('button', { name: /Add Believe/ })).toBeDisabled();
  expect(screen.queryByRole('button', { name: 'Fill from my Spotify' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: /Remove Bohemian Rhapsody.*, 1975/ }));
  expect(screen.getByRole('button', { name: /Add Believe/ })).toBeEnabled();
});

test('songs from Spotify are only added after a yes', async () => {
  answer(200, artists('Cher', 'Queen'));
  await render(<Picker start={['q1']} max={3} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Fill from my Spotify' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Add these 2 songs' }));
  expect(screen.getByLabelText('3 of 3, your crate is full')).toBeOnTheScreen();

  const [url, options] = fetchMock.mock.calls[0]!;
  expect(url).toBe('https://api.spotify.com/v1/me/top/artists?limit=50');
  expect(options.headers).toEqual({ Authorization: 'Bearer token' });
});

test('an account that is not on the list gets an explanation', async () => {
  answer(403);
  await render(<Picker />);
  await fireEvent.press(screen.getByRole('button', { name: 'Fill from my Spotify' }));
  expect(await screen.findByText(/isn’t on the list for this app yet/)).toBeOnTheScreen();
  // Otherwise trying again would use the same account.
  await waitFor(() => expect(access.forget).toHaveBeenCalled());
});

test('one song per artist comes first, then a second, never a third', () => {
  const ids = (names: string[], picked: string[], room: number) =>
    chooseSongs(names, picked, room, jest.requireMock('@multi-hits/catalog').songs).map(
      ({ id }) => id,
    );
  expect(ids(['queen', 'Cher'], [], 10)).toEqual(['q1', 'c1', 'q2']);
  expect(ids(['Queen', 'Cher'], [], 2)).toEqual(['q1', 'c1']);
  // Songs that were picked by hand count as well.
  expect(ids(['Queen'], ['q1', 'q3'], 10)).toEqual([]);
  // A song by two artists counts for both.
  expect(ids(['David Bowie'], ['q1', 'q2'], 10)).toEqual(['b1']);
});

test.each([
  [401, 'signInAgain'],
  [403, 'notOnTheList'],
  [429, 'tooBusy'],
  [500, 'unknown'],
])('status %i means %s', async (status, problem) => {
  answer(status);
  expect(await proposeFromSpotify({ access, picked: [], room: 5 })).toEqual({ ok: false, problem });
  expect(access.forget).toHaveBeenCalledTimes(status === 401 || status === 403 ? 1 : 0);
});

test('offline, no matches, strange answers and a refused sign-in', async () => {
  const ask = () => proposeFromSpotify({ access, picked: [], room: 5 });
  fetchMock.mockRejectedValueOnce(new TypeError('Network request failed'));
  expect(await ask()).toEqual({ ok: false, problem: 'offline' });
  answer(200, artists('Nobody We Know'));
  expect(await ask()).toEqual({ ok: false, problem: 'noMatches' });
  answer(200, { items: [null, { name: 5 }] });
  expect(await ask()).toEqual({ ok: false, problem: 'noMatches' });
  access.signIn.mockResolvedValueOnce({ ok: false, problem: 'cancelled' });
  expect(await ask()).toEqual({ ok: false, problem: 'cancelled' });
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
