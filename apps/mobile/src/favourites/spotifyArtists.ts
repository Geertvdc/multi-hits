import { artistKey, artistsOf, matchArtists, songs, type Song } from '@multi-hits/catalog';

import type { SignInProblem, TopArtistsAccess } from '../playback/topArtistsAccess';

const TOP_ARTISTS = 'https://api.spotify.com/v1/me/top/artists?limit=50';
const TIMEOUT_MS = 10_000;
const MAX_PER_ARTIST = 2;

export type FillProblem = SignInProblem | 'signInAgain' | 'notOnTheList' | 'tooBusy' | 'noMatches';

export type FillResult =
  | { readonly ok: true; readonly songs: readonly Song[] }
  | { readonly ok: false; readonly problem: FillProblem };

type Options = {
  access: TopArtistsAccess;
  /** Songs that are already picked. */
  picked: readonly string[];
  /** Most songs to propose. */
  room: number;
};

/** Proposes songs by the artists this player listens to most on Spotify. */
export async function proposeFromSpotify({ access, picked, room }: Options): Promise<FillResult> {
  const signIn = await access.signIn();
  if (!signIn.ok) return signIn;

  const answer = await fetchTopArtists(signIn.token);
  if ('problem' in answer) {
    // Otherwise "try again" would send the same refused token.
    if (answer.problem === 'signInAgain' || answer.problem === 'notOnTheList') access.forget();
    return { ok: false, problem: answer.problem };
  }
  const proposal = chooseSongs(answer.names, picked, room);
  return proposal.length > 0 ? { ok: true, songs: proposal } : { ok: false, problem: 'noMatches' };
}

async function fetchTopArtists(
  token: string,
): Promise<{ names: string[] } | { problem: FillProblem }> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(TOP_ARTISTS, {
      headers: { Authorization: `Bearer ${token}` },
      signal: abort.signal,
    });
    if (!response.ok) return { problem: problemOf(response.status) };
    const body: unknown = await response.json().catch(() => null);
    return body === null ? { problem: 'unknown' } : { names: namesIn(body) };
  } catch {
    // `fetch` only fails without an answer: no connection, or it took too long.
    return { problem: 'offline' };
  } finally {
    clearTimeout(timer);
  }
}

function problemOf(status: number): FillProblem {
  if (status === 401) return 'signInAgain';
  if (status === 403) return 'notOnTheList';
  return status === 429 ? 'tooBusy' : 'unknown';
}

function namesIn(body: unknown): string[] {
  const items = (body as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items
    .map((item: { name?: unknown } | null) => item?.name)
    .filter((name) => typeof name === 'string');
}

/** One song per artist first, favourite artist first; a second song only if there is room left. */
export function chooseSongs(
  names: readonly string[],
  picked: readonly string[],
  room: number,
  from: readonly Song[] = songs,
): Song[] {
  const perArtist = new Map<string, number>();
  const keysOf = (song: Song) => artistsOf(song).map(artistKey);
  const add = (song: Song) => {
    for (const key of keysOf(song)) perArtist.set(key, (perArtist.get(key) ?? 0) + 1);
  };
  from.filter(({ id }) => picked.includes(id)).forEach(add);

  const candidates = matchArtists(names, from).filter(({ id }) => !picked.includes(id));
  const chosen: Song[] = [];
  for (let most = 1; most <= MAX_PER_ARTIST; most++) {
    for (const song of candidates) {
      if (chosen.length >= room) return chosen;
      if (chosen.includes(song)) continue;
      if (keysOf(song).some((key) => (perArtist.get(key) ?? 0) >= most)) continue;
      chosen.push(song);
      add(song);
    }
  }
  return chosen;
}
