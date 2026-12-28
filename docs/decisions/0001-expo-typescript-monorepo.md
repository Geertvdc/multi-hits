# 1. Expo and TypeScript in a pnpm monorepo

Date: 2026-12-26. Status: accepted.

**Decision:** build the app with Expo and TypeScript, in a pnpm workspace.

**Why:** one codebase covers iPhone and Android, and the app, game rules and later server can share
one language.

**Consequences:** the Spotify SDK is native code, so playback needs a development build rather than
Expo Go. Native projects are generated from `app.json` and are not committed.
