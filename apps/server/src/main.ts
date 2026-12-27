import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';

import { DEFAULT_PORT } from '@multi-hits/protocol';

import { createLibrary } from './library';
import { createPartyServer } from './server';

const PORTS_TO_TRY = 10;

const firstPort = Number(process.env.PORT || DEFAULT_PORT);
if (!Number.isInteger(firstPort) || firstPort < 0 || firstPort > 65_535) {
  console.error('PORT must be a number from 0 to 65535.');
  process.exit(1);
}

const server = createPartyServer({
  library: createLibrary(),
  webRoot: process.env.WEB_ROOT || fileURLToPath(new URL('../../mobile/dist', import.meta.url)),
});

const port = await listenOnFreePort();
printAddresses(port);

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    if (stopping) process.exit(1);
    stopping = true;
    console.log('\nStopping the party server.');
    void server.close().then(() => process.exit(0));
  });
}

async function listenOnFreePort(): Promise<number> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await server.listen(firstPort + attempt, process.env.HOST || undefined);
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      const canRetry = code === 'EADDRINUSE' && firstPort + attempt < 65_535;
      if (!canRetry || attempt + 1 >= PORTS_TO_TRY) {
        console.error(`The server could not start on port ${firstPort + attempt} (${code}).`);
        process.exit(1);
      }
      console.log(`Port ${firstPort + attempt} is in use, trying the next one.`);
    }
  }
}

function printAddresses(port: number): void {
  const addresses = Object.values(networkInterfaces())
    .flatMap((entries) => entries ?? [])
    .filter(({ family, internal, address }) => {
      return family === 'IPv4' && !internal && !address.startsWith('169.254.');
    })
    .map(({ address }) => `http://${address}:${port}`);

  console.log(
    [
      '',
      'Multi Hits is ready.',
      '',
      ...(addresses.length > 0
        ? ['  Phones on the same Wi-Fi open:', ...addresses.map((address) => `    ${address}`)]
        : ['  No network found. Connect this computer to Wi-Fi and start again.']),
      '',
      '  On this computer:',
      `    http://localhost:${port}`,
      '',
      '  Does a phone not connect?',
      '  - macOS may ask whether node may accept incoming connections: choose Allow.',
      '  - Guest Wi-Fi often keeps devices apart: use the normal network or a hotspot.',
      '',
      '  Stop with Ctrl+C.',
      '',
    ].join('\n'),
  );
}
