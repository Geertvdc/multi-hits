# Plan for New Year's Eve

Written on Monday 28 December 2026. Assumes one party, with everyone in the same room.

**Friends get a link, not an app.** They scan a code and play in the browser of any phone. Only the
host's iPhone has the app, because it plays the music through Spotify.

| Part   | Plan                                                 | If it fails                                    |
| ------ | ---------------------------------------------------- | ---------------------------------------------- |
| Music  | The app on the host's iPhone, connected to a speaker | A friend who doesn't play starts the songs (B) |
| Game   | A private web address, reachable on Wi-Fi and 4G     | The Mac on the same Wi-Fi: `pnpm party`        |
| Phones | Everybody's own browser                              | One phone that goes round                      |

## Why not the App Store or TestFlight

- **Time.** TestFlight needs a paid Apple developer account. Apple is said to take 48 hours, and
  developers report waits of weeks. A test group outside your own team also needs a review.
- **Spotify.** Its rules forbid games and quizzes, without an exception for private use, and allow
  five users per app. Friends who only open the link never sign in to Spotify. We expect them not to
  count, but Spotify does not say so.
- **No need.** A free Apple account can put the app on your own iPhone by cable. It works for 7 days.

## Decisions for the owner

1. **Put the game online?** Decided on 28 December: yes, through a pipeline. It makes joining easier, but the game is then on the internet and Spotify
   could object. Share the link only with friends. Without this, the Mac runs the party.
2. **Which Azure subscription?** The game runs in [Azure Container Apps](hosting.md), paid from the
   owner's credits; a few days cost less than a euro. The owner chose one on 28 December.

## Day by day

### Monday 28: does the music work?

The biggest risk was playing music on a real phone. The owner tried it on an iPhone and it works.

- [x] Owner: install the app and play a song.
- [ ] Owner: finish the [playback test](playback-test.md), above all whether the title stays hidden.
- [x] Owner: decide to put the game online.
- [x] Owner: choose the Azure subscription.
- [x] Claude: prepare the game for hosting. Search engines are already told to stay out.

**Decide tonight.** Songs start and the title stays hidden: go on. If not, and it cannot be fixed on
Tuesday morning, build plan B.

### Tuesday 29: online

- [x] Owner: sign in to Azure.
- [x] Put the game online with the [pipeline](hosting.md#set-it-up-once).
- [x] Claude: check the online version, and that a quiet room is still there after 10 minutes.
- [ ] Owner: enter the address in the app. Join with an iPhone and an Android phone, both on 4G.
- [ ] Claude: fix what comes up, or build plan B.

### Wednesday 30: rehearsal

- [ ] Play 20 minutes with three or four people: one Timeline and one team game.
- [ ] Lock a phone, close the browser and take a call during a game. Everybody should get back in.
- [ ] Try the backup: `pnpm party` on the Mac, with two phones.
- [ ] Fix only what spoils the game. **No more changes after 20:00.**
- [ ] Install the final version on the iPhone. It then works until 6 January.
- [ ] Play about ten songs in a row on the iPhone. None should stop by itself after half a second.

### Thursday 31: party

- [ ] Afternoon: open the link, play one song through the speaker, charge the iPhone and the Mac.
- [ ] Turn on Do Not Disturb on the iPhone. Keep the app open and on the charger.
- [ ] [Stop updates](hosting.md#stop-updates-during-a-party): a new version ends running games.

## The evening

| When           | Game                      | Players                               |
| -------------- | ------------------------- | ------------------------------------- |
| While arriving | Closest year, 5 rounds    | 2 to 12, everybody guesses every song |
| After dinner   | Whose song?               | 3 to 12, pick favourites first        |
| Main event     | Tug of war, then Prove it | 2 to 12 in two teams                  |
| Smaller group  | Timeline                  | 2 to 6                                |

- A room holds 12 players. With more people, share a phone in pairs.
- Stop by 23:45. Nobody wants to miss midnight over a year in the eighties.

## Plan B for music

Not built yet; only needed if the playback test fails. One person doesn't play and is the DJ. The DJ's
phone shows a button that opens the song in Spotify; nobody else sees the title. It works from any
phone with Spotify, without our app.

## After the party

Friends will ask for the app, to play at home. That needs a different answer from this plan:

- Spotify's updated terms apply to existing apps from 7 January 2027 and still forbid games. Before
  going further, ask Spotify for permission or choose another source of music.
- Take the game [offline](hosting.md#take-it-offline) when nobody plays any more.
- With that settled: paid Apple account, TestFlight for iPhone, and an Android version, which has
  not been tried yet.

## Sources

Checked on 28 December 2026.

- Spotify: [policy](https://developer.spotify.com/policy),
  [update of 8 December 2026](https://developer.spotify.com/blog/2026-12-08-updates-to-spotify-for-developers)
- Apple: [free and paid accounts](https://developer.apple.com/support/compare-memberships),
  [TestFlight](https://developer.apple.com/testflight/),
  [reports of slow enrolment](https://developer.apple.com/forums/thread/822540)
- Azure: see [Put the game online](hosting.md)
