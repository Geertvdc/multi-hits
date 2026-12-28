import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

type Interfaces = Readonly<Record<string, readonly NetworkInterfaceInfo[] | undefined>>;

/** Where other devices can reach this computer, the most likely one first. */
export function networkOrigins(port: number, interfaces: Interfaces = networkInterfaces()) {
  return Object.entries(interfaces)
    .flatMap(([name, entries = []]) => entries.map((entry) => ({ ...entry, name })))
    .filter(({ family, internal, address }) => {
      return family === 'IPv4' && !internal && !address.startsWith('169.254.');
    })
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map(({ address }) => `http://${address}:${port}`);
}

/** Virtual machines, containers and VPNs also have addresses, which phones cannot reach. */
const rank = (name: string): number => (/^(en|eth|wl|wi-?fi)/i.test(name) ? 0 : 1);
