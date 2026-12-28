import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';

const CONTENT_TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.otf': 'font/otf',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

/** The build puts a hash in the name of files that never change. */
const HASHED = /[.-][0-9a-f]{16,}\.\w+$/;

const MISSING_BUILD = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Multi Hits</title>
    <style>
      body { background: #14110f; color: #f6efe6; font: 18px/1.5 system-ui; margin: 15vh auto; max-width: 32rem; padding: 0 1.5rem; }
      code { background: #2b2520; border-radius: 4px; padding: 2px 6px; }
    </style>
  </head>
  <body>
    <h1>Almost there</h1>
    <p>The party server is running, but the web app has not been built yet.</p>
    <p>Run <code>pnpm party</code> on the computer and reload this page. The phone app already works.</p>
  </body>
</html>
`;

/** Serves the web build. Unknown pages get the app itself, which handles its own routes. */
export async function serveStatic(
  root: string,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendText(response, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    return;
  }
  const path = decodePath(request.url ?? '/');
  if (path === null) {
    sendText(response, 400, 'Bad request');
    return;
  }

  const file = await findFile(root, path);
  if (file) {
    // The Dockerfile puts a compressed copy next to large files. Without one the file goes as it is.
    const canUnpack = /\bgzip\b/.test(request.headers['accept-encoding'] ?? '');
    const packed = canUnpack ? await findFile(root, `${path}.gz`) : null;
    sendFile(file, request, response, HASHED.test(path), packed);
    return;
  }
  // A missing script must not be answered with a page.
  if (extname(path) !== '') {
    sendText(response, 404, 'Not found');
    return;
  }
  const index = await findFile(root, '/index.html');
  if (index) sendFile(index, request, response, false);
  else sendText(response, 503, MISSING_BUILD, { 'Content-Type': CONTENT_TYPES['.html']! });
}

function decodePath(url: string): string | null {
  try {
    const path = decodeURIComponent(url.split(/[?#]/, 1)[0]!);
    const unsafe = !path.startsWith('/') || /[\0\\]/.test(path) || path.split('/').includes('..');
    return unsafe ? null : path;
  } catch {
    return null;
  }
}

interface FoundFile {
  readonly path: string;
  readonly size: number;
  readonly etag: string;
}

/** Also follows links, so nothing outside the folder can be reached. */
async function findFile(root: string, path: string): Promise<FoundFile | null> {
  try {
    const realRoot = await realpath(resolve(root));
    const file = await realpath(join(realRoot, path));
    if (!file.startsWith(realRoot + sep)) return null;
    const info = await stat(file);
    if (!info.isFile()) return null;
    const etag = `"${info.size.toString(36)}-${Math.floor(info.mtimeMs).toString(36)}"`;
    return { path: file, size: info.size, etag };
  } catch {
    return null;
  }
}

function sendFile(
  file: FoundFile,
  request: IncomingMessage,
  response: ServerResponse,
  neverChanges: boolean,
  packed: FoundFile | null = null,
): void {
  const body = packed ?? file;
  const headers = {
    ...SAFE_HEADERS,
    'Cache-Control': neverChanges ? 'public, max-age=31536000, immutable' : 'no-cache',
    ETag: body.etag,
    Vary: 'Accept-Encoding',
    ...(packed && { 'Content-Encoding': 'gzip' }),
  };
  if (request.headers['if-none-match'] === body.etag) {
    response.writeHead(304, headers).end();
    return;
  }
  response.writeHead(200, {
    ...headers,
    'Content-Type': CONTENT_TYPES[extname(file.path).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': body.size,
  });
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  const stream = createReadStream(body.path);
  stream.on('error', () => response.destroy());
  response.on('close', () => stream.destroy());
  stream.pipe(response);
}

const SAFE_HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

export function sendText(
  response: ServerResponse,
  status: number,
  text: string,
  headers: Readonly<Record<string, string>> = {},
): void {
  response
    .writeHead(status, {
      ...SAFE_HEADERS,
      'Content-Type': CONTENT_TYPES['.txt']!,
      'Cache-Control': 'no-store',
      ...headers,
    })
    .end(response.req.method === 'HEAD' ? undefined : text);
}
