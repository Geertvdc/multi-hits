# Multi Hits

Hear a hit. Guess the year. Win the record.

A music party game without cards or QR codes: a phone plays a song through Spotify, and everyone
guesses where it belongs in time. A private prototype; see [the plan](docs/PLAN.md) for its limits.

| Game          | Players                 | What you do                                                                      |
| ------------- | ----------------------- | -------------------------------------------------------------------------------- |
| Timeline      | 2 to 6                  | Place each song among your records. Others can bet that you're wrong.            |
| Closest year  | 2 to 12                 | Everyone guesses the year. The closer, the more points.                          |
| Whose song?   | 3 to 12, own phone each | Everyone picks favourites in secret. Guess whose song is playing.                |
| Team Timeline | 3 to 12, in two teams   | Fill one timeline together. Take turns to decide, and steal from the other team. |
| Tug of war    | 2 to 12, in two teams   | Guess the year together. The closest team pulls the rope its way.                |
| Prove it      | 2 to 12, in two teams   | “Within 5 years!” “Within 3!” “Prove it!” Outbid the others or call their bluff. |

Play on **one phone** that you pass around, or as a **party** where friends scan a code and join from
the browser on their own phone.

<p>
  <img src="docs/screenshots/home.webp" width="200" alt="Home screen">
  <img src="docs/screenshots/timeline-question.webp" width="200" alt="Placing a song on the timeline">
  <img src="docs/screenshots/timeline-steal.webp" width="200" alt="Someone steals the record">
  <img src="docs/screenshots/results.webp" width="200" alt="Result with awards">
</p>

[See every screen](docs/screenshots/README.md).

## Getting started

You need Node 22 and pnpm (`corepack enable` installs the right version).

```bash
pnpm install
pnpm check
```

### Host a party

```bash
pnpm party
```

This builds the web version, starts the party server on this computer, and prints the address to open.
Everyone must be on the same Wi-Fi. macOS may ask whether to allow incoming connections: allow it.

Friends who are not on the same Wi-Fi need [the game online](docs/hosting.md).

Browsers can't play the music. For that, one player uses the app on an iPhone with Spotify Premium:
[put the app on a phone](docs/playback-test.md#put-the-app-on-the-phone). Until then the game runs
without sound.

### Work on the app

`pnpm mobile` starts the Expo dev server. `pnpm test:party` plays whole games in several browsers
against the real server; run `pnpm --filter @multi-hits/mobile build:web` first.

Agent and contributor instructions are in [AGENTS.md](AGENTS.md).
