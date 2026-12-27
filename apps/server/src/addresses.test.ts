import { describe, expect, it } from 'vitest';

import { networkOrigins } from './addresses';

const entry = (address: string, change = {}) => ({
  address,
  netmask: '255.255.255.0',
  family: 'IPv4' as const,
  mac: '00:00:00:00:00:00',
  internal: false,
  cidr: null,
  ...change,
});

describe('networkOrigins', () => {
  it('puts Wi-Fi and cable first and leaves out what phones cannot use', () => {
    const interfaces = {
      lo0: [entry('127.0.0.1', { internal: true })],
      bridge100: [entry('192.168.64.1')],
      utun3: [entry('10.8.0.2')],
      en0: [entry('169.254.3.4'), entry('192.168.1.20')],
    };
    expect(networkOrigins(8787, interfaces)).toEqual([
      'http://192.168.1.20:8787',
      'http://192.168.64.1:8787',
      'http://10.8.0.2:8787',
    ]);
  });

  it('is empty without a network', () => {
    expect(networkOrigins(8787, {})).toEqual([]);
  });
});
