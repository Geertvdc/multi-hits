# Multi Hits: concept and plan

Status: 2026-12-27. The game is built (phases 0, 2, 3 and most of 4) and plays in browsers. Playing
music on a real phone (phase 1) has **not** been tried yet. How it is built, step by step, is in
[BUILD.md](BUILD.md), which wins where the two differ. Items marked **(assumption)** have not been confirmed.

## The game

A music party game with no cards or QR codes. One phone, the **jukebox**, starts a song in the
installed Spotify app. Everyone else joins with a room code and plays on their own phone.

Core round:

1. The app picks a song from the chosen mix, and the jukebox plays it.
2. The active player taps the gap where the song belongs on their own timeline.
3. Other players can challenge the placement by betting a token on a different spot.
4. Reveal: year, title and artist. A correct placement keeps the song.
5. The first player to reach the chosen number of songs wins.

### Ideas beyond the board game

| Idea                                                                          | When                               |
| ----------------------------------------------------------------------------- | ---------------------------------- |
| Choose decades and genres                                                     | First version                      |
| Everyone guesses at once, with points for being close                         | First version, as a second mode    |
| Bonus token for naming artist and title                                       | First version, judged by the group |
| Taste mix: each player picks favourite artists, and the game favours overlaps | Second version                     |
| "Whose song is this?": guess which player picked it                           | Second version                     |
| Teams: two against each other, Team Timeline and Tug of war                   | Built, on top of phase 3           |
| A handicap by birth year                                                      | Later                              |
| Mixes from real Spotify history or playlists, for added users                 | Second version                     |

## Playing music through Spotify

**Choice: register a Spotify app and use the mobile SDK (App Remote).** The jukebox phone controls
the installed Spotify app, while our app shows the game. No flipping the phone face down.

- Only the jukebox needs Spotify installed. Playing a chosen song requires Spotify **Premium**;
  Spotify's iOS docs give Free users shuffle only.
- iPhone: waking Spotify needs a brief switch to Spotify and back. A paused song can need another.
- Android: Spotify plays in the background; its docs describe no switch.
- The SDK needs a client ID and redirect address. The quick starts use no client secret.
- The same registration opens the Web API, so real history and playlist mixes become possible
  for the people we add as users.

Playback sits behind one small interface (`play`, `pause`, `resume`), so another music service can
be added without touching the game.

### Registering the app

At https://developer.spotify.com/dashboard, choose Create app:

| Field           | Value                                                                            |
| --------------- | -------------------------------------------------------------------------------- |
| Name            | Multi Hits                                                                       |
| Redirect URI    | `multihits://spotify-callback`                                                   |
| iOS bundle ID   | `com.geertvdc.multihits`                                                         |
| Android package | `com.geertvdc.multihits`, plus the SHA1 fingerprint of the signing key (phase 1) |

Accept the terms, save, and add test players under User Management.

### Limits to keep in mind

- Spotify's Developer Policy says "Do not create a game, including trivia quizzes." Using the SDK
  puts us directly under it, so Spotify could revoke access. A public release needs Spotify's
  permission.
- Spotify's Personal tier allows the owner plus five added users. Whether players who never sign
  in to Spotify count is not stated; we expect not. **(assumption)**
- Streaming apps may not be commercial.
- The lock screen and system media controls may still show the title. **(test in phase 1)**

## Song catalogue

We keep our own list: title, artist, **original** release year, genre and Spotify track ID.
Spotify's album dates are unreliable for this, because remasters and compilations carry later years.

- The list holds 476 well-known songs from 1954 to 2024, written by hand in
  `packages/catalog/scripts/hits.txt`.
- `build-songs` checks each year with Wikidata and finds Spotify links through Wikidata and
  ListenBrainz (both CC0). Years they disagree on were decided by hand and carry a `!`.
- The year is that of the first release, as a single or on an album, whichever came first.
- Not checked: whether every link plays in every country, and whether a compilation holds a later
  recording. Remove a song from the list when that shows up.

## Technology

See [decision 1](decisions/0001-expo-typescript-monorepo.md).

- TypeScript monorepo with pnpm
- `apps/mobile`: Expo (React Native), iOS and Android, using development builds because the
  Spotify SDK is native code
- `apps/server`: small WebSocket server that owns room state, so a dropped phone
  can rejoin
- `packages/game`: pure game rules, no UI or network, fully unit tested
- `packages/catalog`: song data, schema and validation

## Phases

### 0. Prepare the repo for agents

Agent instructions, Expo skeleton, `pnpm check`, CI and decision records are in place.

Done when `pnpm check` also passes in CI.

### 1. Prove playback on real phones

A one-screen app: connect Spotify, then play, pause and skip between three songs. Test iPhone and
Android with Spotify already running and closed. Record:

- Does the exact song start, and how long does the iPhone app switch take?
- Does the title stay hidden, including on the lock screen and media controls?
- Can the next song start without another switch?

Status: the iPhone test screen is written but has not run on a phone yet. Steps and results are in
[playback-test.md](playback-test.md).

Done when results are recorded and we decide whether to continue with the SDK.

### 2. Game on one phone

Status: built; no group has played it yet.

Game rules, the first 200 songs, decade and genre choice, and pass-and-play with a timeline.

Done when a group can finish a real game. Decide here whether it is fun enough to continue.

### 3. Everyone on their own phone

Status: built and tested with several browsers; not yet with real phones.

Room codes, live state, jukebox role, challenges and reconnecting after a dropped connection.

Done when four phones finish a game, including one that drops out and returns.

### 4. Make it personal

Status: favourites, taste mix, "Whose song?" and filling favourites from Spotify are built. Mixes from
listening history and playlists are not.

Mixes from Spotify history and playlists, taste mix for everyone else, "Whose song is this?", a larger catalogue, and the everyone-guesses mode polished.

### 5. Release decision

Settle Spotify permission, name and trademark, and privacy. Then choose between a private test
group and the app stores.

## Open decisions

1. Friends only, or a public release eventually? This does not block phases 0 to 2.
