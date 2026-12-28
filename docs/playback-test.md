# Playback test on a real iPhone

Answers one question: can our app start songs in Spotify without giving the answer away?

## Before you start

- Xcode is installed and opened once, with iOS support added.
- CocoaPods is installed: `brew install cocoapods`.
- You are signed in with your Apple account under Xcode → Settings → Accounts. A free account works.
- The iPhone has Spotify installed and signed in to a Premium account.
- That Spotify account owns the Spotify app registration, or is added under User Management.
- `apps/mobile/.env.local` contains the client ID; see `.env.example`.

## Put the app on the phone

1. Connect the iPhone by cable and tap Trust.
2. Turn on Developer Mode under Settings → Privacy & Security. The phone restarts.
3. From the repository root, run:

   ```bash
   pnpm --filter @multi-hits/mobile ios --device --configuration Release
   ```

   `Release` puts everything on the phone, so it also works away from the Mac.

4. If signing fails, open `apps/mobile/ios/MultiHits.xcworkspace` in Xcode, select the MultiHits
   target, choose your team under Signing & Capabilities, and run the command again.
5. If the iPhone doesn't trust the app, allow it under Settings → General → VPN & Device Management.

If Xcode offers to update to recommended settings, decline. It turns on `ENABLE_USER_SCRIPT_SANDBOXING`,
and the build then stops with "Sandbox: node deny". Set it back to No under Build Settings.

If the build stops with "Scanning for @ExpoModule classes didn't complete", the Mac was too busy: run
the command again.

With a free Apple account the app stops opening after 7 days. Run the command again to renew it.

## What to try

The log at the bottom of the screen shows timings, and when our app loses and regains the screen.

| #   | Try this                                                 | Look for                                          | Result |
| --- | -------------------------------------------------------- | ------------------------------------------------- | ------ |
| 1   | Close Spotify fully, then tap Play                       | Sign-in, return to our app, the song starts       |        |
| 2   | During that switch, watch the Spotify screen             | Is the title visible, and for how long?           |        |
| 3   | Tap Next song twice                                      | New song starts without leaving our app           |        |
| 4   | Tap Reveal                                               | "Spotify has the right song"                      |        |
| 5   | Pause, wait 10 seconds, Resume                           | Continues without leaving our app                 |        |
| 6   | Pause, wait 2 minutes, Resume                            | Does it switch to Spotify again?                  |        |
| 7   | Lock the phone while a song plays                        | Is the title on the lock screen?                  |        |
| 8   | Look at Control Center and the Dynamic Island in our app | Is the title visible?                             |        |
| 9   | Let a song play to the end                               | Does Spotify start another song by itself?        |        |
| 10  | Play about ten songs in a row                            | Does any song stop by itself after half a second? |        |

## Outcome

Phone, iOS version and date:

Decision:
