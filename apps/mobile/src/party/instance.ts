import { AppState, Platform } from 'react-native';

import { serverOrigin } from './address';
import { PartyClient, type Socket } from './PartyClient';
import { seatStore } from './seatStore';

let client: PartyClient | null = null;

/** One connection for the whole app, so it survives going from one screen to another. */
export function partyClient(): PartyClient {
  client ??= new PartyClient({
    openSocket: (url) => new WebSocket(url) as unknown as Socket,
    store: seatStore,
    onWake,
  });
  return client;
}

function onWake(listener: () => void): () => void {
  // In a browser this follows the visibility of the page.
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') listener();
  });
  if (Platform.OS !== 'web') return () => subscription.remove();

  // `pageshow` is for returning with the back button to a page that was frozen.
  window.addEventListener('online', listener);
  window.addEventListener('pageshow', listener);
  return () => {
    subscription.remove();
    window.removeEventListener('online', listener);
    window.removeEventListener('pageshow', listener);
  };
}

/** Address of the party server, or null when the phone app still has to be told. */
export function currentServer(savedUrl: string): string | null {
  return serverOrigin({
    pageOrigin: Platform.OS === 'web' ? window.location.origin : null,
    savedUrl,
    devUrl: process.env.EXPO_PUBLIC_SERVER_URL,
    isDev: __DEV__,
  });
}
