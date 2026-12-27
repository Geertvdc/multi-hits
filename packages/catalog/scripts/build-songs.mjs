// Rebuilds src/songs.json. Run: pnpm --filter @multi-hits/catalog build-songs (about 15 minutes)
//
// Song data comes from Wikidata. A song is kept only when MusicBrainz has the same original release
// year and the Spotify link still leads to a track with the same title.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const USER_AGENT = 'music-catalog-script/0.1';
const FIRST_YEAR = 1955;
const LAST_YEAR = 2025;
const YEARS_PER_BATCH = 5;
const SONGS_PER_BATCH = 24;
const CANDIDATES_PER_BATCH = 45;
// Older songs have fewer Wikipedia articles.
const minWikipediaLanguages = (from) => (from < 1975 ? 2 : 5);
const MAX_SONGS_PER_ARTIST = 4;
// MusicBrainz allows one request per second.
const REQUEST_INTERVAL_MS = 1100;

const GENRES = {
  pop: /\bpop\b|bubblegum|ballad|schlager/i,
  rock: /rock|punk|grunge|metal|new wave|britpop/i,
  'hip-hop': /hip.?hop|\brap\b|trap/i,
  'soul-rnb': /soul|r&b|rhythm and blues|funk|motown|gospel/i,
  dance: /disco|dance|house|techno|electro|trance|synth|edm|eurodance/i,
};
const OTHER_VERSION =
  /\b(live|remix|mix|karaoke|cover|instrumental|acoustic|demo|re-?recorded|version)\b/i;

// Finds the best known songs first, then their details. In one go, Wikidata runs out of time.
const wikidataQuery = (from, to) => `
SELECT ?item (SAMPLE(?label) AS ?title) ?links
  (GROUP_CONCAT(DISTINCT ?spotifyId;separator="|") AS ?spotifyIds) (MIN(YEAR(?date)) AS ?year)
  (GROUP_CONCAT(DISTINCT ?artist;separator="|") AS ?artists)
  (GROUP_CONCAT(DISTINCT ?genre;separator="|") AS ?genres)
  (GROUP_CONCAT(DISTINCT ?artistGenre;separator="|") AS ?artistGenres)
WHERE {
  { SELECT DISTINCT ?item ?links WHERE {
      ?item wdt:P577 ?released . hint:Prior hint:rangeSafe true .
      FILTER("${from}-01-01T00:00:00Z"^^xsd:dateTime <= ?released
        && ?released < "${to}-01-01T00:00:00Z"^^xsd:dateTime)
      ?item wdt:P2207 []; wikibase:sitelinks ?links.
      FILTER(?links >= ${minWikipediaLanguages(from)})
    } ORDER BY DESC(?links) LIMIT 70 }
  ?item wdt:P2207 ?spotifyId; wdt:P577 ?date; wdt:P175 ?performer; rdfs:label ?label.
  FILTER(LANG(?label) IN ("en", "mul"))
  ?performer rdfs:label ?artist. FILTER(LANG(?artist) IN ("en", "mul"))
  OPTIONAL { ?item wdt:P136/rdfs:label ?genre. FILTER(LANG(?genre) = "en") }
  OPTIONAL { ?performer wdt:P136/rdfs:label ?artistGenre. FILTER(LANG(?artistGenre) = "en") }
} GROUP BY ?item ?links ORDER BY DESC(?links)`;

const genresIn = (text = '') => Object.keys(GENRES).filter((genre) => GENRES[genre].test(text));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Lower case letters and digits only, without anything in brackets or after a dash. */
const simplify = (text) =>
  text
    .normalize('NFKD')
    .replace(/\s*[([].*?[)\]]/g, '')
    .replace(/\s+-\s+.*$/, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .toLowerCase();

// Answers are kept for a while, so an interrupted run can continue where it stopped.
const cacheFolder = join(tmpdir(), 'multi-hits-songs');
await mkdir(cacheFolder, { recursive: true });

async function getJson(url, options = {}) {
  const key = createHash('sha256')
    .update(`${url}${options.body ?? ''}`)
    .digest('hex');
  const cacheFile = join(cacheFolder, `${key}.json`);
  try {
    return JSON.parse(await readFile(cacheFile, 'utf8'));
  } catch {
    // Not asked before.
  }
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const response = await fetch(url, {
        ...options,
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json', ...options.headers },
        signal: AbortSignal.timeout(90_000),
      });
      const missing = response.status === 404 || response.status === 400;
      if (response.ok || missing) {
        const data = missing ? null : await response.json();
        await writeFile(cacheFile, JSON.stringify(data));
        return data;
      }
    } catch {
      // Try again below.
    }
    await sleep(attempt * 4000);
  }
  throw new Error(`No answer from ${new URL(url).host}. Run the script again to continue.`);
}

let nextRequestAt = 0;

/** Starts at most one request per second, without waiting for slow answers. */
async function musicBrainz(url) {
  const startAt = Math.max(Date.now(), nextRequestAt);
  nextRequestAt = startAt + REQUEST_INTERVAL_MS;
  await sleep(startAt - Date.now());
  return getJson(url);
}

async function loadCandidates(from, to) {
  const data = await getJson('https://query.wikidata.org/sparql', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/sparql-results+json',
    },
    body: new URLSearchParams({ query: wikidataQuery(from, to) }),
  });
  return data.results.bindings.map((row) => ({
    title: row.title.value,
    artists: [...new Set(row.artists.value.split('|'))],
    year: Number(row.year.value),
    // The performer's genres are only used when the song itself has none that we know.
    genres: genresIn(row.genres?.value).length
      ? genresIn(row.genres?.value)
      : genresIn(row.artistGenres?.value).slice(0, 2),
    spotifyIds: row.spotifyIds.value.split('|'),
  }));
}

/** Earliest year MusicBrainz knows for this title by one of these artists. */
async function musicBrainzYear({ title, artists, year: expected }) {
  const quote = (text) => `"${text.replace(/["\\]/g, ' ')}"`;
  // Popular songs have hundreds of recordings, so ask only for those up to the expected year.
  const query = [
    `recording:${quote(title)}`,
    `(${artists.map((artist) => `artist:${quote(artist)}`).join(' OR ')})`,
    `firstreleasedate:[1900 TO ${expected}-12-31]`,
  ].join(' AND ');
  const url = new URL('https://musicbrainz.org/ws/2/recording');
  url.search = new URLSearchParams({ query, fmt: 'json', limit: '100' }).toString();
  const years = ((await musicBrainz(url))?.recordings ?? [])
    .filter((recording) => simplify(recording.title) === simplify(title))
    .map((recording) => Number(recording['first-release-date']?.slice(0, 4)))
    .filter((year) => year > 0);
  return years.length > 0 ? Math.min(...years) : null;
}

/** The first Spotify track that still exists and is the normal version of this song. */
async function findTrack({ title, spotifyIds }) {
  for (const id of spotifyIds.slice(0, 3)) {
    const track = `https://open.spotify.com/track/${id}`;
    const info = await getJson(`https://open.spotify.com/oembed?url=${encodeURIComponent(track)}`);
    if (!info || simplify(info.title) !== simplify(title)) continue;
    if (OTHER_VERSION.test(info.title) && !OTHER_VERSION.test(title)) continue;
    return `spotify:track:${id}`;
  }
  return null;
}

const perArtist = new Map();
const songs = [];

for (let from = FIRST_YEAR; from <= LAST_YEAR; from += YEARS_PER_BATCH) {
  const candidates = await loadCandidates(from, from + YEARS_PER_BATCH);
  const checked = await Promise.all(
    candidates
      .filter(({ genres }) => genres.length > 0)
      .slice(0, CANDIDATES_PER_BATCH)
      .map(async (song) => ({
        song,
        year: await musicBrainzYear(song),
        uri: await findTrack(song),
      })),
  );

  let kept = 0;
  const rejected = { year: 0, track: 0 };
  for (const { song, year, uri } of checked) {
    if (kept === SONGS_PER_BATCH) break;
    const artist = song.artists[0];
    if ((perArtist.get(artist) ?? 0) >= MAX_SONGS_PER_ARTIST) continue;
    if (year !== song.year) rejected.year++;
    else if (!uri) rejected.track++;
    else {
      songs.push({
        id: uri.split(':')[2],
        uri,
        title: song.title,
        artist: song.artists.join(', '),
        year,
        genres: song.genres,
      });
      perArtist.set(artist, (perArtist.get(artist) ?? 0) + 1);
      kept++;
    }
  }
  console.log(`${from}: kept ${kept} of ${candidates.length}, rejected`, rejected);
}

const unique = [...new Map(songs.map((song) => [song.id, song])).values()];
unique.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title, 'en'));
await writeFile(
  new URL('../src/songs.json', import.meta.url),
  `${JSON.stringify(unique, null, 2)}\n`,
);
console.log(`Wrote ${unique.length} songs.`);
