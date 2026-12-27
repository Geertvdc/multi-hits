import { cleanName, MAX_NAME_LENGTH } from '@multi-hits/protocol';
import { useEffect, useEffectEvent, useState } from 'react';
import { Platform } from 'react-native';

import { tidyServerUrl, useAppSettings } from '../settings';
import { currentServer } from './instance';
import type { PartyClient, PartyProblem } from './PartyClient';
import { useParty } from './useParty';

export interface EntryProps {
  readonly client: PartyClient;
  /** Whether this device can be the jukebox. */
  readonly canPlayMusic: boolean;
  /** This device has a place in a room. */
  readonly onEntered: () => void;
  readonly onBack: () => void;
}

/** What creating and joining have in common: a name, a server, and what can go wrong. */
export function useEntry({ client, canPlayMusic, onEntered }: Omit<EntryProps, 'onBack'>) {
  const party = useParty(client);
  const { settings, update } = useAppSettings();
  /** Null until edited, because the saved values arrive a little later. */
  const [typedName, setTypedName] = useState<string | null>(null);
  const [typedServer, setTypedServer] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string>();
  const [serverError, setServerError] = useState<string>();
  /** Problems from before, such as being removed, belong to another screen. */
  const [submitted, setSubmitted] = useState(false);

  const name = typedName ?? settings.name ?? '';
  const inApp = Platform.OS !== 'web';
  const serverText = typedServer ?? settings.serverUrl;

  const enter = useEffectEvent(onEntered);
  const isIn = party.status === 'online' || party.status === 'reconnecting';
  useEffect(() => {
    if (isIn) enter();
  }, [isIn]);

  const server = inApp ? tidyServerUrl(serverText) : currentServer(settings.serverUrl);

  /** Returns false when something still has to be filled in. */
  function submit(send: (server: string, name: string) => void): boolean {
    const goodName = cleanName(name);
    setNameError(goodName === null ? missingName(name) : undefined);
    setServerError(server === null ? missingServer(serverText) : undefined);
    if (goodName === null || server === null) return false;
    update(inApp ? { name: goodName, serverUrl: server } : { name: goodName });
    setSubmitted(true);
    send(server, goodName);
    return true;
  }

  const problem: PartyProblem | null = submitted ? party.problem : null;
  const nameProblem =
    problem === 'nameTaken'
      ? 'Someone here already has this name'
      : problem === 'badName'
        ? 'This name can’t be used'
        : nameError;

  return {
    party,
    inApp,
    canPlayMusic,
    busy: party.status === 'entering',
    name,
    nameProblem,
    nameTaken: problem === 'nameTaken',
    setName(text: string) {
      setTypedName(text);
      setNameError(undefined);
      client.clearProblem();
    },
    server,
    serverText,
    serverError,
    setServer(text: string) {
      setTypedServer(text);
      setServerError(undefined);
    },
    submit,
    /** Needs a screen of its own. Trouble with the name is shown at the field. */
    problem: problem === 'nameTaken' || problem === 'badName' ? null : problem,
    dismissProblem() {
      setSubmitted(false);
      client.clearProblem();
    },
  };
}

const missingName = (name: string) =>
  name.trim() === '' ? 'What should we call you?' : `Up to ${MAX_NAME_LENGTH} letters, please`;

const missingServer = (text: string) =>
  text.trim() === ''
    ? 'We need to know where the party is'
    : 'That isn’t an address. It looks like 192.168.1.20';
