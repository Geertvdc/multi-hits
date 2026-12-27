# 2. Play music with Spotify's mobile SDK

Date: 2026-12-26. Status: accepted for the prototype, to be proven in phase 1.

**Decision:** register a Spotify app and control the installed Spotify app through its mobile SDK.

**Why:** opening a plain Spotify link needs no registration, but it brings Spotify to the front and
shows the title. Hiding it by turning the phone face down was rejected as a poor experience.

**Consequences:**

- The jukebox phone needs Spotify Premium.
- Access is limited to the owner and five added users.
- Spotify's Developer Policy prohibits games, so access can be revoked. A public release needs
  Spotify's permission or another music source. Playback therefore stays behind one interface.
- We use the open source wrapper `@wwdrew/expo-spotify-sdk` instead of our own native code. It
  covers iPhone and Android, but it is a small project, so the version is pinned. Read what changed
  before upgrading, because it handles the Spotify sign-in.
