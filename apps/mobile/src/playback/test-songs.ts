/** Songs for the playback test only. `year` is the original release, not the Spotify album date. */
export const testSongs = [
  {
    uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
    title: 'Never Gonna Give You Up',
    artist: 'Rick Astley',
    year: 1987,
  },
  {
    // The Spotify version is a 2011 remaster, a good example of a misleading album date.
    uri: 'spotify:track:7tFiyTwD0nx5a1eklYtX2J',
    title: 'Bohemian Rhapsody',
    artist: 'Queen',
    year: 1975,
  },
  {
    uri: 'spotify:track:0VjIjW4GlUZAMYd2vXMi3b',
    title: 'Blinding Lights',
    artist: 'The Weeknd',
    year: 2019,
  },
] as const;
