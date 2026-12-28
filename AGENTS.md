# Multi Hits

A mobile music party game: one phone (the jukebox) plays a song through Spotify, and players place
it on a timeline by release year. Read [docs/PLAN.md](docs/PLAN.md) for the concept, phases and
current status before starting feature work.

## Layout

- `apps/mobile`: Expo app for iOS and Android. Read its `AGENTS.md` before changing it.
- `apps/server`: party rooms over WebSocket; also serves the web build.
- `packages/catalog`: the song list, filters and mixes.
- `packages/game`: the rules. `Session` runs every mode; screens only get a redacted view.
- `packages/protocol`: messages between app and server, with validation.
- `docs/BUILD.md`: how the app is built, step by step, and the rules that were settled.
- `infra`: how the game runs in Azure. Merging to `main` deploys it; read `docs/hosting.md` first.
- `docs/decisions`: why we chose what we chose. Add a short record when a choice is costly to undo.

## Commands

Run from the repository root. Requires Node 22 and the pnpm version in `package.json`.

| Command           | Use                                                          |
| ----------------- | ------------------------------------------------------------ |
| `pnpm install`    | Install everything                                           |
| `pnpm check`      | Formatting, lint, types and tests in parallel; same as CI    |
| `pnpm check:test` | Only tests; also `check:lint`, `check:types`, `check:format` |
| `pnpm format`     | Fix formatting                                               |
| `pnpm mobile`     | Start the Expo dev server                                    |
| `pnpm party`      | Build the web version and start the party server             |
| `pnpm test:party` | Play whole games in several browsers; build the web first    |

A new workspace package needs `lint`, `typecheck` and `test` scripts, or `pnpm check` skips it.

## Working rules

- Work on a branch, never directly on `main`.
- Keep changes to the phase and task asked for. Don't build ahead of the plan.
- Test behaviour that can break. Keep game rules free of UI, network and Spotify code.
- Keep TypeScript strict. Don't use `any`, or disable a rule, without a comment saying why.
- Update the docs in the same change when a command, decision or phase status changes.

A task is done when `pnpm check` passes. Changes to party mode also need `pnpm test:party`. If it touches native code or playback, it must also be
tried on a real phone; say so plainly if that has not happened.

## Spotify limits

- Spotify's Developer Policy prohibits games. This is a private prototype: don't add anything that
  publishes, sells or advertises it without the owner's explicit decision.
- Only the owner and five added users can use the Spotify app registration.
- Keep all Spotify calls behind one playback interface.
- Songs come from `packages/catalog/scripts/hits.txt`; never edit the generated `songs.json`.
- Never take a song's year from its Spotify album date without checking the original release.
- Never show or log a song's title or artist on screen before the reveal.

## Secrets

- Never commit secrets. Real values go in `.env.local` files, which git ignores.
- Anything named `EXPO_PUBLIC_*` ships inside the app and is readable by anyone. The Spotify client
  ID may go there. The Spotify client secret must never be used in the app.
