import { expect, test } from 'vitest';

import { artistsOf, matchArtists } from './artists';
import { idsOf, makeSong } from './fixtures';

test('splits performers, but not names that contain a comma', () => {
  expect(artistsOf({ artist: 'Queen, David Bowie' })).toEqual(['Queen', 'David Bowie']);
  expect(artistsOf({ artist: 'Earth, Wind & Fire, The Emotions' })).toEqual([
    'Earth, Wind & Fire',
    'The Emotions',
  ]);
  expect(artistsOf({ artist: 'Tyler, The Creator' })).toEqual(['Tyler, The Creator']);
});

test('finds songs by artist name in the order of the names', () => {
  const songs = [
    makeSong('a', { artist: 'Queen, David Bowie' }),
    makeSong('b', { artist: 'Beyoncé' }),
    makeSong('c', { artist: 'The Beatles' }),
    makeSong('d', { artist: 'Queens of the Stone Age' }),
  ];
  expect(idsOf(matchArtists(['BEYONCE', 'beatles', 'david bowie', 'Queen'], songs))).toEqual([
    'b',
    'c',
    'a',
  ]);
  expect(matchArtists(['Unknown', '', '???'], songs)).toEqual([]);
});
