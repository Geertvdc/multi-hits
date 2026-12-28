import { useSyncExternalStore } from 'react';

import type { PartyClient, PartySnapshot } from './PartyClient';

export function useParty(client: PartyClient): PartySnapshot {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
}
