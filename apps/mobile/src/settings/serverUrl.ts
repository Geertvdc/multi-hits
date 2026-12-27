import { DEFAULT_PORT } from '@multi-hits/protocol';

/** IPv4 addresses and names such as `mac.local`. */
const HOST = /^(?=.{1,253}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/;

/**
 * Turns what people type or paste into an address the app can use: `192.168.1.20` becomes
 * `http://192.168.1.20:8787`, and a pasted join link loses its path. Null if it is no address.
 */
export function tidyServerUrl(input: string): string | null {
  const match = /^(?:(https?|wss?):\/\/)?([^/:?#]+)(?::(\d{1,5}))?(?:[/?#].*)?$/.exec(
    input.trim().toLowerCase(),
  );
  if (!match) return null;
  const [, scheme, host = '', port] = match;
  if (!HOST.test(host) || !isRealAddress(host)) return null;
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535)) return null;

  const secure = scheme === 'https' || scheme === 'wss';
  if (secure) return `https://${host}${port === undefined ? '' : `:${Number(port)}`}`;
  return `http://${host}:${port === undefined ? DEFAULT_PORT : Number(port)}`;
}

/** Only digits and dots must be a complete IPv4 address; a name needs a dot, or is `localhost`. */
function isRealAddress(host: string): boolean {
  if (/^[\d.]+$/.test(host)) {
    const parts = host.split('.');
    return parts.length === 4 && parts.every((part) => part !== '' && Number(part) <= 255);
  }
  return host === 'localhost' || host.includes('.');
}
