# Build plan for the complete app

Concept and reasons are in [PLAN.md](PLAN.md). This file says how the app is built, step by step.
It was reviewed step by step by a critic before building; the rules below include those changes.

## What we are building

- **One phone:** pass it around. The phone also plays the music. Timeline, Closest year and the games
  for teams.
- **Party:** everyone joins with a link or a four-letter code, from the app or a browser on the same
  Wi-Fi, and plays on their own screen. One phone is the jukebox. All modes.

| Mode          | Players | How it works                                                                |
| ------------- | ------- | --------------------------------------------------------------------------- |
| Timeline      | 2 to 6  | Place the song in your timeline; others bet a token on another place        |
| Closest year  | 2 to 12 | Everyone guesses the year at once; closer is more points                    |
| Whose song?   | 3 to 12 | Everyone picks favourites beforehand; guess who picked the song. Party only |
| Team Timeline | 3 to 12 | Two teams with one timeline each; members take turns to decide              |
| Tug of war    | 2 to 12 | Two teams guess the year; the closest pulls the rope                        |
| Prove it      | 2 to 12 | Two teams outbid each other on how close they get to the year               |

## Architecture

```
packages/catalog   songs.json, filters and mixes
packages/game      rules per mode, plus Session: one reducer for all modes, with redacted views
packages/protocol  messages between app and server, and their validation
apps/server        rooms over WebSocket; also serves the web build
apps/mobile        Expo app for iOS, Android and web
```

Screens never see the real game. `Session` holds the secrets, and `viewFor(session, viewerId, now)`
returns only what that viewer may know, including what they may do (`can`). One-phone mode runs
`Session` in the app; party mode runs the same code on the server. Both use the same game screens.

The contracts are code: `packages/game/src/types.ts` and `packages/protocol/src/types.ts`.

Session functions:

```ts
createSession({ settings, seats, songs, now, random }): Session
applyAction(session, actorId, action, { now, isHost, sharedDevice }): Session // throws GameError
tick(session, now): Session                              // deadlines
setOnline(session, playerId, online, now): Session
removePlayer(session, playerId, now): Session
startTimer(session, now): Session                        // when the music really starts
viewFor(session, viewerId, { now, isHost, sharedDevice }): SessionView
currentSong(session): Song                               // for the jukebox only
```

## Rules that were settled up front

- **Revealing:** possible once every online player who can still answer or challenge has done so, or
  the deadline has passed. The host can reveal earlier, so nobody can block the game. Only while the
  active player is still placing in Timeline there is nothing to reveal: then the host can skip the
  song or remove the player.
- **Timeline:** when nobody can challenge, the challenge phase is skipped and the song is revealed.
  The bonus for artist and title is given by another player, or by the shared phone.
- **Closest year:** exact 5 points, 1 year off 3, up to 3 years 2, up to 5 years 1.
- **Whose song:** every player answers, also the owner, so nothing leaks. Any owner is a correct
  answer, worth 2. Owners score nothing for their own guess, and 2 when some but not all of the
  others guess right. Songs are spread evenly over the players.
- **At the last moment:** a gap or year that was chosen but not confirmed still counts when the time is
  up. A bet does not, because it costs a token. An untouched year dial records no guess.
- **Encore:** in Closest year and Whose song, a shared lead after the last round adds a round for
  everyone, at most three times. The highest total wins. Still equal, or no songs left, is a draw.
  When a leaver breaks the tie after a reveal, the game ends there.
- **Awards:** at the end up to three, at most one per player, and none before three revealed songs.
  An award only goes to someone with the best result for it. On a tie, players who did not win go
  first, then the lower score, then seat order. Thresholds are in `packages/game/src/awards.ts`.
- **Wins:** the room counts the games each player won, until they leave. In a draw every winner gets
  one. A stopped game, or one that ends with too few players, counts for nobody.
- **Length:** follows the number of players in the lobby until the host changes it. Timeline needs
  one and a half times the songs to win, as nobody places some of them right.
- **Music:** the last song plays on after its reveal, until the lobby.
- **Music commands:** the jukebox always obeys a stop, whatever its round. A phone that returns and no
  longer plays the music gets one too.
- **Leaving:** if the active player leaves, the song is replaced and the next player is up. Below the
  minimum number of players the game ends with the current leaders. Offline players count as having
  passed after 30 seconds.
- **Teams:** always two, A-side and B-side, of any size above zero. In the session a team takes the place
  of a player: it has the records, tokens and points. Its members only decide for it
  (`packages/game/src/teams.ts`). Newcomers go to the smallest team. Everyone may switch sides, the
  host may move and shuffle everybody, and nothing changes during a game.
- **Who decides in a team:** members take turns, in seat order. While that member is offline the next
  one decides. Teammates show their team what they would do; that never decides anything, also not
  when the time is up. On one phone the team that holds it acts as a whole.
- **Leaving a team:** the team keeps its records and plays on. The game ends when a team is empty.
- **Winning as a team:** every member gets the win. Awards still go to people: to whoever decided.
- **Tug of war:** everybody guesses, and the rounded average is the team's year. On one phone a team
  enters one year. The closest team pulls one step, or two when that year is exactly right; equally
  close pulls nothing. Four steps ahead wins at once. Otherwise the lead after the last round wins,
  with encores as in Closest year. The rope is the difference between the steps of both teams.
- **Prove it:** the teams take turns to open the bidding, with at most 10 years. Each bid must be lower
  than the last. A bid of 0 years, or "Prove it!", ends the bidding, and the team with the last bid
  names the year. Within its bid, that team scores a point; otherwise, or when the time is up, the
  other team does. With a time limit there are 15 seconds to answer a bid; who doesn't, doubts it. If
  nobody opens in time, nobody scores. On one phone it lies in the middle, half of it upside down.
- **Late joiners** wait in the lobby list and play in the next game.
- **Rounds:** every action carries its round. Late ones are ignored.
- **Secrets:** a song's ID, address, title, artist and year are secret until the reveal, also in logs
  and errors. The lobby shows how many favourites someone has, not which.

## Steps

Status, 2026-12-28: all steps are done, tested in browsers. In the iPhone simulator we played single
rounds of Prove it and Tug of war on one phone, and of Timeline as host of a party with a browser
guest. Not checked yet: music and anything else on a real phone, Android, and large system text.

0. **Foundation.** Contracts, packages, all dependencies, configuration for web and local network.
1. **Song list.** Years written by hand and checked with Wikidata; where they differ, decided by hand. Tests for every song. `countSongs`,
   `buildDeck` with the taste mix: 60% songs by artists picked by several players, 30% by other
   picked artists, 10% anything; gaps are filled from the filtered list.
2. **Session engine.** All modes from start to finish, leaving, deadlines. A test with a sentinel
   song proves that nothing about it appears in any view before the reveal.
3. **Server.** Rooms, validation, limits, heartbeat. Host and jukebox are separate roles; a player
   shows as offline after 15 seconds, and only then moves the host role on. Rejoining returns the
   room and the current music command. The timer starts when the jukebox reports `playing`.
4. **Design and components.** Direction below. Theme, type, record sleeves, vinyl, buttons, players.
5. **Music.** Commands run one at a time and only the latest counts. Replays the round's song after a
   lost connection instead of resuming whatever Spotify had. Stops Spotify from moving on to another
   song. Every problem has a clear message and a way forward.
6. **Game screens and one-phone game.** Hand-over screen between players. After a restart the game
   opens on the hand-over screen, never on an answer.
7. **Party.** Host, join, lobby, reconnect, and screens for full, missing and closed rooms. The
   rejoin secret is kept per browser tab. Join by link, QR code or code.
8. **Favourites.** Search and pick; optionally fill from the player's top Spotify artists.
9. **Help and settings.** Three-card explanation, server address, haptics, playback test, credits.
10. **Party command.** `pnpm party` builds the web app, starts the server and prints the addresses.
11. **Extra features.** Awards, encores and the evening's wins, chosen after a critic's review.
12. **Polish.** Reveal, winner and lobby moments. Checked at 320 px, desktop, large text, reduced
    motion, 12 players and a 15-song timeline.
13. **Final review.** Independent review, every mode played with separate browsers, docs updated.
14. **Teams.** Two teams against each other, on one phone and in a party.

## Design direction

A crate of records. Near-black, slightly warm background; bold poster lettering; every decade has its
own colour and its own sleeve pattern, drawn in code. The vinyl spins while a song plays, with a
blank label until the reveal. No real album covers. No generic purple gradients or glass cards.

Placing a song is tap a gap, then confirm. Gaps are read out as "Between 1984 and 1991". Player
colours always come with initials. Only transforms and opacity are animated.

## Not possible without the owner

- Installing iOS support in Xcode, and testing music on a real phone
- Anything that costs money, needs a new account, or publishes the app
