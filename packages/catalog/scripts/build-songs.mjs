// Rebuilds src/songs.json from scripts/hits.txt. Run: pnpm --filter @multi-hits/catalog build-songs
//
// hits.txt is written by hand: year of first release | artist | title | genres | Spotify ID if it can't be found. A "!" after the year
// means that a person checked it and that it wins from Wikidata.
// Wikidata checks the year. Wikidata and ListenBrainz give the Spotify link, and Spotify confirms
// that the link still leads to a track with this title, in its normal version.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const USER_AGENT = 'music-catalog-script/0.1';
const TITLES_PER_QUERY = 20;
const REQUESTS_AT_ONCE = 6;
const OTHER_VERSION =
  /\b(live|remix|mix|karaoke|cover|instrumental|acoustic|demo|re-?recorded|sped up|slowed|version|edit)\b/i;
const NORMAL_VERSION = /\b(single|album|original|radio|7"|remaster(ed)?) (version|edit|mix)\b/i;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lower case letters and digits only. */
const letters = (text) =>
  text
    .normalize('NFKD')
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();
/** Without anything in brackets or after a dash, unless nothing is left. */
const simplify = (text) =>
  letters(text.replace(/\s*[([].*?[)\]]/g, '').replace(/\s+-\s+.*$/, '')) || letters(text);
const sameArtist = (a, b) => {
  const [first, second] = [a, b].map((name) => letters(name).replace(/^the/, ''));
  return first.includes(second) || second.includes(first);
};

// Answers are kept for a while, so an interrupted run can continue where it stopped.
const cacheFolder = join(tmpdir(), 'multi-hits-songs');
await mkdir(cacheFolder, { recursive: true });

async function getJson(url, options = {}, attempts = 8) {
  const key = createHash('sha256')
    .update(`${url}${options.body ?? ''}`)
    .digest('hex');
  const cacheFile = join(cacheFolder, `${key}.json`);
  try {
    return JSON.parse(await readFile(cacheFile, 'utf8'));
  } catch {
    // Not asked before.
  }
  let reason = '';
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...options.headers },
        signal: AbortSignal.timeout(30_000),
      });
      const missing = response.status === 404 || response.status === 400;
      if (response.ok || missing) {
        const data = missing ? null : await response.json();
        await writeFile(cacheFile, JSON.stringify(data));
        return data;
      }
      reason = `status ${response.status}`;
    } catch (error) {
      reason = error.message;
    }
    await sleep(attempt * 2000);
  }
  throw new Error(
    `No answer from ${new URL(url).host} (${reason}). Run the script again to continue.`,
  );
}

async function inBatches(items, size, work) {
  const results = [];
  for (let i = 0; i < items.length; i += size) results.push(await work(items.slice(i, i + size)));
  return results.flat();
}

/** Every release with one of these titles: who, when, and its Spotify links. */
async function askWikidata(hits) {
  const titles = hits.flatMap(({ title }) => [title, title.replace(/\s*\(.*?\)\s*/g, ' ').trim()]);
  const labels = [...new Set(titles)].filter(Boolean).map((title) => {
    const text = JSON.stringify(title);
    return `${text}@en ${text}@mul`;
  });
  const query = `SELECT ?title ?artist ?date ?spotifyId WHERE {
    VALUES ?title { ${labels.join(' ')} }
    ?item rdfs:label ?title; wdt:P175 ?performer; wdt:P577 ?date.
    ?performer rdfs:label ?artist. FILTER(LANG(?artist) IN ("en", "mul"))
    OPTIONAL { ?item wdt:P2207 ?spotifyId }
  }`;
  const data = await getJson('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/sparql-results+json',
    },
    body: new URLSearchParams({ query }),
  });
  return data.results.bindings.map((row) => ({
    title: row.title.value,
    artist: row.artist.value,
    year: Number(row.date.value.slice(0, 4)),
    spotifyId: row.spotifyId?.value,
  }));
}

// Spotify writes the same song in several ways, so ask for each of them.
const WAYS_TO_ASK = [
  ({ artist, title }) => [artist, title],
  ({ artist, title }) => [artist, `${title} - Remastered`],
  ({ artist, title }) => [artist, `${title} - Remastered 2009`],
  ({ artist, title }) => [artist.split(', ')[0], title],
  ({ artist, title }) => [artist, `${title} - Radio Edit`],
];

async function askListenBrainz(hits, way) {
  const data = await getJson('https://labs.api.listenbrainz.org/spotify-id-from-metadata/json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(
      hits.map((hit) => {
        const [artist, title] = way(hit);
        return { artist_name: artist, release_name: '', track_name: title };
      }),
    ),
  });
  return hits.map((_, index) => data?.[index]?.spotify_track_ids ?? []);
}

/** The first of these tracks that still exists and is the normal version of this song. */
async function findTrack(title, ids) {
  // Spotify answers some old links with a server error, every time: those are skipped.
  for (const id of ids.slice(0, 12)) {
    const track = `https://open.spotify.com/track/${id}`;
    const info = await getJson(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(track)}`,
      {},
      3,
    ).catch((error) => console.warn(track, error.message));
    if (!info || simplify(info.title) !== simplify(title)) continue;
    const extra = info.title.replace(NORMAL_VERSION, '');
    if (OTHER_VERSION.test(extra) && !OTHER_VERSION.test(title)) continue;
    return id;
  }
  return null;
}

const lines = (await readFile(new URL('hits.txt', import.meta.url), 'utf8')).trim().split('\n');
const hits = lines.map((line) => {
  const [year, artist, title, genres, knownId] = line.split('|');
  return {
    year: Number.parseInt(year, 10),
    checked: year.endsWith('!'),
    artist,
    title,
    genres: genres.split(','),
    knownId,
  };
});

const [releases, links] = await Promise.all([
  inBatches(hits, TITLES_PER_QUERY, askWikidata),
  Promise.all(
    WAYS_TO_ASK.map((way) =>
      inBatches(hits, TITLES_PER_QUERY, (batch) => askListenBrainz(batch, way)),
    ),
  ),
]);

const songs = [];
const problems = [];
await inBatches([...hits.entries()], REQUESTS_AT_ONCE, (batch) =>
  Promise.all(
    batch.map(async ([index, hit]) => {
      const { year, checked, artist, title, genres, knownId } = hit;
      const own = releases.filter(
        (release) =>
          simplify(release.title) === simplify(title) && sameArtist(release.artist, artist),
      );
      const years = [...new Set(own.map((release) => release.year))].sort();
      const id = await findTrack(title, [
        ...new Set(
          [
            knownId ?? [],
            ...own.flatMap(({ spotifyId }) => spotifyId ?? []),
            ...links.flatMap((way) => way[index]),
          ].flat(),
        ),
      ]);
      if (!id) problems.push(`no track    ${year} ${artist} - ${title}`);
      else if (!checked && years.length === 0) {
        problems.push(`no year     ${year} ${artist} - ${title}`);
      } else if (!checked && years[0] !== year) {
        problems.push(
          `other year  ${year} ${artist} - ${title}: Wikidata says ${years.join(', ')}`,
        );
      } else songs.push({ id, uri: `spotify:track:${id}`, title, artist, year, genres });
    }),
  ),
);

songs.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title, 'en'));
await writeFile(
  new URL('../src/songs.json', import.meta.url),
  `${JSON.stringify(songs, null, 2)}\n`,
);
console.log(problems.sort().join('\n'));
console.log(`Wrote ${songs.length} of ${hits.length} songs.`);
